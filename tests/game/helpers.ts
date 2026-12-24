import { ROLE_COUNTS, type PlayerCount } from "@/game/config";
import { advancePhase, applyAction, createGame, getPhaseId } from "@/game/engine";
import { randomInt, shuffle } from "@/game/random";
import type {
  ActionBody,
  GameState,
  LegalAction,
  Phase,
  PlayerId,
  PlayerView,
  Role,
  RoomId,
  RuleErrorCode,
} from "@/game/types";
import { getLegalActions, toPlayerView } from "@/game/view";

export const NOW = 1_000_000;

const ROLE_IDS: Record<Role, string[]> = {
  LOST_CHILD: ["child"],
  GHOST: ["ghost"],
  GIFTED: ["gifted"],
  ATHLETE: ["athlete"],
  STUDENT: ["student1", "student2"],
  TROUBLEMAKER: ["trouble"],
  DOG: ["dog"],
};

/** Players are named after their role, so tests read like the rules. */
export function newGame(count: PlayerCount, seed = "seed"): GameState {
  const roles: Record<PlayerId, Role> = {};
  for (const [role, amount] of Object.entries(ROLE_COUNTS[count]) as [Role, number][]) {
    for (const id of ROLE_IDS[role].slice(0, amount)) roles[id] = role;
  }
  const players = Object.keys(roles).map((id) => ({ id, name: `player-${id}` }));
  return createGame(players, seed, NOW, { roles });
}

export function tryAct(state: GameState, playerId: PlayerId, body: ActionBody) {
  return applyAction(state, { ...body, playerId, phaseId: getPhaseId(state) }, NOW);
}

export function act(state: GameState, playerId: PlayerId, body: ActionBody): GameState {
  const result = tryAct(state, playerId, body);
  if (!result.ok) throw new Error(`${playerId} ${body.type}: ${result.error.code}`);
  return result.state;
}

export function errorOf(
  state: GameState,
  playerId: PlayerId,
  body: ActionBody,
): RuleErrorCode | null {
  const result = tryAct(state, playerId, body);
  return result.ok ? null : result.error.code;
}

export function next(state: GameState): GameState {
  return advancePhase(state, NOW);
}

export function goTo(state: GameState, phase: Phase, round?: number): GameState {
  let current = state;
  for (let i = 0; i < 200; i++) {
    if (current.phase === phase && (round === undefined || current.rounds.length === round)) {
      return current;
    }
    current = next(current);
  }
  throw new Error(`Never reached ${phase}`);
}

export const REAL: RoomId = "LIBRARY";
export const DECOY: RoomId = "GYM";
export const TRACES: RoomId[] = ["CLASSROOM", "RESTROOM", "INFIRMARY"];

/** Starts a game with a known hideout, in the first QUESTION phase. */
export function withHideout(count: PlayerCount, seed = "seed"): GameState {
  let state = goTo(newGame(count, seed), "GHOST_SETUP");
  state = act(state, "ghost", { type: "CHOOSE_HIDEOUT", real: REAL, decoy: DECOY });
  return next(state);
}

export function toRoomVote(count: PlayerCount, seed = "seed"): GameState {
  return goTo(withHideout(count, seed), "ROOM_VOTE");
}

export function toNight(count: PlayerCount, seed = "seed", questions = 1): GameState {
  let state = withHideout(count, seed);
  const askers = ["student1", "gifted", "athlete"].slice(0, questions);
  for (const id of askers) {
    state = act(state, id, { type: "SUBMIT_QUESTION", text: `คำถามจาก ${id}` });
  }
  return goTo(state, "NIGHT");
}

export function voteRoom(state: GameState, room: RoomId): GameState {
  let current = state;
  for (const player of state.players) {
    if (toPlayerView(state, player.id).me.canVote) {
      current = act(current, player.id, { type: "VOTE_ROOM", room });
    }
  }
  return next(current);
}

export function voteJar(state: GameState, target: PlayerId): GameState {
  let current = state;
  for (const player of state.players) {
    if (toPlayerView(state, player.id).me.canVote) {
      current = act(current, player.id, { type: "VOTE_JAR", target });
    }
  }
  return next(current);
}

/** Finds a seed whose game satisfies the check, for outcomes decided by chance. */
export function findSeed(check: (seed: string) => boolean): string {
  for (let i = 0; i < 500; i++) if (check(`seed-${i}`)) return `seed-${i}`;
  throw new Error("No seed matched");
}

const WORDS = ["เงียบ", "เย็น", "ไม้", "แสง", "กลิ่น", "เสียงดัง", "น้ำแข็ง"];

/** Turns a legal action into a concrete random one. */
export function randomBody(
  rng: { seed: string; rngCursor: number },
  legal: LegalAction,
  view: PlayerView,
): ActionBody {
  const one = <T>(items: readonly T[]) => items[randomInt(rng, items.length)];
  const hints = (counts: number[]) =>
    counts.map((n) => Array.from({ length: n }, () => one(WORDS)));
  switch (legal.type) {
    case "CHOOSE_HIDEOUT": {
      const [real, decoy] = shuffle(rng, legal.rooms);
      return { type: "CHOOSE_HIDEOUT", real, decoy };
    }
    case "SUBMIT_QUESTION":
      return {
        type: "SUBMIT_QUESTION",
        text: `คำถาม ${view.round} ${view.me.id}`,
        pin: legal.canPin && randomInt(rng, 2) === 0,
      };
    case "REJECT_QUESTION":
      return { type: "REJECT_QUESTION", questionId: one(legal.questionIds) };
    case "KIDNAP":
      return {
        type: "KIDNAP",
        targets: shuffle(rng, legal.targets).slice(0, 1 + randomInt(rng, legal.maxTargets)),
      };
    case "JAM": {
      const mode = one(legal.modes);
      if (mode === "OPPOSITE") return { type: "JAM", jam: { mode } };
      return { type: "JAM", jam: { mode, hints: hints(legal.wordCounts) } };
    }
    case "RESCUE":
      return { type: "RESCUE", target: one(legal.targets) };
    case "SNIFF": {
      const [a, b] = shuffle(rng, legal.targets);
      return { type: "SNIFF", targets: [a, b] };
    }
    case "SUBMIT_HINTS":
      return {
        type: "SUBMIT_HINTS",
        hints: hints(legal.wordCounts),
        ...(legal.canWhisper ? { whisper: one(WORDS) } : {}),
      };
    case "DOG_SIGNAL":
      return { type: "DOG_SIGNAL", signal: "SIT", target: one(legal.targets) };
    case "VOTE_ROOM":
      return { type: "VOTE_ROOM", room: one(legal.rooms) };
    case "VOTE_JAR":
      return { type: "VOTE_JAR", target: one(legal.targets) };
  }
}

/** Plays one random game and reports every state it passes through. */
export function playRandomGame(
  count: PlayerCount,
  seed: string,
  onState: (state: GameState) => void = () => {},
): GameState {
  const rng = { seed: `driver-${seed}`, rngCursor: 0 };
  let state = newGame(count, seed);
  onState(state);
  for (let step = 0; state.phase !== "GAME_OVER"; step++) {
    if (step > 100) throw new Error(`Game ${seed} did not finish`);
    for (const player of state.players) {
      const view = toPlayerView(state, player.id);
      const legal = getLegalActions(view);
      if (legal.length === 0 || randomInt(rng, 4) === 0) continue;
      const choice = legal[randomInt(rng, legal.length)];
      state = act(state, player.id, randomBody(rng, choice, view));
      onState(state);
    }
    state = next(state);
    onState(state);
  }
  return state;
}
