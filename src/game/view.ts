import { ROOM_IDS, RULES } from "./config";
import { getPhaseId } from "./engine";
import {
  canSeeRound,
  canSeeVisit,
  currentRound,
  findPlayer,
  isActive,
  kidnapTargets,
  maxKidnapTargets,
  playerWithRole,
  rescuesLeft,
  voters,
} from "./rules";
import type {
  Answer,
  AnswerView,
  GameState,
  JamState,
  LegalAction,
  PlayerId,
  PlayerState,
  PlayerStatus,
  PlayerView,
  RolePrivateView,
  RoundState,
  SecretView,
} from "./types";

/**
 * Builds what one player may see, field by field. Never spread GameState or
 * PlayerState in here: a new secret field must stay hidden by default.
 */
export function toPlayerView(state: GameState, playerId: PlayerId): PlayerView {
  const me = findPlayer(state, playerId);
  if (!me) throw new Error("Player is not in this game");
  const round = state.rounds.at(-1);
  const inRound = ["QUESTION", "REVIEW", "NIGHT", "ANSWER", "DISCUSS"].includes(state.phase);
  const own = inRound ? round?.submissions.find((s) => s.playerId === me.id) : undefined;
  const dog = playerWithRole(state, "DOG");
  const { signal } = state.dog;

  return {
    phase: state.phase,
    phaseId: getPhaseId(state),
    phaseEndsAt: state.phaseEndsAt,
    round: state.rounds.length,
    totalRounds: RULES.rounds,
    isLastChance: state.isLastChance,
    me: {
      id: me.id,
      name: me.name,
      status: statusOf(state, me),
      private: privateView(state, me),
      question: own ? { text: own.text, pinned: own.pinned } : null,
      vote: state.vote?.votes[me.id] ?? null,
      canVote: state.vote !== null && voters(state).includes(me),
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      status: statusOf(state, p),
      isLostChild: p.role === "LOST_CHILD",
    })),
    rooms: ROOM_IDS.map((id) => ({
      id,
      visited: state.visits.find((visit) => visit.room === id)?.kind ?? null,
    })),
    questions:
      inRound && round
        ? round.questions.map((q, i) => ({
            id: q.id,
            text: q.text,
            wordCount: round.wordCounts[i] ?? null,
          }))
        : [],
    history: state.rounds
      .filter((r) => r.answers !== null)
      .map((r) => ({
        round: r.round,
        questions: r.questions.map((q, i) => ({
          id: q.id,
          text: q.text,
          wordCount: r.wordCounts[i],
        })),
        kidnapped: [...r.kidnapped],
        rescued: [...r.rescued],
        answers: canSeeRound(me, r.round)
          ? r.answers!.map((answer) => answerView(answer, me))
          : null,
        ...whisperView(r, me),
        ...jamView(r.jam, me),
      })),
    visits: state.visits.map((visit, index) => ({
      room: visit.room,
      kind: visit.kind,
      eliminated: visit.eliminated,
      ...(visit.trace?.answer && canSeeVisit(me, index)
        ? { traceHint: answerView(visit.trace.answer, me) }
        : {}),
      ...(visit.trace?.answer ? jamView(visit.trace.jam, me) : {}),
    })),
    ballot: state.vote
      ? { ballot: state.vote.ballot, options: [...state.vote.options] }
      : null,
    voteResults: state.closedVotes.map((vote) => ({
      kind: vote.kind,
      isLastChance: vote.isLastChance,
      ballot: vote.ballot,
      counts: { ...vote.counts },
      ...(vote.kind === "JAR" ? { votes: { ...vote.votes } } : {}),
      tied: [...vote.tied],
      winner: vote.winner,
      usedWheel: vote.usedWheel,
    })),
    sealed: state.sealed.map(({ playerId, isGhost }) => ({ playerId, isGhost })),
    dogSignal:
      signal && dog && isActive(me)
        ? { seq: signal.seq, playerId: dog.id, signal: signal.signal, target: signal.target }
        : null,
    summary: summaryView(state),
  };
}

function statusOf(state: GameState, player: PlayerState): PlayerStatus {
  if (player.eliminatedAtVisit !== null) return "ELIMINATED";
  if (player.kidnappedRound !== null) return "KIDNAPPED";
  if (state.sealed.some((s) => s.playerId === player.id)) return "SEALED";
  return "ACTIVE";
}

