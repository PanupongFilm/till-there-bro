import { botDelayMs, chooseBotAction } from "@/game/bots";
import { RULES } from "@/game/config";
import { advancePhase, applyAction, getPhaseId } from "@/game/engine";
import { voters } from "@/game/rules";
import type { GameState, PlayerId, PlayerView } from "@/game/types";
import { toPlayerView } from "@/game/view";

export type Member = {
  id: PlayerId;
  name: string;
  /** Empty for bots, which never sign in. */
  tokenHash: string;
  isBot: boolean;
  joinedAt: number;
};

/** Server only. Clients get the result of `toRoomView`. */
export type Room = {
  code: string;
  hostId: PlayerId;
  members: Member[];
  game: GameState | null;
  /** Counts games in this room, since phase ids repeat in every game. */
  gameNo: number;
  phaseStartedAt: number;
  /** Bots that have had their turn in the current phase. */
  botsActed: PlayerId[];
  /** Set while the game waits for the lost child to come back. */
  pause: { remainingMs: number } | null;
};

/** When each player last contacted the server, in epoch milliseconds. */
export type Seen = Record<PlayerId, number>;

export type RoomView = {
  code: string;
  status: "LOBBY" | "PLAYING" | "PAUSED" | "OVER";
  meId: PlayerId;
  hostId: PlayerId;
  members: { id: PlayerId; name: string; isBot: boolean; isConnected: boolean }[];
  /** Time left in the phase, only while paused. */
  pausedRemainingMs: number | null;
  gameNo: number;
  game: PlayerView | null;
};

const OFFLINE_MS = RULES.room.offlineSec * 1000;
const HOST_TIMEOUT_MS = RULES.room.hostTimeoutSec * 1000;

export function isPlaying(room: Room): boolean {
  return room.game !== null && room.game.phase !== "GAME_OVER";
}

function lastSeen(member: Member, seen: Seen): number {
  return Math.max(member.joinedAt, seen[member.id] ?? 0);
}

function isConnected(member: Member, seen: Seen, now: number): boolean {
  return member.isBot || now - lastSeen(member, seen) <= OFFLINE_MS;
}

/**
 * Brings the room up to date. There is no timer process, so every request runs
 * this first. Changes the draft and reports whether anything changed.
 *
 * At most one phase passes per call, and the next one starts from `now`. If
 * everybody drops out for a while, the game waits instead of racing ahead.
 */
export function tick(room: Room, seen: Seen, now: number): boolean {
  let changed = passHost(room, seen, now);
  if (!room.game || !isPlaying(room)) return changed;

  // Only the lost child stops the clock. Stopping it for the ghost would tell
  // everyone who the ghost is.
  const childId = room.game.players.find((p) => p.role === "LOST_CHILD")!.id;
  const child = room.members.find((m) => m.id === childId);
  if (child && !isConnected(child, seen, now)) {
    if (room.pause) return changed;
    const leftAt = Math.max(lastSeen(child, seen), room.phaseStartedAt);
    room.pause = { remainingMs: Math.max(0, room.game.phaseEndsAt! - leftAt) };
    return true;
  }
  if (room.pause) {
    room.game.phaseEndsAt = now + room.pause.remainingMs;
    room.pause = null;
    changed = true;
  }

  changed = runBots(room, now) || changed;

  if (now >= room.game.phaseEndsAt!) {
    room.game = advancePhase(room.game, now);
    startPhase(room, now);
    changed = true;
  }
  return changed;
}

export function startPhase(room: Room, now: number) {
  room.phaseStartedAt = now;
  room.botsActed = [];
}

/** Hands the room to the next connected person when the host is gone. */
function passHost(room: Room, seen: Seen, now: number): boolean {
  const index = room.members.findIndex((m) => m.id === room.hostId);
  if (index >= 0 && now - lastSeen(room.members[index], seen) <= HOST_TIMEOUT_MS) return false;
  const inOrder = [...room.members.slice(index + 1), ...room.members.slice(0, index + 1)];
  const heir = inOrder.find((m) => !m.isBot && isConnected(m, seen, now));
  if (!heir || heir.id === room.hostId) return false;
  room.hostId = heir.id;
  return true;
}

function runBots(room: Room, now: number): boolean {
  let changed = false;
  for (const bot of room.members) {
    if (!bot.isBot || room.botsActed.includes(bot.id)) continue;
    const game = room.game!;
    const view = toPlayerView(game, bot.id);
    // When nobody polled for a while, bots still get their turn before the
    // phase closes.
    const actsAt = Math.min(
      room.phaseStartedAt + botDelayMs(view, game.seed),
      game.phaseEndsAt! - 1,
    );
    if (now < actsAt) continue;
    room.botsActed.push(bot.id);
    changed = true;
    const body = chooseBotAction(view, game.seed);
    if (!body) continue;
    // Bots vote at random, so they leave the decision to people when they can.
    const isVote = body.type === "VOTE_ROOM" || body.type === "VOTE_JAR";
    if (isVote && hasHumanVoter(room)) continue;
    const action = { ...body, playerId: bot.id, phaseId: getPhaseId(game) };
    const result = applyAction(game, action, actsAt);
    if (result.ok) room.game = result.state;
  }
  return changed;
}

function hasHumanVoter(room: Room): boolean {
  const bots = new Set(room.members.filter((m) => m.isBot).map((m) => m.id));
  return voters(room.game!).some((p) => !bots.has(p.id));
}

/** Like `toPlayerView`: lists every field, so new room data stays private. */
export function toRoomView(room: Room, seen: Seen, meId: PlayerId, now: number): RoomView {
  const { game, pause } = room;
  return {
    code: room.code,
    status: !game ? "LOBBY" : game.phase === "GAME_OVER" ? "OVER" : pause ? "PAUSED" : "PLAYING",
    meId,
    hostId: room.hostId,
    members: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      isBot: m.isBot,
      isConnected: isConnected(m, seen, now),
    })),
    pausedRemainingMs: pause?.remainingMs ?? null,
    gameNo: room.gameNo,
    game: game && toPlayerView(game, meId),
  };
}
