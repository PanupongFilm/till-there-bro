import { botDelayMs, chooseBotAction } from "@/game/bots";
import { RULES } from "@/game/config";
import { advancePhase, applyAction, getPhaseId } from "@/game/engine";
import { randomInt } from "@/game/random";
import { currentRound, isActive, voters } from "@/game/rules";
import type { Action, GameState, PlayerId, PlayerView, Result, Timers } from "@/game/types";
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
  /** For the next game. A running game keeps the times it started with. */
  timers: Timers;
  game: GameState | null;
  /** Counts games in this room, since phase ids repeat in every game. */
  gameNo: number;
  phaseStartedAt: number;
  /** Bots that have had their turn in the current phase. */
  botsActed: PlayerId[];
  /** Who is done with the current phase before its time is up. */
  ready: PlayerId[];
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
  timers: Timers;
  /** Time left in the phase, only while paused. */
  pausedRemainingMs: number | null;
  /** Who is done, out of everyone the group waits for. Only while talking or voting. */
  ready: { isMe: boolean; count: number; total: number } | null;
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
  const child = room.members.find((m) => m.id === lostChildId(room.game!));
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

  if (now >= room.game.phaseEndsAt! || isDoneEarly(room, seen, now)) {
    room.game = advancePhase(room.game, now);
    startPhase(room, now);
    changed = true;
  }
  return changed;
}

export function startPhase(room: Room, now: number) {
  room.phaseStartedAt = now;
  room.botsActed = [];
  room.ready = [];
}

/**
 * Who a discussion or a vote waits for, and who is done. Null in other phases.
 * Bots, taken players and people who dropped out never hold up the group.
 */
function progress(room: Room, seen: Seen, now: number) {
  const { phase, players, vote } = room.game!;
  if (phase !== "DISCUSS" && !vote) return null;
  const able = new Set((vote ? voters(room.game!) : players.filter(isActive)).map((p) => p.id));
  // Bots vote only when no person can.
  const isUpToBots = vote !== null && !hasHumanVoter(room);
  const waitingFor = room.members
    .filter((m) => m.isBot === isUpToBots && able.has(m.id) && isConnected(m, seen, now))
    .map((m) => m.id);
  return { waitingFor, done: new Set(vote ? Object.keys(vote.votes) : room.ready) };
}

function lostChildId(game: GameState): PlayerId {
  return game.players.find((p) => p.role === "LOST_CHILD")!.id;
}

/** Applies an action, and notes when it was the last thing its phase needs. */
export function play(room: Room, action: Action, now: number): Result {
  const result = applyAction(room.game!, action, now);
  if (!result.ok) return result;
  room.game = result.state;
  if (action.type === "SUBMIT_HINTS" && !room.ready.includes(action.playerId)) {
    room.ready.push(action.playerId);
  }
  return result;
}

/** Other phases always run to the end: a short night would give roles away. */
function isDoneEarly(room: Room, seen: Seen, now: number): boolean {
  const game = room.game!;
  const isSent = room.ready.includes(lostChildId(game));
  switch (game.phase) {
    case "DISCUSS":
    case "ROOM_VOTE":
    case "JAR_VOTE": {
      const { waitingFor, done } = progress(room, seen, now)!;
      return waitingFor.length > 0 && waitingFor.every((id) => done.has(id));
    }
    case "ANSWER": {
      const { jam, wordCounts } = currentRound(game);
      const words = wordCounts.reduce((sum, count) => sum + count, 0);
      return isSent && (jam?.mode !== "REPLACE" || now >= typingEndsAt(room, words));
    }
    case "TRACE_HINT":
      // With a hint by the ghost, there is nothing left for the child to send.
      return game.visits.at(-1)!.trace!.jam?.mode === "REPLACE"
        ? now >= typingEndsAt(room, RULES.hints.traceWords)
        : isSent;
    default:
      return false;
  }
}

/**
 * When the ghost wrote the hints, the child has next to nothing to type. Ending
 * the phase right away would tell everyone, so it waits about as long as usual.
 */
function typingEndsAt(room: Room, words: number): number {
  const { baseSec, secPerWord, spread } = RULES.typing;
  const usualMs = (baseSec + secPerWord * words) * 1000;
  const source = { seed: `${room.game!.seed}|typing|${getPhaseId(room.game!)}`, rngCursor: 0 };
  const offset = randomInt(source, 2 * spread * usualMs + 1) - spread * usualMs;
  return room.phaseStartedAt + usualMs + offset;
}

function readyView(room: Room, seen: Seen, meId: PlayerId, now: number): RoomView["ready"] {
  const current = room.game && progress(room, seen, now);
  if (!current) return null;
  const { waitingFor, done } = current;
  return {
    isMe: done.has(meId),
    count: waitingFor.filter((id) => done.has(id)).length,
    total: waitingFor.length,
  };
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
    play(room, { ...body, playerId: bot.id, phaseId: getPhaseId(game) }, actsAt);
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
    timers: room.timers,
    pausedRemainingMs: pause?.remainingMs ?? null,
    ready: readyView(room, seen, meId, now),
    gameNo: room.gameNo,
    game: game && toPlayerView(game, meId),
  };
}