function answerView(answer: Answer, viewer: PlayerState): AnswerView {
  const knowsWords =
    viewer.role === "LOST_CHILD" || (viewer.role === "GHOST" && answer.by === "GHOST");
  return {
    words: answer.masked && [...answer.masked],
    ...(knowsWords && answer.words ? { fullWords: [...answer.words] } : {}),
  };
}

/** The lost child is not told when a whisper went undelivered. */
function whisperView(round: RoundState, viewer: PlayerState): { whisper?: string } {
  if (round.whisper === null) return {};
  const canRead =
    viewer.role === "LOST_CHILD" ||
    (viewer.role === "GIFTED" && round.whisperDelivered && canSeeRound(viewer, round.round));
  return canRead ? { whisper: round.whisper } : {};
}

function jamView(jam: JamState | null, viewer: PlayerState) {
  const canKnow = viewer.role === "LOST_CHILD" || viewer.role === "GHOST";
  return jam && canKnow ? { jam: jam.mode } : {};
}

function privateView(state: GameState, me: PlayerState): RolePrivateView {
  switch (me.role) {
    case "GHOST":
      return {
        role: "GHOST",
        secrets: secretView(state, true),
        kidnapsLeft: RULES.ghost.kidnapUses - state.ghost.kidnapsUsed,
        jamsLeft: RULES.ghost.jams - state.ghost.jamsUsed,
        traceJamsLeft: RULES.ghost.traceJams - state.ghost.traceJamsUsed,
        kidnapTargets: kidnapTargets(state),
        maxKidnapTargets: maxKidnapTargets(state),
        tonight: ghostTonight(state),
      };
    case "LOST_CHILD": {
      const answering = state.phase === "ANSWER";
      const trace = state.phase === "TRACE_HINT" ? state.visits.at(-1)?.trace : null;
      const round = answering ? currentRound(state) : null;
      return {
        role: "LOST_CHILD",
        secrets: secretView(state, state.phase !== "GHOST_SETUP"),
        jam: (round?.jam ?? trace?.jam)?.mode ?? null,
        draftHints: round
          ? round.childHints.map((words) => [...words])
          : trace && trace.childHint.length > 0
            ? [[...trace.childHint]]
            : [],
        draftWhisper: round?.whisper ?? null,
      };
    }
    case "ATHLETE": {
      const { escape } = state.athlete;
      return {
        role: "ATHLETE",
        rescuesLeft: rescuesLeft(state),
        escape: escape && {
          round: escape.round,
          roll: escape.roll,
          escaped: escape.escaped,
        },
        rescueTonight: state.phase === "NIGHT" ? currentRound(state).rescue : null,
      };
    }
    case "DOG": {
      const tonight = state.phase === "NIGHT" ? currentRound(state).sniff : null;
      return {
        role: "DOG",
        sniffsLeft: RULES.dog.maxSniffs - state.dog.sniffs.length - (tonight ? 1 : 0),
        sniffs: state.dog.sniffs.map(({ round, targets, hasGhost }) => ({
          round,
          targets: [targets[0], targets[1]],
          hasGhost,
        })),
        sniffTonight: tonight && [tonight[0], tonight[1]],
      };
    }
    default:
      return { role: me.role };
  }
}

function secretView(state: GameState, showRooms: boolean): SecretView {
  return {
    ghostId: playerWithRole(state, "GHOST")!.id,
    real: showRooms ? (state.hideout?.real ?? null) : null,
    decoy: showRooms ? (state.hideout?.decoy ?? null) : null,
  };
}

type GhostTonight = Extract<RolePrivateView, { role: "GHOST" }>["tonight"];

function ghostTonight(state: GameState): GhostTonight {
  let jam: JamState | null = null;
  if (state.phase === "NIGHT") {
    const round = currentRound(state);
    if (round.ghostMove?.type === "KIDNAP") {
      return { type: "KIDNAP", targets: [...round.ghostMove.targets] };
    }
    jam = round.jam;
  } else if (state.phase === "TRACE_NIGHT") {
    jam = state.visits.at(-1)?.trace?.jam ?? null;
  }
  if (!jam) return null;
  return { type: "JAM", mode: jam.mode, hints: jam.hints?.map((words) => [...words]) ?? null };
}

