import { createHash, randomBytes, randomInt } from "node:crypto";
import { RULES } from "@/game/config";
import { applyAction, createGame } from "@/game/engine";
import { cleanText, foldText, graphemes } from "@/game/text";
import type { ActionBody, PlayerId } from "@/game/types";
import { RoomError } from "./errors";
import { getRedis } from "./redis";
import {
  type Member,
  type Room,
  type RoomView,
  type Seen,
  isPlaying,
  startPhase,
  tick,
  toRoomView,
} from "./room";
import { MemoryRoomStore, RedisRoomStore, type RoomStore } from "./store";

/** Leaves out characters that look alike: 0/O and 1/I/L. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAX_ATTEMPTS = 15;
const TOUCH_EVERY_MS = 5_000;

export type Snapshot = {
  serverNow: number;
  /** Changes only when this player's own view changes. */
  hash: string;
  /** Null when the caller already has this version. */
  view: RoomView | null;
};
export type Ticket = Snapshot & { code: string; token: string; playerId: PlayerId };

type Context = { me: Member; now: number };

export class RoomService {
  constructor(
    private readonly store: RoomStore,
    private readonly clock: () => number = () => Date.now(),
  ) {}

  async create(name: string): Promise<Ticket> {
    const now = this.clock();
    const { member, token } = newMember([], name, now);
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const room: Room = {
        code: newCode(),
        hostId: member.id,
        members: [member],
        game: null,
        phaseStartedAt: now,
        botsActed: [],
        pause: null,
      };
      if (await this.store.create(room)) {
        return { ...snapshot(room, {}, member.id, now), ...ticket(room, member, token) };
      }
    }
    throw new RoomError("BUSY");
  }

  async join(code: string, name: string): Promise<Ticket> {
    return this.update(code, (room, seen, now) => {
      if (room.game) throw new RoomError("GAME_STARTED");
      if (room.members.length >= RULES.players.max) throw new RoomError("ROOM_FULL");
      const { member, token } = newMember(room.members, name, now);
      room.members.push(member);
      return () => ({ ...snapshot(room, seen, member.id, now), ...ticket(room, member, token) });
    });
  }

  /** Removes yourself, or someone else if you are the host. Lobby only. */
  async leave(code: string, token: string, playerId?: PlayerId): Promise<Snapshot | null> {
    return this.update(code, (room, seen, now) => {
      const me = authenticate(room, token);
      const targetId = playerId ?? me.id;
      if (targetId !== me.id && room.hostId !== me.id) throw new RoomError("HOST_ONLY");
      if (room.game) throw new RoomError("GAME_STARTED");
      room.members = room.members.filter((m) => m.id !== targetId);
      if (targetId === me.id) {
        tick(room, seen, now);
        return () => null;
      }
      return () => snapshot(room, seen, me.id, now);
    });
  }

  async start(code: string, token: string): Promise<Snapshot> {
    return this.asHost(code, token, (room, { now }) => {
      if (room.game) throw new RoomError("GAME_STARTED");
      deal(room, now);
    });
  }

  async rematch(code: string, token: string): Promise<Snapshot> {
    return this.asHost(code, token, (room, { now }) => {
      if (!room.game) throw new RoomError("GAME_NOT_STARTED");
      if (isPlaying(room)) throw new RoomError("GAME_NOT_OVER");
      deal(room, now);
    });
  }

  /** Back to the lobby, from a paused game or after the end. */
  async cancel(code: string, token: string): Promise<Snapshot> {
    return this.asHost(code, token, (room) => {
      if (!room.game) throw new RoomError("GAME_NOT_STARTED");
      if (isPlaying(room) && !room.pause) throw new RoomError("GAME_NOT_OVER");
      room.game = null;
      room.pause = null;
    });
  }

  async act(
    code: string,
    token: string,
    phaseId: string,
    body: ActionBody,
  ): Promise<Snapshot> {
    return this.asMember(code, token, (room, { me, now }) => {
      if (!room.game) throw new RoomError("GAME_NOT_STARTED");
      if (room.pause) throw new RoomError("PAUSED");
      const result = applyAction(room.game, { ...body, playerId: me.id, phaseId }, now);
      if (!result.ok) throw new RoomError(result.error.code, result.error.message);
      room.game = result.state;
    });
  }

  /** Polling and coming back after a refresh are the same request. */
  async view(code: string, token: string, knownHash?: string): Promise<Snapshot> {
    const current = await this.asMember(code, token, null);
    return current.hash === knownHash ? { ...current, view: null } : current;
  }

  /** Dev only. The route checks that dev tools are on. */
  async addBots(code: string, token: string, total: number): Promise<Snapshot> {
    return this.asHost(code, token, (room, { now }) => {
      if (room.game) throw new RoomError("GAME_STARTED");
      for (let n = 1; room.members.length < Math.min(total, RULES.players.max); n++) {
        const name = `บอท ${n}`;
        if (room.members.some((m) => foldText(m.name) === name)) continue;
        room.members.push({ id: newId(), name, tokenHash: "", isBot: true, joinedAt: now });
      }
    });
  }

  private asHost(code: string, token: string, change: (room: Room, context: Context) => void) {
    return this.asMember(code, token, (room, context) => {
      if (room.hostId !== context.me.id) throw new RoomError("HOST_ONLY");
      change(room, context);
    });
  }

  private async asMember(
    code: string,
    token: string,
    change: ((room: Room, context: Context) => void) | null,
  ): Promise<Snapshot> {
    return this.update(
      code,
      (room, seen, now) => {
        const me = authenticate(room, token);
        change?.(room, { me, now });
        return () => snapshot(room, seen, me.id, now);
      },
      { token, readOnly: change === null },
    );
  }

  /**
   * Reads, changes and saves a room. If someone else saved in between, the
   * whole step runs again on fresh data, so simultaneous votes all count.
   * An error from `change` leaves the room as it was.
   */
  private async update<T>(
    code: string,
    change: (room: Room, seen: Seen, now: number) => () => T,
    options: { token?: string; readOnly?: boolean } = {},
  ): Promise<T> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (attempt > 0) await sleep(randomInt(5, 25 * attempt + 10));
      const stored = await this.store.read(code);
      if (!stored) throw new RoomError("ROOM_NOT_FOUND");
      const { room, version, seen } = stored;
      const now = this.clock();

      if (options.token !== undefined) {
        const me = authenticate(room, options.token);
        const isStale = now - (seen[me.id] ?? 0) >= TOUCH_EVERY_MS;
        seen[me.id] = now;
        if (isStale) await this.store.touch(code, me.id, now);
      }

      const ticked = tick(room, seen, now);
      const reply = change(room, seen, now);
      const mustSave = ticked || !options.readOnly;
      if (!mustSave || (await this.store.write(room, version))) return reply();
    }
    throw new RoomError("BUSY");
  }
}

