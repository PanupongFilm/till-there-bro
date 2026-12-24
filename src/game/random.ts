/** Seeded randomness. The cursor lives in GameState so results can be replayed. */
export type RandomSource = { seed: string; rngCursor: number };

/** cyrb53: hashes the whole seed, giving 53 usable bits. */
function hash53(text: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/** Integer in [0, max). Advances the cursor. */
export function randomInt(source: RandomSource, max: number): number {
  const value = hash53(`${source.rngCursor}:${source.seed}:${source.rngCursor}`);
  source.rngCursor += 1;
  return Math.floor((value / 2 ** 53) * max);
}

export function pick<T>(source: RandomSource, items: readonly T[]): T {
  if (items.length === 0) throw new Error("Cannot pick from an empty list");
  return items[randomInt(source, items.length)];
}

export function shuffle<T>(source: RandomSource, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(source, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
