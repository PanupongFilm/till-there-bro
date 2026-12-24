export type PlayerId = string;
export type Role =
  | "LOST_CHILD"
  | "GHOST"
  | "GIFTED"
  | "ATHLETE"
  | "STUDENT"
  | "TROUBLEMAKER"
  | "DOG";
export type Side = "STUDENTS" | "GHOST" | "TROUBLEMAKER";
export type RoomId =
  | "CLASSROOM"
  | "RESTROOM"
  | "LIBRARY"
  | "INFIRMARY"
  | "GYM"
  | "MUSIC_ROOM"
  | "CANTEEN"
  | "SCIENCE_LAB"
  | "ROOFTOP";
export type RoomKind = "REAL" | "DECOY" | "TRACE";

export type Phase =
  | "LOBBY"
  | "ROLE_REVEAL"
  | "GHOST_SETUP"
  | "QUESTION"
  | "REVIEW"
  | "NIGHT"
  | "ANSWER"
  | "DISCUSS"
  | "ROOM_VOTE"
  | "ROOM_RESULT"
  | "TRACE_NIGHT"
  | "TRACE_HINT"
  | "JAR_VOTE"
  | "JAR_RESULT"
  | "GAME_OVER";

export type JamMode = "OPPOSITE" | "REPLACE";

/**
 * REPLACE with `hints: []` reserves the choice before the ghost has finished
 * typing. If the full hints never arrive, it becomes OPPOSITE.
 */
export type Jam = { mode: "OPPOSITE" } | { mode: "REPLACE"; hints: string[][] };

export type DogSignal = "BARK" | "HOWL" | "SIT";

export type ActionBody =
  | { type: "CHOOSE_HIDEOUT"; real: RoomId; decoy: RoomId }
  | { type: "SUBMIT_QUESTION"; text: string; pin?: boolean }
  | { type: "REJECT_QUESTION"; questionId: string }
  | { type: "KIDNAP"; targets: PlayerId[] }
  | { type: "JAM"; jam: Jam }
  | { type: "RESCUE"; target: PlayerId }
  | { type: "SNIFF"; targets: [PlayerId, PlayerId] }
  /** An empty array for a question means "not answered yet". */
  | { type: "SUBMIT_HINTS"; hints: string[][]; whisper?: string }
  | { type: "DOG_SIGNAL"; signal: DogSignal; target?: PlayerId }
  | { type: "VOTE_ROOM"; room: RoomId }
  | { type: "VOTE_JAR"; target: PlayerId };

export type Action = ActionBody & { playerId: PlayerId; phaseId: string };

export type RuleErrorCode =
  | "STALE_PHASE"
  | "PHASE_CLOSED"
  | "NOT_ALLOWED"
  | "ALREADY_USED"
  | "INVALID_TARGET"
  | "INVALID_QUESTION"
  | "DUPLICATE_QUESTION"
  | "WRONG_WORD_COUNT"
  | "INVALID_WORD"
  | "FORBIDDEN_NAME";

export type RuleError = { code: RuleErrorCode; message: string };

export type Result =
  | { ok: true; state: GameState }
  | { ok: false; error: RuleError };

export type Player = { id: PlayerId; name: string };

// ---------------------------------------------------------------------------
// GameState: server only, plain JSON. Never send any part of it to a client.
// ---------------------------------------------------------------------------

export type PlayerState = Player & {
  role: Role;
  /** Round in which the player was taken, or null when free. */
  kidnappedRound: number | null;
  /** Index of the room visit whose wheel removed the player. */
  eliminatedAtVisit: number | null;
};

export type Question = { id: string; text: string };

/** Hints as shown to players. `words: null` means no signal. */
export type Answer = {
  words: string[] | null;
  masked: string[] | null;
  by: "CHILD" | "GHOST";
};

export type JamState = { mode: JamMode; hints: string[][] | null };

