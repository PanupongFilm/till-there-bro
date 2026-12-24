import { RULES, TIMER_LIMITS, TIMER_PRESETS, type TimerPreset } from "./config";
import type { Timers } from "./types";

const TIMER_KEYS = Object.keys(TIMER_LIMITS) as (keyof Timers)[];

/** Null when the times were set by hand. */
export function findPreset(timers: Timers): TimerPreset | null {
  const names = Object.keys(TIMER_PRESETS) as TimerPreset[];
  return names.find((n) => TIMER_KEYS.every((k) => TIMER_PRESETS[n][k] === timers[k])) ?? null;
}

/**
 * How long a game takes when every discussion runs to the end and the group
 * goes to the right room first. Wrong rooms and ties add a few minutes.
 */
export function estimateMinutes(timers: Timers): number {
  const { ghostSetup, result } = RULES.timersSec;
  const { roleReveal, question, review, night, answer, discuss, vote } = timers;
  const investigation = RULES.rounds * (question + review + night + answer + discuss);
  return Math.round((roleReveal + ghostSetup + investigation + 2 * (vote + result)) / 60);
}