function summaryView(state: GameState): PlayerView["summary"] {
  if (state.phase !== "GAME_OVER" || !state.result || !state.hideout) return null;
  return {
    winner: state.result.winner,
    winnerIds: [...state.result.winnerIds],
    roles: Object.fromEntries(state.players.map((p) => [p.id, p.role])),
    real: state.hideout.real,
    decoy: state.hideout.decoy,
    jammedRounds: state.rounds.flatMap((r) =>
      r.jam ? [{ round: r.round, mode: r.jam.mode }] : [],
    ),
    jammedTraceRooms: state.visits.flatMap((v) =>
      v.trace?.jam ? [{ room: v.room, mode: v.trace.jam.mode }] : [],
    ),
  };
}

/** Uses the view alone, so the UI and the bots know no more than a player. */
export function getLegalActions(view: PlayerView): LegalAction[] {
  const { me, phase } = view;
  const mine = me.private;
  const isFree = me.status === "ACTIVE" || me.status === "SEALED";
  const others = view.players.filter((p) => p.id !== me.id);

  switch (phase) {
    case "GHOST_SETUP":
      return mine.role === "GHOST"
        ? [{ type: "CHOOSE_HIDEOUT", rooms: view.rooms.map((room) => room.id) }]
        : [];

    case "QUESTION": {
      const mayAsk = isFree && mine.role !== "LOST_CHILD" && mine.role !== "DOG";
      return mayAsk && !me.question
        ? [{ type: "SUBMIT_QUESTION", canPin: mine.role === "GIFTED" }]
        : [];
    }

    case "REVIEW":
      return mine.role === "LOST_CHILD" && view.questions.length > 0
        ? [{ type: "REJECT_QUESTION", questionIds: view.questions.map((q) => q.id) }]
        : [];

    case "NIGHT":
      if (mine.role === "GHOST") {
        const actions = jamActions(
          mine.tonight,
          mine.jamsLeft,
          view.questions.map((q) => q.wordCount ?? 0),
        );
        if (!mine.tonight && mine.kidnapsLeft > 0 && mine.kidnapTargets.length > 0) {
          actions.push({
            type: "KIDNAP",
            targets: mine.kidnapTargets,
            maxTargets: mine.maxKidnapTargets,
          });
        }
        return actions;
      }
      if (mine.role === "ATHLETE" && isFree && mine.rescuesLeft > 0) {
        const taken = others.filter((p) => p.status === "KIDNAPPED").map((p) => p.id);
        return taken.length > 0 ? [{ type: "RESCUE", targets: taken }] : [];
      }
      if (mine.role === "DOG" && mine.sniffsLeft > 0 && !mine.sniffTonight) {
        return [
          { type: "SNIFF", targets: others.filter((p) => !p.isLostChild).map((p) => p.id) },
        ];
      }
      return [];

    case "ANSWER":
      if (mine.role !== "LOST_CHILD") return [];
      return [
        {
          type: "SUBMIT_HINTS",
          wordCounts:
            mine.jam === "REPLACE" ? [] : view.questions.map((q) => q.wordCount ?? 0),
          canWhisper: true,
        },
      ];

    case "DISCUSS":
      return mine.role === "DOG"
        ? [{ type: "DOG_SIGNAL", targets: others.map((p) => p.id) }]
        : [];

    case "ROOM_VOTE":
      return me.canVote && view.ballot
        ? [
            {
              type: "VOTE_ROOM",
              rooms: view.rooms.map((r) => r.id).filter((id) => view.ballot!.options.includes(id)),
            },
          ]
        : [];

    case "TRACE_NIGHT":
      return mine.role === "GHOST"
        ? jamActions(mine.tonight, mine.traceJamsLeft, [RULES.hints.traceWords])
        : [];

    case "TRACE_HINT":
      return mine.role === "LOST_CHILD" && mine.jam !== "REPLACE"
        ? [{ type: "SUBMIT_HINTS", wordCounts: [RULES.hints.traceWords], canWhisper: false }]
        : [];

    case "JAR_VOTE":
      return me.canVote && view.ballot
        ? [{ type: "VOTE_JAR", targets: [...view.ballot.options] }]
        : [];

    default:
      return [];
  }
}

function jamActions(
  tonight: GhostTonight,
  usesLeft: number,
  wordCounts: number[],
): LegalAction[] {
  if (tonight) {
    const isReserved =
      tonight.type === "JAM" && tonight.mode === "REPLACE" && tonight.hints === null;
    return isReserved ? [{ type: "JAM", modes: ["REPLACE"], wordCounts }] : [];
  }
  return usesLeft > 0 ? [{ type: "JAM", modes: ["OPPOSITE", "REPLACE"], wordCounts }] : [];
}
