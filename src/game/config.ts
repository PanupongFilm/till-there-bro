import type { Role, RoomId, Side } from "./types";

/** ตัวเลขปรับสมดุลอยู่ที่นี่ที่เดียว */
export const RULES = {
  players: { min: 5, max: 8 },
  rounds: 6,
  questions: { perPlayer: 1, maxPerRound: 3, pinsPerRound: 1, maxLength: 80 },
  hints: {
    minWords: 1,
    maxWords: 4,
    maxGraphemesPerWord: 12,
    maskRatio: 0.4,
    whisperWords: 1,
    traceWords: 1,
  },
  ghost: {
    jams: 4,
    traceJams: 1,
    kidnapUses: 1,
    kidnapTargets: { 5: 1, 6: 1, 7: 2, 8: 2 },
  },
  dog: { maxSniffs: 2, sniffsPerRound: 1 },
  athlete: { rescues: 1, escapeRolls: [2, 4], escapeDie: 4 },
  rooms: { traceRetries: 1, decoyRetries: 1, minVotersAfterDecoy: 3 },
  votes: { revotes: 1, lastChances: 1 },
  bots: { minDelaySec: 1, maxDelaySec: 3 },
  room: { codeLength: 5, maxNameLength: 20, offlineSec: 10, hostTimeoutSec: 30 },
  timersSec: {
    roleReveal: 20,
    ghostSetup: 45,
    question: 60,
    review: 20,
    night: 45,
    answer: 90,
    discuss: 120,
    roomVote: 60,
    traceNight: 30,
    traceHint: 60,
    jarVote: 60,
    result: 10,
  },
} as const;

export type PlayerCount = keyof typeof RULES.ghost.kidnapTargets;

export const ROLE_COUNTS: Record<PlayerCount, Record<Role, number>> = {
  5: { LOST_CHILD: 1, GHOST: 1, GIFTED: 1, ATHLETE: 1, STUDENT: 1, TROUBLEMAKER: 0, DOG: 0 },
  6: { LOST_CHILD: 1, GHOST: 1, GIFTED: 1, ATHLETE: 1, STUDENT: 2, TROUBLEMAKER: 0, DOG: 0 },
  7: { LOST_CHILD: 1, GHOST: 1, GIFTED: 1, ATHLETE: 1, STUDENT: 2, TROUBLEMAKER: 1, DOG: 0 },
  8: { LOST_CHILD: 1, GHOST: 1, GIFTED: 1, ATHLETE: 1, STUDENT: 2, TROUBLEMAKER: 1, DOG: 1 },
};

export const ROLE_SIDE: Record<Role, Side> = {
  LOST_CHILD: "STUDENTS",
  STUDENT: "STUDENTS",
  GIFTED: "STUDENTS",
  ATHLETE: "STUDENTS",
  DOG: "STUDENTS",
  TROUBLEMAKER: "TROUBLEMAKER",
  GHOST: "GHOST",
};

export const ROOM_NAMES: Record<RoomId, string> = {
  CLASSROOM: "ห้องเรียน",
  RESTROOM: "ห้องน้ำ",
  LIBRARY: "ห้องสมุด",
  INFIRMARY: "ห้องพยาบาล",
  GYM: "โรงยิม",
};

export const ROOM_IDS = Object.keys(ROOM_NAMES) as RoomId[];

export const ROLES = Object.keys(ROLE_SIDE) as Role[];