export type RoundState = {
  round: number;
  submissions: { playerId: PlayerId; text: string; pinned: boolean }[];
  questions: Question[];
  reserves: Question[];
  /** Empty until REVIEW ends. */
  wordCounts: number[];
  ghostMove: { type: "KIDNAP"; targets: PlayerId[] } | { type: "JAM" } | null;
  jam: JamState | null;
  rescue: PlayerId | null;
  sniff: [PlayerId, PlayerId] | null;
  /** Public events. Filled in when they become visible. */
  kidnapped: PlayerId[];
  rescued: PlayerId[];
  childHints: string[][];
  whisper: string | null;
  whisperDelivered: boolean;
  /** Null until DISCUSS starts. */
  answers: Answer[] | null;
};

export type TraceState = {
  jam: JamState | null;
  childHint: string[];
  answer: Answer | null;
};

export type RoomVisit = {
  room: RoomId;
  kind: RoomKind;
  eliminated: PlayerId | null;
  trace: TraceState | null;
};

export type OpenVote = {
  ballot: number;
  options: string[];
  votes: Record<PlayerId, string>;
};

export type ClosedVote = {
  kind: "ROOM" | "JAR";
  isLastChance: boolean;
  ballot: number;
  counts: Record<string, number>;
  votes: Record<PlayerId, string>;
  tied: string[];
  /** Null when the tie goes to another ballot. */
  winner: string | null;
  usedWheel: boolean;
};

export type GameResult = { winner: Side; winnerIds: PlayerId[] };

/** Seconds for each phase that the host may change before a game. */
export type Timers = {
  roleReveal: number;
  question: number;
  review: number;
  night: number;
  answer: number;
  discuss: number;
  vote: number;
};

export type GameState = {
  seed: string;
  rngCursor: number;
  timers: Timers;
  players: PlayerState[];
  phase: Phase;
  phaseSeq: number;
  /** Null only in GAME_OVER. */
  phaseEndsAt: number | null;
  hideout: { real: RoomId; decoy: RoomId } | null;
  rounds: RoundState[];
  ghost: { jamsUsed: number; traceJamsUsed: number; kidnapsUsed: number };
  athlete: {
    rescuesUsed: number;
    escape: { round: number; roll: number; escaped: boolean } | null;
  };
  dog: {
    sniffs: { round: number; targets: [PlayerId, PlayerId]; hasGhost: boolean }[];
    signal: { seq: number; signal: DogSignal; target: PlayerId | null } | null;
  };
  visits: RoomVisit[];
  traceRetriesUsed: number;
  decoyRetriesUsed: number;
  vote: OpenVote | null;
  closedVotes: ClosedVote[];
  isLastChance: boolean;
  childFound: boolean;
  sealed: { playerId: PlayerId; isGhost: boolean }[];
  result: GameResult | null;
};

// ---------------------------------------------------------------------------
// PlayerView: the only game data a client may receive.
// ---------------------------------------------------------------------------

export type PlayerStatus = "ACTIVE" | "KIDNAPPED" | "ELIMINATED" | "SEALED";

export type AnswerView = {
  /** Masked words. Null means no signal. */
  words: string[] | null;
  /** Only for the lost child, and for the ghost's own typed words. */
  fullWords?: string[];
};

export type RoundView = {
  round: number;
  questions: { id: string; text: string; wordCount: number }[];
  kidnapped: PlayerId[];
  rescued: PlayerId[];
  /** Null when this viewer may not see the hints. */
  answers: AnswerView[] | null;
  /** Only for the gifted student and the lost child. */
  whisper?: string;
  /** Only for the ghost and the lost child. */
  jam?: JamMode;
};

export type VoteResultView = {
  kind: "ROOM" | "JAR";
  isLastChance: boolean;
  ballot: number;
  counts: Record<string, number>;
  /** Who voted for whom. Jar votes only. */
  votes?: Record<PlayerId, PlayerId>;
  tied: string[];
  winner: string | null;
  usedWheel: boolean;
};

export type SecretView = { ghostId: PlayerId; real: RoomId | null; decoy: RoomId | null };