function deal(room: Room, now: number) {
  const { min, max } = RULES.players;
  if (room.members.length < min || room.members.length > max) {
    throw new RoomError("NOT_ENOUGH_PLAYERS");
  }
  const players = room.members.map(({ id, name }) => ({ id, name }));
  room.game = createGame(players, randomBytes(16).toString("hex"), now);
  room.pause = null;
  startPhase(room, now);
}

function authenticate(room: Room, token: string): Member {
  const tokenHash = hash(token);
  const member = room.members.find((m) => !m.isBot && m.tokenHash === tokenHash);
  if (!member) throw new RoomError("UNKNOWN_PLAYER");
  return member;
}

function newMember(members: Member[], rawName: string, now: number) {
  const name = cleanText(rawName).replace(/\s+/g, " ");
  const { length } = graphemes(name);
  if (length === 0 || length > RULES.room.maxNameLength) throw new RoomError("INVALID_NAME");
  if (members.some((m) => foldText(m.name) === foldText(name))) throw new RoomError("NAME_TAKEN");
  const token = randomBytes(24).toString("base64url");
  const member: Member = {
    id: newId(),
    name,
    tokenHash: hash(token),
    isBot: false,
    joinedAt: now,
  };
  return { member, token };
}

function newId(): PlayerId {
  return `p${randomBytes(5).toString("hex")}`;
}

function newCode(): string {
  return Array.from(
    { length: RULES.room.codeLength },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join("");
}

function hash(text: string): string {
  return createHash("sha256").update(text).digest("base64url");
}

function snapshot(room: Room, seen: Seen, meId: PlayerId, now: number): Snapshot {
  const view = toRoomView(room, seen, meId, now);
  return { serverNow: now, hash: hash(JSON.stringify(view)).slice(0, 16), view };
}

function ticket(room: Room, member: Member, token: string) {
  return { code: room.code, token, playerId: member.id };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const shared = globalThis as { __roomService?: RoomService };

/** Kept on globalThis so hot reload in `next dev` does not drop open rooms. */
export function getRoomService(): RoomService {
  shared.__roomService ??= new RoomService(createStore());
  return shared.__roomService;
}

function createStore(): RoomStore {
  const redis = getRedis();
  if (redis) return new RedisRoomStore(redis);
  // Each Vercel instance has its own memory, so players would lose each other.
  if (process.env.VERCEL) throw new Error("Redis is not configured");
  return new MemoryRoomStore();
}
