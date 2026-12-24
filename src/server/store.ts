import type { Redis } from "@upstash/redis";
import type { PlayerId } from "@/game/types";
import { redisKey } from "./redis";
import type { Room, Seen } from "./room";

export type StoredRoom = { room: Room; version: number; seen: Seen };

export interface RoomStore {
  /** False when the code is already taken. */
  create(room: Room): Promise<boolean>;
  read(code: string): Promise<StoredRoom | null>;
  /** Saves only if nobody else has saved since `version` was read. */
  write(room: Room, version: number): Promise<boolean>;
  /** Records presence without touching the version. */
  touch(code: string, playerId: PlayerId, now: number): Promise<void>;
}

export const ROOM_TTL_SEC = 6 * 60 * 60;

/** For local development and tests. Data is lost on restart. */
export class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, StoredRoom & { expiresAt: number }>();

  async create(room: Room) {
    if (this.live(room.code)) return false;
    this.save({ room, version: 1, seen: {} });
    return true;
  }

  async read(code: string) {
    const entry = this.live(code);
    if (!entry) return null;
    const { room, version, seen } = entry;
    return structuredClone({ room, version, seen });
  }

  async write(room: Room, version: number) {
    const entry = this.live(room.code);
    if (!entry || entry.version !== version) return false;
    this.save({ room, version: version + 1, seen: entry.seen });
    return true;
  }

  async touch(code: string, playerId: PlayerId, now: number) {
    const entry = this.live(code);
    if (entry) entry.seen[playerId] = now;
  }

  private save({ room, version, seen }: StoredRoom) {
    this.rooms.set(room.code, {
      room: structuredClone(room),
      version,
      seen,
      expiresAt: Date.now() + ROOM_TTL_SEC * 1000,
    });
  }

  private live(code: string) {
    const entry = this.rooms.get(code);
    if (entry && entry.expiresAt <= Date.now()) {
      this.rooms.delete(code);
      return undefined;
    }
    return entry;
  }
}

// One hash per room: `v` version, `d` room as JSON, `s:<player>` last contact.
// A poll reads everything with a single HGETALL, and presence updates never
// collide with game writes.
const CREATE = `
if redis.call("EXISTS", KEYS[1]) == 1 then return 0 end
redis.call("HSET", KEYS[1], "v", "1", "d", ARGV[1])
redis.call("EXPIRE", KEYS[1], ARGV[2])
return 1`;

const WRITE = `
if redis.call("HGET", KEYS[1], "v") ~= ARGV[1] then return 0 end
redis.call("HSET", KEYS[1], "v", ARGV[2], "d", ARGV[3])
redis.call("EXPIRE", KEYS[1], ARGV[4])
return 1`;

// Without the check, a late poll would recreate an expired room that never expires.
const TOUCH = `
if redis.call("EXISTS", KEYS[1]) == 0 then return 0 end
redis.call("HSET", KEYS[1], ARGV[1], ARGV[2])
return 1`;

export class RedisRoomStore implements RoomStore {
  constructor(private readonly redis: Redis) {}

  async create(room: Room) {
    const args = [JSON.stringify(room), String(ROOM_TTL_SEC)];
    return Number(await this.redis.eval(CREATE, [roomKey(room.code)], args)) === 1;
  }

  async read(code: string) {
    // With raw replies, HGETALL is a flat [field, value, ...] list.
    const reply = (await this.redis.hgetall(roomKey(code))) as unknown as string[] | null;
    if (!reply || reply.length === 0) return null;
    const seen: Seen = {};
    let version = 0;
    let room: Room | null = null;
    for (let i = 0; i < reply.length; i += 2) {
      const [field, value] = [reply[i], reply[i + 1]];
      if (field === "v") version = Number(value);
      else if (field === "d") room = JSON.parse(value) as Room;
      else if (field.startsWith("s:")) seen[field.slice(2)] = Number(value);
    }
    return room && { room, version, seen };
  }

  async write(room: Room, version: number) {
    const args = [
      String(version),
      String(version + 1),
      JSON.stringify(room),
      String(ROOM_TTL_SEC),
    ];
    return Number(await this.redis.eval(WRITE, [roomKey(room.code)], args)) === 1;
  }

  async touch(code: string, playerId: PlayerId, now: number) {
    await this.redis.eval(TOUCH, [roomKey(code)], [`s:${playerId}`, String(now)]);
  }
}

function roomKey(code: string) {
  return redisKey("room", code);
}