export type RolePrivateView =
  | {
      role: "GHOST";
      secrets: SecretView;
      kidnapsLeft: number;
      jamsLeft: number;
      traceJamsLeft: number;
      kidnapTargets: PlayerId[];
      maxKidnapTargets: number;
      /** What the ghost has already chosen in the current night phase. */
      tonight:
        | { type: "KIDNAP"; targets: PlayerId[] }
        | { type: "JAM"; mode: JamMode; hints: string[][] | null }
        | null;
    }
  | {
      role: "LOST_CHILD";
      secrets: SecretView;
      /** Jam in effect for the answer being written now. */
      jam: JamMode | null;
      draftHints: string[][];
      draftWhisper: string | null;
    }
  | {
      role: "ATHLETE";
      rescuesLeft: number;
      escape: { round: number; roll: number; escaped: boolean } | null;
      rescueTonight: PlayerId | null;
    }
  | {
      role: "DOG";
      sniffsLeft: number;
      sniffs: { round: number; targets: [PlayerId, PlayerId]; hasGhost: boolean }[];
      sniffTonight: [PlayerId, PlayerId] | null;
    }
  | { role: "GIFTED" }
  | { role: "STUDENT" }
  | { role: "TROUBLEMAKER" };

export type PlayerView = {
  phase: Phase;
  phaseId: string;
  phaseEndsAt: number | null;
  round: number;
  totalRounds: number;
  isLastChance: boolean;
  me: Player & {
    status: PlayerStatus;
    private: RolePrivateView;
    /** This player's own question in the current round. */
    question: { text: string; pinned: boolean } | null;
    /** This player's own vote in the open ballot. */
    vote: string | null;
    canVote: boolean;
  };
  players: (Player & { status: PlayerStatus; isLostChild: boolean })[];
  rooms: { id: RoomId; visited: RoomKind | null }[];
  /** Questions of the current round. `wordCount` is null during REVIEW. */
  questions: { id: string; text: string; wordCount: number | null }[];
  /** Rounds whose hints are out. */
  history: RoundView[];
  visits: {
    room: RoomId;
    kind: RoomKind;
    eliminated: PlayerId | null;
    /** Undefined while there is no hint yet or this viewer may not see it. */
    traceHint?: AnswerView;
    jam?: JamMode;
  }[];
  ballot: { ballot: number; options: string[] } | null;
  voteResults: VoteResultView[];
  sealed: { playerId: PlayerId; isGhost: boolean }[];
  dogSignal: {
    seq: number;
    playerId: PlayerId;
    signal: DogSignal;
    target: PlayerId | null;
  } | null;
  /** Only in GAME_OVER. */
  summary: {
    winner: Side;
    winnerIds: PlayerId[];
    roles: Record<PlayerId, Role>;
    real: RoomId;
    decoy: RoomId;
    jammedRounds: { round: number; mode: JamMode }[];
    jammedTraceRooms: { room: RoomId; mode: JamMode }[];
  } | null;
};

/** What the viewer may do right now. Shared by the UI and the bots. */
export type LegalAction =
  | { type: "CHOOSE_HIDEOUT"; rooms: RoomId[] }
  | { type: "SUBMIT_QUESTION"; canPin: boolean }
  | { type: "REJECT_QUESTION"; questionIds: string[] }
  | { type: "KIDNAP"; targets: PlayerId[]; maxTargets: number }
  | { type: "JAM"; modes: JamMode[]; wordCounts: number[] }
  | { type: "RESCUE"; targets: PlayerId[] }
  | { type: "SNIFF"; targets: PlayerId[] }
  | { type: "SUBMIT_HINTS"; wordCounts: number[]; canWhisper: boolean }
  | { type: "DOG_SIGNAL"; targets: PlayerId[] }
  | { type: "VOTE_ROOM"; rooms: RoomId[] }
  | { type: "VOTE_JAR"; targets: PlayerId[] };
