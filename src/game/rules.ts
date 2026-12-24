import { type PlayerCount, ROOM_IDS, ROOM_NAMES, RULES } from "./config";
import { cleanText, foldText, graphemes } from "./text";
import type {
  GameState,
  PlayerId,
  PlayerState,
  RoomId,
  RoundState,
  RuleErrorCode,
} from "./types";

export function currentRound(state: GameState): RoundState {
  const round = state.rounds.at(-1);
  if (!round) throw new Error("No round has started");
  return round;
}

export function findPlayer(state: GameState, id: PlayerId): PlayerState | undefined {
  return state.players.find((player) => player.id === id);
}

export function playerWithRole(state: GameState, role: PlayerState["role"]) {
  return state.players.find((player) => player.role === role);
}

/** Neither taken by the ghost nor removed by the wheel. */
export function isActive(player: PlayerState): boolean {
  return player.kidnappedRound === null && player.eliminatedAtVisit === null;
}

/** A sealed ghost cannot vote. A wrongly sealed player still can. */
export function voters(state: GameState): PlayerState[] {
  const caught = new Set(state.sealed.filter((s) => s.isGhost).map((s) => s.playerId));
  return state.players.filter(
    (p) => isActive(p) && p.role !== "LOST_CHILD" && !caught.has(p.id),
  );
}

export function jarCandidates(state: GameState): PlayerId[] {
  const sealed = new Set(state.sealed.map((s) => s.playerId));
  return voters(state)
    .map((p) => p.id)
    .filter((id) => !sealed.has(id));
}

export function openRooms(state: GameState): RoomId[] {
  const visited = new Set(state.visits.map((visit) => visit.room));
  return ROOM_IDS.filter((room) => !visited.has(room));
}

export function canAsk(player: PlayerState): boolean {
  return isActive(player) && player.role !== "LOST_CHILD" && player.role !== "DOG";
}

/**
 * The ghost may not take itself: a taken player cannot be voted into the jar,
 * so the ghost would become impossible to catch.
 */
export function kidnapTargets(state: GameState): PlayerId[] {
  return state.players
    .filter((p) => isActive(p) && !["GHOST", "LOST_CHILD", "DOG"].includes(p.role))
    .map((p) => p.id);
}

export function maxKidnapTargets(state: GameState): number {
  return RULES.ghost.kidnapTargets[state.players.length as PlayerCount];
}

export function rescuesLeft(state: GameState): number {
  if (state.athlete.escape?.escaped) return 0;
  return RULES.athlete.rescues - state.athlete.rescuesUsed;
}

export function canSeeRound(player: PlayerState, round: number): boolean {
  return player.kidnappedRound === null || round < player.kidnappedRound;
}

export function canSeeVisit(player: PlayerState, visitIndex: number): boolean {
  if (player.kidnappedRound !== null) return false;
  return player.eliminatedAtVisit === null || visitIndex <= player.eliminatedAtVisit;
}

type Checked<T> = { ok: true; value: T } | { ok: false; code: RuleErrorCode };

export function checkWord(state: GameState, raw: string): Checked<string> {
  const word = cleanText(raw);
  const length = graphemes(word).length;
  if (length === 0 || length > RULES.hints.maxGraphemesPerWord || /\s/.test(word)) {
    return { ok: false, code: "INVALID_WORD" };
  }
  if (forbiddenNameCheck(state.players)([word])) return { ok: false, code: "FORBIDDEN_NAME" };
  return { ok: true, value: word };
}

/** `allowBlank` lets a question stay unanswered as an empty array. */
export function checkHints(
  state: GameState,
  hints: string[][],
  wordCounts: readonly number[],
  allowBlank: boolean,
): Checked<string[][]> {
  if (hints.length !== wordCounts.length) return { ok: false, code: "WRONG_WORD_COUNT" };
  const isForbidden = forbiddenNameCheck(state.players);
  const cleaned: string[][] = [];
  for (const [index, words] of hints.entries()) {
    if (allowBlank && words.length === 0) {
      cleaned.push([]);
      continue;
    }
    if (words.length !== wordCounts[index]) return { ok: false, code: "WRONG_WORD_COUNT" };
    const hint: string[] = [];
    for (const raw of words) {
      const word = checkWord(state, raw);
      if (!word.ok) return word;
      hint.push(word.value);
    }
    if (isForbidden(hint)) return { ok: false, code: "FORBIDDEN_NAME" };
    cleaned.push(hint);
  }
  return { ok: true, value: cleaned };
}

const FOLDED_ROOMS = Object.values(ROOM_NAMES).map(foldText);

/**
 * Returns a check for one hint, which also catches names split across its word
 * boxes. The names are prepared once because bots test many words at a time.
 */
export function forbiddenNameCheck(players: readonly { name: string }[]) {
  const names = players
    .map((player) => foldText(player.name).replace(/\s+/g, ""))
    .filter((name) => name !== "")
    // A one-letter nickname would otherwise ban almost every word.
    .map((name) => ({ name, matchInside: graphemes(name).length > 1 }));

  return (words: string[]): boolean => {
    const folded = words.map(foldText);
    const joined = folded.join("");
    return (
      FOLDED_ROOMS.some((room) => joined.includes(room)) ||
      names.some(
        ({ name, matchInside }) =>
          joined === name || (matchInside && folded.some((word) => word.includes(name))),
      )
    );
  };
}
