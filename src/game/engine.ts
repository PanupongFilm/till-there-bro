import {
  type PlayerCount,
  ROLE_COUNTS,
  ROLE_SIDE,
  ROOM_IDS,
  RULES,
  TIMER_PRESETS,
} from "./config";
import { maskWord } from "./mask";
import { pick, randomInt, shuffle } from "./random";
import {
  canAsk,
  checkHints,
  checkWord,
  currentRound,
  findPlayer,
  isActive,
  jarCandidates,
  kidnapTargets,
  maxKidnapTargets,
  openRooms,
  playerWithRole,
  rescuesLeft,
  voters,
} from "./rules";
import { cleanText, foldText, graphemes } from "./text";
import type {
  Action,
  Answer,
  ClosedVote,
  GameState,
  Jam,
  JamState,
  Phase,
  Player,
  PlayerId,
  PlayerState,
  Result,
  Role,
  RoomId,
  RuleErrorCode,
  Side,
  Timers,
} from "./types";

const PHASE_TIMERS: Record<Exclude<Phase, "LOBBY" | "GAME_OVER">, keyof typeof RULES.timersSec> = {
  ROLE_REVEAL: "roleReveal",
  GHOST_SETUP: "ghostSetup",
  QUESTION: "question",
  REVIEW: "review",
  NIGHT: "night",
  ANSWER: "answer",
  DISCUSS: "discuss",
  ROOM_VOTE: "vote",
  ROOM_RESULT: "result",
  TRACE_NIGHT: "traceNight",
  TRACE_HINT: "traceHint",
  JAR_VOTE: "vote",
  JAR_RESULT: "result",
};

export const RULE_MESSAGES: Record<RuleErrorCode, string> = {
  STALE_PHASE: "ช่วงนี้ผ่านไปแล้ว",
  PHASE_CLOSED: "หมดเวลาแล้ว",
  NOT_ALLOWED: "ตอนนี้ทำแบบนี้ไม่ได้",
  ALREADY_USED: "ใช้สิทธิ์นี้ไปแล้ว",
  INVALID_TARGET: "เลือกตัวเลือกนี้ไม่ได้",
  INVALID_QUESTION: `คำถามต้องยาว 1–${RULES.questions.maxLength} ตัวอักษร`,
  DUPLICATE_QUESTION: "คำถามนี้ใช้ไปแล้วในรอบก่อน",
  WRONG_WORD_COUNT: "จำนวนคำไม่ตรงกับที่กำหนด",
  INVALID_WORD: `แต่ละคำต้องยาว 1–${RULES.hints.maxGraphemesPerWord} ตัวอักษรและไม่มีเว้นวรรค`,
  FORBIDDEN_NAME: "ห้ามใช้ชื่อผู้เล่นหรือชื่อห้อง",
};

// ---------------------------------------------------------------------------
// Public contract
// ---------------------------------------------------------------------------

/** `roles` is for tests and the local dev panel. Real games leave it out. */
export function createGame(
  players: Player[],
  seed: string,
  now: number,
  options: { roles?: Record<PlayerId, Role>; timers?: Timers } = {},
): GameState {
  if (players.length < RULES.players.min || players.length > RULES.players.max) {
    throw new RangeError("Unsupported number of players");
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new RangeError("Player ids must be unique");
  }

  const source = { seed, rngCursor: 0 };
  const counts = ROLE_COUNTS[players.length as PlayerCount];
  const deck = (Object.keys(counts) as Role[]).flatMap((role) =>
    Array.from({ length: counts[role] }, () => role),
  );
  const dealt = shuffle(source, deck);
  if (options.roles) {
    const chosen = players.map((p) => options.roles![p.id]);
    if ([...chosen].sort().join() !== [...deck].sort().join()) {
      throw new RangeError("Roles do not match the player count");
    }
    dealt.splice(0, dealt.length, ...chosen);
  }

  const state: GameState = {
    seed,
    rngCursor: source.rngCursor,
    timers: options.timers ?? TIMER_PRESETS.NORMAL,
    players: players.map(({ id, name }, index) => ({
      id,
      name,
      role: dealt[index],
      kidnappedRound: null,
      eliminatedAtVisit: null,
    })),
    phase: "LOBBY",
    phaseSeq: 0,
    phaseEndsAt: null,
    hideout: null,
    rounds: [],
    ghost: { jamsUsed: 0, traceJamsUsed: 0, kidnapsUsed: 0 },
    athlete: { rescuesUsed: 0, escape: null },
    dog: { sniffs: [], signal: null },
    visits: [],
    traceRetriesUsed: 0,
    decoyRetriesUsed: 0,
    vote: null,
    closedVotes: [],
    isLastChance: false,
    childFound: false,
    sealed: [],
    result: null,
  };
  enter(state, "ROLE_REVEAL", now);
  return state;
}

