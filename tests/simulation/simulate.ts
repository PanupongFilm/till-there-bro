import { afterAll, describe, expect, test } from "vitest";
import { ROLE_SIDE, type PlayerCount } from "@/game/config";
import { createGame } from "@/game/engine";
import type { GameState } from "@/game/types";
import { playBotGame } from "./play";

const GAMES = 1000;
const BATCHES = 10;
const REPLAYS = 50;

/** Some of these clash with the bots' words on purpose. */
const NAMES = ["แสง", "น้ำ", "ก", "Mint", "พี่ เย็น", "ไม้", "โอ๊ต", "เงียบ"];

/** One file per player count, so they run side by side. */
export function simulate(count: PlayerCount) {
  const wins: Record<string, number> = {};
  const minutes: number[] = [];

  const play = (seed: string) => {
    let endedAt = 0;
    const players = NAMES.slice(0, count).map((name, i) => ({ id: `p${i}`, name }));
    const end = playBotGame(createGame(players, seed, 0), {
      onState: (state) => {
        if (state.phase !== "GAME_OVER") endedAt = state.phaseEndsAt!;
      },
    });
    return { end, minutes: endedAt / 60_000 };
  };

  describe(`จำลอง ${GAMES} เกม ${count} คน`, () => {
    test.each(Array.from({ length: BATCHES }, (_, i) => i))("ชุดที่ %i", (batch) => {
      const size = GAMES / BATCHES;
      for (let i = batch * size; i < (batch + 1) * size; i++) {
        const game = play(`sim-${count}-${i}`);
        checkEnd(game.end);
        minutes.push(game.minutes);
        const { winner } = game.end.result!;
        wins[winner] = (wins[winner] ?? 0) + 1;
      }
    }, 60_000);

    test("seed เดิมให้ผลเหมือนเดิม", () => {
      for (let i = 0; i < REPLAYS; i++) {
        const seed = `sim-${count}-${i}`;
        expect(play(seed).end).toEqual(play(seed).end);
      }
    }, 60_000);

    afterAll(() => {
      minutes.sort((a, b) => a - b);
      console.log(
        `${count} คน: ${minutes.length} เกม, ` +
          `${minutes[0].toFixed(1)}–${minutes.at(-1)!.toFixed(1)} นาที, ` +
          `ชนะ ${JSON.stringify(wins)}`,
      );
    });
  });
}

function checkEnd(state: GameState) {
  const { winner, winnerIds } = state.result!;
  const side = state.players.filter((p) => ROLE_SIDE[p.role] === winner).map((p) => p.id);
  expect(winnerIds).toEqual(side);
  expect(winnerIds.length).toBeGreaterThan(0);
  expect(state.rounds).toHaveLength(6);
  expect(state.visits.length).toBeGreaterThan(0);
  expect(state.visits.length).toBeLessThanOrEqual(4);
  expect(state.sealed.length).toBeGreaterThan(0);
  expect(state.sealed.length).toBeLessThanOrEqual(2);
}
