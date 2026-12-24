import { RULES } from "./config";
import { type RandomSource, shuffle } from "./random";
import { graphemes } from "./text";

/** Hides about 40% of a word, whole Thai graphemes only, and at least one. */
export function maskWord(source: RandomSource, word: string): string {
  const parts = graphemes(word);
  const hiddenCount = Math.max(1, Math.round(parts.length * RULES.hints.maskRatio));
  const hidden = new Set(shuffle(source, [...parts.keys()]).slice(0, hiddenCount));
  return parts.map((part, index) => (hidden.has(index) ? "_" : part)).join("");
}