export function getPhaseId(state: GameState): string {
  return `${state.phaseSeq}:${state.phase}`;
}

export function applyAction(state: GameState, action: Action, now: number): Result {
  const fail = (code: RuleErrorCode): Result => ({
    ok: false,
    error: { code, message: RULE_MESSAGES[code] },
  });
  if (action.phaseId !== getPhaseId(state)) return fail("STALE_PHASE");
  if (state.phaseEndsAt !== null && now >= state.phaseEndsAt) return fail("PHASE_CLOSED");

  const draft = structuredClone(state);
  const player = findPlayer(draft, action.playerId);
  if (!player) return fail("NOT_ALLOWED");
  const error = perform(draft, player, action);
  return error ? fail(error) : { ok: true, state: draft };
}

/** Ends the current phase. The caller decides when, normally at `phaseEndsAt`. */
export function advancePhase(state: GameState, now: number): GameState {
  const draft = structuredClone(state);
  switch (draft.phase) {
    case "LOBBY":
    case "GAME_OVER":
      break;
    case "ROLE_REVEAL":
      enter(draft, "GHOST_SETUP", now);
      break;
    case "GHOST_SETUP":
      if (!draft.hideout) {
        const [real, decoy] = shuffle(draft, ROOM_IDS);
        draft.hideout = { real, decoy };
      }
      startRound(draft, now);
      break;
    case "QUESTION":
      selectQuestions(draft);
      enter(draft, "REVIEW", now);
      break;
    case "REVIEW": {
      const { minWords, maxWords } = RULES.hints;
      const round = currentRound(draft);
      round.wordCounts = round.questions.map(
        () => minWords + randomInt(draft, maxWords - minWords + 1),
      );
      enter(draft, "NIGHT", now);
      break;
    }
    case "NIGHT":
      resolveNight(draft);
      enter(draft, "ANSWER", now);
      break;
    case "ANSWER":
      publishAnswers(draft);
      enter(draft, "DISCUSS", now);
      break;
    case "DISCUSS":
      draft.dog.signal = null;
      if (draft.rounds.length < RULES.rounds) startRound(draft, now);
      else openRoomVote(draft, now);
      break;
    case "ROOM_VOTE": {
      const vote = closeVote(draft, "ROOM");
      if (vote.winner === null) {
        // The rules narrow a revote to tied options for the jar only.
        openVote(draft, openRooms(draft), vote.ballot + 1);
        enter(draft, "ROOM_VOTE", now);
      } else {
        visitRoom(draft, vote.winner as RoomId);
        enter(draft, "ROOM_RESULT", now);
      }
      break;
    }
    case "ROOM_RESULT":
      leaveRoom(draft, now);
      break;
    case "TRACE_NIGHT":
      settleJam(currentTrace(draft).jam);
      enter(draft, "TRACE_HINT", now);
      break;
    case "TRACE_HINT": {
      const trace = currentTrace(draft);
      trace.answer = makeAnswer(draft, trace.jam, 0, trace.childHint);
      if (draft.traceRetriesUsed < RULES.rooms.traceRetries) {
        draft.traceRetriesUsed += 1;
        openRoomVote(draft, now);
      } else {
        openJarVote(draft, now);
      }
      break;
    }
    case "JAR_VOTE": {
      const vote = closeVote(draft, "JAR");
      if (vote.winner === null) {
        openVote(draft, vote.tied, vote.ballot + 1);
        enter(draft, "JAR_VOTE", now);
      } else {
        const sealed = findPlayer(draft, vote.winner)!;
        draft.sealed.push({ playerId: sealed.id, isGhost: sealed.role === "GHOST" });
        enter(draft, "JAR_RESULT", now);
      }
      break;
    }
    case "JAR_RESULT":
      judge(draft, now);
      break;
  }
  return draft;
}

