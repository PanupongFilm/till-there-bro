import { describe, expect, test } from "vitest";
import { ROLE_COUNTS, type PlayerCount } from "@/game/config";
import { createGame } from "@/game/engine";
import { maskWord } from "@/game/mask";
import { randomInt } from "@/game/random";
import { graphemes } from "@/game/text";
import { NOW, act, errorOf, goTo, newGame, next } from "./helpers";

const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `คน${i}` }));

describe("แจกบท", () => {
  test.each([5, 6, 7, 8] as PlayerCount[])("จำนวนบทบาทถูกต้องสำหรับ %i คน", (count) => {
    for (let i = 0; i < 20; i++) {
      const state = createGame(people(count), `s${i}`, NOW);
      for (const [role, amount] of Object.entries(ROLE_COUNTS[count])) {
        expect(state.players.filter((p) => p.role === role)).toHaveLength(amount);
      }
    }
  });

  test("รับเฉพาะ 5–8 คน และ id ต้องไม่ซ้ำ", () => {
    expect(() => createGame(people(4), "s", NOW)).toThrow();
    expect(() => createGame(people(9), "s", NOW)).toThrow();
    expect(() => createGame([...people(4), { id: "p0", name: "ซ้ำ" }], "s", NOW)).toThrow();
  });

  test("ทุกคนมีโอกาสได้บทผีใกล้เคียงกัน", () => {
    const counts = new Array(5).fill(0);
    for (let i = 0; i < 1000; i++) {
      const state = createGame(people(5), `fair-${i}`, NOW);
      counts[state.players.findIndex((p) => p.role === "GHOST")]++;
    }
    for (const count of counts) expect(count).toBeGreaterThan(140);
  });
});

describe("ผีเลือกห้อง", () => {
  test("ห้องจริงกับห้องหลอกต้องไม่ซ้ำกัน และผีเลือกได้คนเดียว", () => {
    const state = goTo(newGame(5), "GHOST_SETUP");
    const same = { type: "CHOOSE_HIDEOUT", real: "GYM", decoy: "GYM" } as const;
    const valid = { type: "CHOOSE_HIDEOUT", real: "GYM", decoy: "LIBRARY" } as const;
    expect(errorOf(state, "ghost", same)).toBe("INVALID_TARGET");
    expect(errorOf(state, "student1", valid)).toBe("NOT_ALLOWED");
    expect(act(state, "ghost", valid).hideout).toEqual({ real: "GYM", decoy: "LIBRARY" });
  });

  test("เลือกไม่ทันแล้วระบบสุ่มให้", () => {
    const state = next(goTo(newGame(5), "GHOST_SETUP"));
    expect(state.phase).toBe("QUESTION");
    expect(state.hideout).not.toBeNull();
    expect(state.hideout!.real).not.toBe(state.hideout!.decoy);
  });
});

describe("ซ่อนตัวอักษร", () => {
  const COMBINING = /^[\u0E31\u0E33-\u0E3A\u0E47-\u0E4E]/;

  test.each([
    ["ก", 1],
    ["ผี", 1],
    ["เด็ก", 1],
    ["น้ำแข็ง", 2],
    ["กระดานดำ", 3],
  ])("%s ซ่อน %i กลุ่ม โดยสระและวรรณยุกต์ไม่หลุด", (word, hidden) => {
    for (let i = 0; i < 50; i++) {
      const masked = maskWord({ seed: `m${i}`, rngCursor: 0 }, word);
      expect(masked.split("_").length - 1).toBe(hidden);
      expect(graphemes(masked)).toHaveLength(graphemes(word).length);
      for (const piece of masked.split("_")) expect(piece).not.toMatch(COMBINING);
    }
  });
});

test("ตัวสุ่มกระจายสม่ำเสมอ", () => {
  const source = { seed: "uniform", rngCursor: 0 };
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 8000; i++) counts[randomInt(source, 4)]++;
  for (const count of counts) expect(Math.abs(count - 2000)).toBeLessThan(200);
});
