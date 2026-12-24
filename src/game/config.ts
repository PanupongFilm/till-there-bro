import type { Role, RoomId, Side, Timers } from "./types";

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
  /** About how long the lost child types. Covers for rounds the ghost wrote. */
  typing: { baseSec: 20, secPerWord: 5, spread: 0.2 },
  room: { codeLength: 5, maxNameLength: 20, offlineSec: 10, hostTimeoutSec: 30 },
  timersSec: {
    roleReveal: 20,
    ghostSetup: 45,
    question: 60,
    review: 20,
    night: 45,
    answer: 90,
    discuss: 120,
    vote: 60,
    traceNight: 30,
    traceHint: 60,
    result: 10,
  },
} as const;

/** The times a host may change in the lobby, in seconds. The others are fixed. */
export const TIMER_LIMITS: Record<keyof Timers, { min: number; max: number; step: number }> = {
  roleReveal: { min: 10, max: 120, step: 10 },
  question: { min: 30, max: 180, step: 15 },
  review: { min: 10, max: 60, step: 10 },
  night: { min: 30, max: 120, step: 15 },
  answer: { min: 45, max: 240, step: 15 },
  discuss: { min: 30, max: 600, step: 30 },
  vote: { min: 30, max: 180, step: 15 },
};

export type TimerPreset = "FAST" | "NORMAL" | "SLOW";

const { roleReveal, question, review, night, answer, discuss, vote } = RULES.timersSec;

export const TIMER_PRESETS: Record<TimerPreset, Timers> = {
  FAST: { roleReveal: 20, question: 45, review: 20, night: 30, answer: 75, discuss: 60, vote: 30 },
  NORMAL: { roleReveal, question, review, night, answer, discuss, vote },
  SLOW: { roleReveal: 30, question: 90, review: 30, night: 60, answer: 120, discuss: 180, vote: 90 },
};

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
  MUSIC_ROOM: "ห้องดนตรีไทย",
  CANTEEN: "โรงอาหาร",
  SCIENCE_LAB: "ห้องวิทยาศาสตร์",
  ROOFTOP: "ดาดฟ้า",
};

export const ROOM_IDS = Object.keys(ROOM_NAMES) as RoomId[];

export const ROLES = Object.keys(ROLE_SIDE) as Role[];