// ---------------------------------------------------------------------------
// Phase changes. These helpers mutate the draft they are given.
// ---------------------------------------------------------------------------

function enter(state: GameState, phase: Exclude<Phase, "LOBBY">, now: number) {
  state.phase = phase;
  state.phaseSeq += 1;
  if (phase === "GAME_OVER") {
    state.phaseEndsAt = null;
    return;
  }
  const seconds = { ...RULES.timersSec, ...state.timers }[PHASE_TIMERS[phase]];
  state.phaseEndsAt = now + seconds * 1000;
}

function startRound(state: GameState, now: number) {
  state.rounds.push({
    round: state.rounds.length + 1,
    submissions: [],
    questions: [],
    reserves: [],
    wordCounts: [],
    ghostMove: null,
    jam: null,
    rescue: null,
    sniff: null,
    kidnapped: [],
    rescued: [],
    childHints: [],
    whisper: null,
    whisperDelivered: false,
    answers: null,
  });
  enter(state, "QUESTION", now);
}

function selectQuestions(state: GameState) {
  const round = currentRound(state);
  // Identical questions count once. Rejecting the second one while it is being
  // submitted would reveal what somebody else wrote.
  const pool = new Map<string, boolean>();
  for (const { text, pinned } of round.submissions) {
    pool.set(text, pinned || (pool.get(text) ?? false));
  }
  const mixed = shuffle(state, [...pool]);
  const ordered = [
    ...mixed.filter(([, pinned]) => pinned),
    ...mixed.filter(([, pinned]) => !pinned),
  ].map(([text]) => text);
  const max = RULES.questions.maxPerRound;
  // Shuffle again and number afterwards, so neither order nor id marks the pin.
  const texts = [...shuffle(state, ordered.slice(0, max)), ...ordered.slice(max)];
  const questions = texts.map((text, i) => ({ id: `r${round.round}q${i + 1}`, text }));
  round.questions = questions.slice(0, max);
  round.reserves = questions.slice(max);
}

function resolveNight(state: GameState) {
  const round = currentRound(state);
  settleJam(round.jam);

  if (round.ghostMove?.type === "KIDNAP") {
    for (const id of round.ghostMove.targets) {
      const target = findPlayer(state, id)!;
      if (target.role === "ATHLETE") {
        const roll = 1 + randomInt(state, RULES.athlete.escapeDie);
        const escaped = (RULES.athlete.escapeRolls as readonly number[]).includes(roll);
        state.athlete.escape = { round: round.round, roll, escaped };
        if (escaped) continue;
      }
      target.kidnappedRound = round.round;
      round.kidnapped.push(id);
    }
  }

  if (round.sniff) {
    const hasGhost = round.sniff.some((id) => findPlayer(state, id)!.role === "GHOST");
    state.dog.sniffs.push({ round: round.round, targets: round.sniff, hasGhost });
  }
}

/** Reserved but never typed: falls back to OPPOSITE. */
function settleJam(jam: JamState | null) {
  if (jam?.mode === "REPLACE" && jam.hints === null) jam.mode = "OPPOSITE";
}

function publishAnswers(state: GameState) {
  const round = currentRound(state);
  const athlete = playerWithRole(state, "ATHLETE");
  if (round.rescue && athlete && isActive(athlete)) {
    findPlayer(state, round.rescue)!.kidnappedRound = null;
    round.rescued.push(round.rescue);
  }
  round.answers = round.questions.map((_, i) =>
    makeAnswer(state, round.jam, i, round.childHints[i] ?? []),
  );
  const gifted = playerWithRole(state, "GIFTED");
  round.whisperDelivered = round.whisper !== null && !!gifted && isActive(gifted);
}

function makeAnswer(
  state: GameState,
  jam: JamState | null,
  index: number,
  childHint: string[],
): Answer {
  const replaced = jam?.mode === "REPLACE";
  const words = replaced ? jam.hints![index] : childHint;
  const by = replaced ? "GHOST" : "CHILD";
  if (words.length === 0) return { words: null, masked: null, by };
  return { words, masked: words.map((word) => maskWord(state, word)), by };
}

function openVote(state: GameState, options: string[], ballot: number) {
  state.vote = { ballot, options, votes: {} };
}

function openRoomVote(state: GameState, now: number) {
  openVote(state, openRooms(state), 1);
  enter(state, "ROOM_VOTE", now);
}

function openJarVote(state: GameState, now: number) {
  openVote(state, jarCandidates(state), 1);
  enter(state, "JAR_VOTE", now);
}

/** With no votes at all, every option ties on zero. */
function closeVote(state: GameState, kind: ClosedVote["kind"]): ClosedVote {
  const { ballot, options, votes } = state.vote!;
  const counts = Object.fromEntries(options.map((option) => [option, 0]));
  for (const option of Object.values(votes)) counts[option] += 1;
  const top = Math.max(...Object.values(counts));
  const tied = options.filter((option) => counts[option] === top);
  const usedWheel = tied.length > 1 && ballot > RULES.votes.revotes;
  const winner = tied.length === 1 ? tied[0] : usedWheel ? pick(state, tied) : null;
  const closed: ClosedVote = {
    kind,
    isLastChance: state.isLastChance,
    ballot,
    counts,
    votes,
    tied,
    winner,
    usedWheel,
  };
  state.closedVotes.push(closed);
  state.vote = null;
  return closed;
}

function visitRoom(state: GameState, room: RoomId) {
  const { real, decoy } = state.hideout!;
  const kind = room === real ? "REAL" : room === decoy ? "DECOY" : "TRACE";
  state.visits.push({ room, kind, eliminated: null, trace: null });
  const visit = state.visits.at(-1)!;

  if (kind === "REAL") state.childFound = true;
  if (state.isLastChance) return;
  if (kind === "TRACE") visit.trace = { jam: null, childHint: [], answer: null };
  if (kind === "DECOY") {
    const remaining = voters(state);
    if (remaining.length - 1 < RULES.rooms.minVotersAfterDecoy) return;
    const out = pick(
      state,
      remaining.filter((p) => p.role !== "GHOST" && p.role !== "DOG"),
    );
    out.eliminatedAtVisit = state.visits.length - 1;
    visit.eliminated = out.id;
  }
}

function leaveRoom(state: GameState, now: number) {
  const visit = state.visits.at(-1)!;
  if (state.isLastChance) {
    finish(state, visit.kind === "REAL" ? "STUDENTS" : "GHOST", now);
  } else if (visit.kind === "TRACE") {
    enter(state, "TRACE_NIGHT", now);
  } else if (
    visit.kind === "DECOY" &&
    visit.eliminated !== null &&
    state.decoyRetriesUsed < RULES.rooms.decoyRetries
  ) {
    state.decoyRetriesUsed += 1;
    openRoomVote(state, now);
  } else {
    openJarVote(state, now);
  }
}

function currentTrace(state: GameState) {
  const trace = state.visits.at(-1)?.trace;
  if (!trace) throw new Error("No trace room is open");
  return trace;
}

/** The win table, checked from the top row down. */
function judge(state: GameState, now: number) {
  const sealed = findPlayer(state, state.sealed.at(-1)!.playerId)!;
  const caught = sealed.role === "GHOST";
  if (sealed.role === "TROUBLEMAKER") return finish(state, "TROUBLEMAKER", now);
  if (state.childFound && caught) return finish(state, "STUDENTS", now);
  if (state.isLastChance || (!state.childFound && !caught)) return finish(state, "GHOST", now);

  state.isLastChance = true;
  if (caught) openRoomVote(state, now);
  else openJarVote(state, now);
}

function finish(state: GameState, winner: Side, now: number) {
  state.result = {
    winner,
    winnerIds: state.players.filter((p) => ROLE_SIDE[p.role] === winner).map((p) => p.id),
  };
  enter(state, "GAME_OVER", now);
}

// ---------------------------------------------------------------------------
// Actions. Each returns an error code, or null after changing the draft.
// ---------------------------------------------------------------------------

function perform(state: GameState, player: PlayerState, action: Action): RuleErrorCode | null {
  const { phase } = state;
  switch (action.type) {
    case "CHOOSE_HIDEOUT": {
      if (phase !== "GHOST_SETUP" || player.role !== "GHOST") return "NOT_ALLOWED";
      const { real, decoy } = action;
      if (real === decoy || !ROOM_IDS.includes(real) || !ROOM_IDS.includes(decoy)) {
        return "INVALID_TARGET";
      }
      state.hideout = { real, decoy };
      return null;
    }

    case "SUBMIT_QUESTION": {
      const pinned = action.pin ?? false;
      if (phase !== "QUESTION" || !canAsk(player)) return "NOT_ALLOWED";
      if (pinned && player.role !== "GIFTED") return "NOT_ALLOWED";
      const round = currentRound(state);
      const own = round.submissions.filter((s) => s.playerId === player.id);
      if (own.length >= RULES.questions.perPlayer) return "ALREADY_USED";
      const text = cleanText(action.text).replace(/\s+/g, " ");
      const { length } = graphemes(text);
      if (length === 0 || length > RULES.questions.maxLength) return "INVALID_QUESTION";
      const used = state.rounds.slice(0, -1).flatMap((r) => r.questions);
      if (used.some((q) => foldText(q.text) === foldText(text))) return "DUPLICATE_QUESTION";
      round.submissions.push({ playerId: player.id, text, pinned });
      return null;
    }

    case "REJECT_QUESTION": {
      if (phase !== "REVIEW" || player.role !== "LOST_CHILD") return "NOT_ALLOWED";
      const round = currentRound(state);
      const index = round.questions.findIndex((q) => q.id === action.questionId);
      if (index === -1) return "INVALID_TARGET";
      const reserve = round.reserves.shift();
      round.questions.splice(index, 1, ...(reserve ? [reserve] : []));
      return null;
    }

    case "KIDNAP": {
      if (phase !== "NIGHT" || player.role !== "GHOST") return "NOT_ALLOWED";
      const round = currentRound(state);
      if (round.ghostMove || state.ghost.kidnapsUsed >= RULES.ghost.kidnapUses) {
        return "ALREADY_USED";
      }
      const { targets } = action;
      const allowed = kidnapTargets(state);
      if (
        targets.length === 0 ||
        targets.length > maxKidnapTargets(state) ||
        new Set(targets).size !== targets.length ||
        !targets.every((id) => allowed.includes(id))
      ) {
        return "INVALID_TARGET";
      }
      round.ghostMove = { type: "KIDNAP", targets: [...targets] };
      state.ghost.kidnapsUsed += 1;
      return null;
    }

    case "JAM":
      return performJam(state, player, action.jam);

    case "RESCUE": {
      if (phase !== "NIGHT" || player.role !== "ATHLETE" || !isActive(player)) {
        return "NOT_ALLOWED";
      }
      if (rescuesLeft(state) <= 0) return "ALREADY_USED";
      const target = findPlayer(state, action.target);
      if (!target || target.kidnappedRound === null) return "INVALID_TARGET";
      currentRound(state).rescue = target.id;
      state.athlete.rescuesUsed += 1;
      return null;
    }

    case "SNIFF": {
      if (phase !== "NIGHT" || player.role !== "DOG") return "NOT_ALLOWED";
      const round = currentRound(state);
      if (round.sniff || state.dog.sniffs.length >= RULES.dog.maxSniffs) return "ALREADY_USED";
      const [a, b] = action.targets;
      const valid = [a, b].every((id) => {
        const target = findPlayer(state, id);
        return target && target.id !== player.id && target.role !== "LOST_CHILD";
      });
      if (a === b || !valid) return "INVALID_TARGET";
      round.sniff = [a, b];
      return null;
    }

    case "SUBMIT_HINTS":
      if (player.role !== "LOST_CHILD") return "NOT_ALLOWED";
      if (phase === "ANSWER") return submitRoundHints(state, action.hints, action.whisper);
      if (phase === "TRACE_HINT" && action.whisper === undefined) {
        const trace = currentTrace(state);
        if (trace.jam?.mode === "REPLACE") return "NOT_ALLOWED";
        const checked = checkHints(state, action.hints, [RULES.hints.traceWords], false);
        if (!checked.ok) return checked.code;
        trace.childHint = checked.value[0];
        return null;
      }
      return "NOT_ALLOWED";

    case "DOG_SIGNAL": {
      if (phase !== "DISCUSS" || player.role !== "DOG") return "NOT_ALLOWED";
      const target = action.target ?? null;
      if (target === null ? action.signal === "SIT" : target === player.id) {
        return "INVALID_TARGET";
      }
      if (target !== null && !findPlayer(state, target)) return "INVALID_TARGET";
      const seq = (state.dog.signal?.seq ?? 0) + 1;
      state.dog.signal = { seq, signal: action.signal, target };
      return null;
    }

    case "VOTE_ROOM":
      return performVote(state, player, "ROOM_VOTE", action.room);

    case "VOTE_JAR":
      return performVote(state, player, "JAR_VOTE", action.target);
  }
}

function performVote(
  state: GameState,
  player: PlayerState,
  phase: "ROOM_VOTE" | "JAR_VOTE",
  option: string,
): RuleErrorCode | null {
  if (state.phase !== phase || !state.vote || !voters(state).includes(player)) {
    return "NOT_ALLOWED";
  }
  if (!state.vote.options.includes(option)) return "INVALID_TARGET";
  state.vote.votes[player.id] = option;
  return null;
}

function performJam(state: GameState, player: PlayerState, jam: Jam): RuleErrorCode | null {
  if (player.role !== "GHOST") return "NOT_ALLOWED";
  if (state.phase === "NIGHT") {
    const round = currentRound(state);
    if (round.ghostMove?.type === "KIDNAP") return "ALREADY_USED";
    const left = RULES.ghost.jams - state.ghost.jamsUsed;
    const outcome = nextJam(state, round.jam, jam, round.wordCounts, left);
    if (!outcome.ok) return outcome.code;
    if (!round.jam) state.ghost.jamsUsed += 1;
    round.ghostMove = { type: "JAM" };
    round.jam = outcome.jam;
    return null;
  }
  if (state.phase === "TRACE_NIGHT") {
    const trace = currentTrace(state);
    const left = RULES.ghost.traceJams - state.ghost.traceJamsUsed;
    const outcome = nextJam(state, trace.jam, jam, [RULES.hints.traceWords], left);
    if (!outcome.ok) return outcome.code;
    if (!trace.jam) state.ghost.traceJamsUsed += 1;
    trace.jam = outcome.jam;
    return null;
  }
  return "NOT_ALLOWED";
}

/** Works out the jam after this action, given the one already chosen tonight. */
function nextJam(
  state: GameState,
  current: JamState | null,
  jam: Jam,
  wordCounts: number[],
  usesLeft: number,
): { ok: true; jam: JamState } | { ok: false; code: RuleErrorCode } {
  const isReserved = current?.mode === "REPLACE" && current.hints === null;
  if (current ? !isReserved || jam.mode !== "REPLACE" : usesLeft <= 0) {
    return { ok: false, code: "ALREADY_USED" };
  }
  if (jam.mode === "OPPOSITE") return { ok: true, jam: { mode: "OPPOSITE", hints: null } };
  if (jam.hints.length === 0 && wordCounts.length > 0) {
    return { ok: true, jam: { mode: "REPLACE", hints: null } };
  }
  const checked = checkHints(state, jam.hints, wordCounts, false);
  if (!checked.ok) return checked;
  return { ok: true, jam: { mode: "REPLACE", hints: checked.value } };
}

function submitRoundHints(
  state: GameState,
  hints: string[][],
  whisper: string | undefined,
): RuleErrorCode | null {
  const round = currentRound(state);
  if (round.jam?.mode === "REPLACE") {
    if (hints.some((words) => words.length > 0)) return "NOT_ALLOWED";
  } else {
    const checked = checkHints(state, hints, round.wordCounts, true);
    if (!checked.ok) return checked.code;
    round.childHints = checked.value;
  }
  if (whisper !== undefined) {
    if (cleanText(whisper) === "") {
      round.whisper = null;
    } else {
      const word = checkWord(state, whisper);
      if (!word.ok) return word.code;
      round.whisper = word.value;
    }
  }
  return null;
}
