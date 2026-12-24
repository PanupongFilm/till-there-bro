import { describe, expect, test } from "vitest";
import { RULES } from "@/game/config";
import { applyAction, getPhaseId } from "@/game/engine";
import type { ActionBody, GameState } from "@/game/types";
import { toPlayerView } from "@/game/view";
import {
  NOW,
  act,
  errorOf,
  findSeed,
  goTo,
  next,
  toNight,
  toRoomVote,
  withHideout,
} from "./helpers";

const ask = (text: string, pin?: boolean): ActionBody => ({ type: "SUBMIT_QUESTION", text, pin });
const kidnap = (...targets: string[]): ActionBody => ({ type: "KIDNAP", targets });
const status = (state: GameState, id: string) =>
  toPlayerView(state, "child").players.find((p) => p.id === id)!.status;

describe("แอ็กชันที่ต้องโดนปฏิเสธ", () => {
  test("phaseId เก่า ผิดช่วง ผิดบท และหมดเวลา", () => {
    const state = withHideout(5);
    const old = { ...ask("ที่ไหนมืด"), playerId: "student1", phaseId: "0:OLD" };
    expect(applyAction(state, old, NOW)).toMatchObject({ error: { code: "STALE_PHASE" } });
    const late = { ...ask("ที่ไหนมืด"), playerId: "student1", phaseId: getPhaseId(state) };
    expect(applyAction(state, late, state.phaseEndsAt!)).toMatchObject({
      error: { code: "PHASE_CLOSED" },
    });
    expect(errorOf(state, "ghost", kidnap("student1"))).toBe("NOT_ALLOWED");
    expect(errorOf(state, "nobody", ask("ที่ไหนมืด"))).toBe("NOT_ALLOWED");
    const night = toNight(5);
    expect(errorOf(night, "student1", kidnap("gifted"))).toBe("NOT_ALLOWED");
    expect(errorOf(night, "student1", { type: "RESCUE", target: "gifted" })).toBe("NOT_ALLOWED");
  });

  test("แอ็กชันไม่แก้ state เดิม", () => {
    const state = withHideout(5);
    const before = structuredClone(state);
    act(state, "student1", ask("ที่ไหนมืด"));
    next(state);
    expect(state).toEqual(before);
  });
});

describe("คำถาม", () => {
  test("ส่งได้คนละ 1 ข้อ วิญญาณเด็กและหมาส่งไม่ได้ ปักหมุดได้เฉพาะเด็กมีของ", () => {
    const state = withHideout(8);
    const asked = act(state, "student1", ask("ที่ไหนมืด"));
    expect(errorOf(asked, "student1", ask("อีกข้อ"))).toBe("ALREADY_USED");
    expect(errorOf(state, "child", ask("ที่ไหนมืด"))).toBe("NOT_ALLOWED");
    expect(errorOf(state, "dog", ask("ที่ไหนมืด"))).toBe("NOT_ALLOWED");
    expect(errorOf(state, "student1", ask("ที่ไหนมืด", true))).toBe("NOT_ALLOWED");
    expect(errorOf(state, "gifted", ask("ที่ไหนมืด", true))).toBeNull();
    expect(errorOf(state, "ghost", ask("ที่ไหนมืด"))).toBeNull();
  });

  test("ว่างหรือยาวเกินไม่ได้", () => {
    const state = withHideout(5);
    expect(errorOf(state, "student1", ask("   "))).toBe("INVALID_QUESTION");
    expect(errorOf(state, "student1", ask("ก".repeat(81)))).toBe("INVALID_QUESTION");
    expect(errorOf(state, "student1", ask("ก".repeat(80)))).toBeNull();
  });

  test("ซ้ำกับคำถามที่ใช้ในรอบก่อนไม่ได้", () => {
    let state = act(withHideout(5), "student1", ask("ที่ไหนมืด"));
    state = goTo(state, "QUESTION", 2);
    expect(errorOf(state, "gifted", ask(" ที่ไหนมืด "))).toBe("DUPLICATE_QUESTION");
  });

  test("คำถามที่ปักหมุดถูกเลือกก่อนเสมอ และตำแหน่งไม่บอกใบ้", () => {
    const positions = new Set<number>();
    const ids = new Set<string>();
    for (let i = 0; i < 60; i++) {
      let state = withHideout(8, `pin-${i}`);
      for (const id of ["ghost", "student1", "student2", "athlete", "trouble"]) {
        state = act(state, id, ask(`ถามโดย ${id}`));
      }
      state = next(act(state, "gifted", ask("ข้อปักหมุด", true)));
      const { questions } = toPlayerView(state, "student1");
      expect(questions).toHaveLength(3);
      const index = questions.findIndex((q) => q.text === "ข้อปักหมุด");
      expect(index).toBeGreaterThanOrEqual(0);
      positions.add(index);
      ids.add(questions[index].id);
    }
    expect(positions.size).toBe(3);
    expect(ids.size).toBe(3);
  });

  test("ข้อความซ้ำในรอบเดียวกันรวมเป็นข้อเดียว", () => {
    let state = act(withHideout(5), "student1", ask("ที่ไหนมืด"));
    state = next(act(state, "athlete", ask("ที่ไหนมืด")));
    expect(state.rounds[0].questions).toHaveLength(1);
  });

  test("ปฏิเสธแล้วใช้คำถามสำรอง หมดสำรองแล้วข้ามข้อนั้น", () => {
    let state = withHideout(8);
    for (const id of ["ghost", "student1", "student2"]) state = act(state, id, ask(`ถาม ${id}`));
    state = next(act(state, "athlete", ask("ถาม athlete")));
    const first = state.rounds[0].questions[0].id;
    const reject = (questionId: string): ActionBody => ({ type: "REJECT_QUESTION", questionId });
    expect(errorOf(state, "student1", reject(first))).toBe("NOT_ALLOWED");
    state = act(state, "child", reject(first));
    expect(state.rounds[0].questions).toHaveLength(3);
    expect(state.rounds[0].questions.map((q) => q.id)).not.toContain(first);
    expect(errorOf(state, "child", reject(first))).toBe("INVALID_TARGET");
    state = act(state, "child", reject(state.rounds[0].questions[0].id));
    expect(state.rounds[0].questions).toHaveLength(2);
  });

  test("สุ่ม 1–4 คำต่อข้อ และทุกคนเห็นจำนวน", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const view = toPlayerView(toNight(5, `w${i}`, 3), "student1");
      for (const q of view.questions) seen.add(q.wordCount!);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("ลักพาตัว", () => {
  test("ลักหมา วิญญาณเด็ก ตัวเอง หรือคนซ้ำไม่ได้", () => {
    const state = toNight(8);
    for (const targets of [["dog"], ["child"], ["ghost"], ["gifted", "gifted"], ["nobody"], []]) {
      expect(errorOf(state, "ghost", kidnap(...targets))).toBe("INVALID_TARGET");
    }
  });

  test.each([5, 6] as const)("เกม %i คนลักได้ 1 คน", (count) => {
    const state = toNight(count);
    expect(errorOf(state, "ghost", kidnap("gifted", "student1"))).toBe("INVALID_TARGET");
    expect(errorOf(state, "ghost", kidnap("gifted"))).toBeNull();
  });

  test.each([7, 8] as const)("เกม %i คนลักได้ 2 คน", (count) => {
    const state = toNight(count);
    expect(errorOf(state, "ghost", kidnap("gifted", "student1", "student2"))).toBe(
      "INVALID_TARGET",
    );
    const after = next(act(state, "ghost", kidnap("gifted", "student1")));
    expect(status(after, "gifted")).toBe("KIDNAPPED");
    expect(status(after, "student1")).toBe("KIDNAPPED");
  });

  test("ใช้ได้ 1 ครั้งต่อเกม และคืนละ 1 อย่าง", () => {
    const state = act(toNight(7), "ghost", kidnap("gifted"));
    const jam: ActionBody = { type: "JAM", jam: { mode: "OPPOSITE" } };
    expect(errorOf(state, "ghost", jam)).toBe("ALREADY_USED");
    expect(errorOf(state, "ghost", kidnap("student1"))).toBe("ALREADY_USED");
    expect(errorOf(goTo(state, "NIGHT", 2), "ghost", kidnap("student1"))).toBe("ALREADY_USED");
  });

  test("คนที่ถูกลักถามไม่ได้ ใช้ความสามารถไม่ได้ และโหวตใน Phase 2 ไม่ได้", () => {
    let state = next(act(toNight(5), "ghost", kidnap("gifted")));
    state = goTo(state, "QUESTION", 2);
    expect(errorOf(state, "gifted", ask("ช่วยด้วย"))).toBe("NOT_ALLOWED");
    state = goTo(state, "ROOM_VOTE");
    expect(errorOf(state, "gifted", { type: "VOTE_ROOM", room: "GYM" })).toBe("NOT_ALLOWED");
    state = goTo(state, "JAR_VOTE");
    expect(errorOf(state, "gifted", { type: "VOTE_JAR", target: "ghost" })).toBe("NOT_ALLOWED");
    expect(errorOf(state, "student1", { type: "VOTE_JAR", target: "gifted" })).toBe(
      "INVALID_TARGET",
    );
  });
});

describe("นักกีฬา", () => {
  const taken = (seed: string) => next(act(toNight(7, seed), "ghost", kidnap("athlete")));

  test("ได้ 2 หรือ 4 หนีรอดแต่ช่วยใครไม่ได้ ได้ 1 หรือ 3 ถูกลัก", () => {
    const rolls = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const state = taken(`roll-${i}`);
      const { roll, escaped } = state.athlete.escape!;
      rolls.add(roll);
      expect(escaped).toBe(roll === 2 || roll === 4);
      expect(status(state, "athlete")).toBe(escaped ? "ACTIVE" : "KIDNAPPED");
    }
    expect([...rolls].sort()).toEqual([1, 2, 3, 4]);
  });

  test("หนีรอดแล้วช่วยเพื่อนที่ถูกลักคืนเดียวกันไม่ได้", () => {
    const both = (seed: string) =>
      next(act(toNight(7, seed), "ghost", kidnap("athlete", "gifted")));
    const state = both(findSeed((seed) => both(seed).athlete.escape!.escaped));
    expect(errorOf(goTo(state, "NIGHT", 2), "athlete", { type: "RESCUE", target: "gifted" })).toBe(
      "ALREADY_USED",
    );
  });

  test("ช่วยได้ตั้งแต่คืนถัดไป กลับมาช่วงอภิปราย และช่วยได้คนเดียว", () => {
    let state = toNight(7);
    expect(errorOf(state, "athlete", { type: "RESCUE", target: "gifted" })).toBe("INVALID_TARGET");
    state = goTo(act(state, "ghost", kidnap("gifted", "student1")), "NIGHT", 2);
    state = act(state, "athlete", { type: "RESCUE", target: "gifted" });
    expect(errorOf(state, "athlete", { type: "RESCUE", target: "student1" })).toBe("ALREADY_USED");
    state = next(state);
    expect(status(state, "gifted")).toBe("KIDNAPPED");
    state = next(state);
    expect(state.phase).toBe("DISCUSS");
    expect(status(state, "gifted")).toBe("ACTIVE");
    expect(status(state, "student1")).toBe("KIDNAPPED");
    expect(toPlayerView(state, "student2").history[1].rescued).toEqual(["gifted"]);
    state = goTo(state, "NIGHT", 3);
    expect(errorOf(state, "athlete", { type: "RESCUE", target: "student1" })).toBe("ALREADY_USED");
  });
});

describe("หมา", () => {
  const sniff = (a: string, b: string): ActionBody => ({ type: "SNIFF", targets: [a, b] });

  test("ดมรอบละครั้ง และครั้งที่ 3 ไม่ได้", () => {
    let state = act(toNight(8), "dog", sniff("ghost", "gifted"));
    expect(errorOf(state, "dog", sniff("student1", "gifted"))).toBe("ALREADY_USED");
    state = act(goTo(state, "NIGHT", 2), "dog", sniff("student1", "gifted"));
    state = goTo(state, "NIGHT", 3);
    expect(state.dog.sniffs.map((s) => s.hasGhost)).toEqual([true, false]);
    expect(errorOf(state, "dog", sniff("student1", "gifted"))).toBe("ALREADY_USED");
  });

  test("ดมตัวเอง วิญญาณเด็ก หรือคนเดียวกันสองครั้งไม่ได้", () => {
    const state = toNight(8);
    for (const [a, b] of [["dog", "ghost"], ["child", "ghost"], ["ghost", "ghost"]]) {
      expect(errorOf(state, "dog", sniff(a, b))).toBe("INVALID_TARGET");
    }
  });

  test("ส่งสัญญาณได้เฉพาะช่วงอภิปราย", () => {
    const bark: ActionBody = { type: "DOG_SIGNAL", signal: "BARK" };
    const state = toNight(8);
    expect(errorOf(state, "dog", bark)).toBe("NOT_ALLOWED");
    const discuss = goTo(state, "DISCUSS");
    expect(errorOf(discuss, "student1", bark)).toBe("NOT_ALLOWED");
    expect(errorOf(discuss, "dog", { type: "DOG_SIGNAL", signal: "SIT" })).toBe("INVALID_TARGET");
    const sat = act(discuss, "dog", { type: "DOG_SIGNAL", signal: "SIT", target: "ghost" });
    expect(toPlayerView(sat, "student1").dogSignal).toMatchObject({
      playerId: "dog",
      signal: "SIT",
      target: "ghost",
    });
    expect(next(sat).dog.signal).toBeNull();
  });
});

describe("คำใบ้", () => {
  /** One question that needs exactly two words. */
  const twoWords = () => {
    const seed = findSeed((s) => toNight(5, s).rounds[0].wordCounts[0] === 2);
    return toNight(5, seed);
  };
  const hint = (words: string[], whisper?: string): ActionBody => ({
    type: "SUBMIT_HINTS",
    hints: [words],
    whisper,
  });

  test.each([
    [["มืด"], "WRONG_WORD_COUNT"],
    [["มืด", "เย็น", "ชื้น"], "WRONG_WORD_COUNT"],
    [["มืด มาก", "เย็น"], "INVALID_WORD"],
    [["", "เย็น"], "INVALID_WORD"],
    [["ก".repeat(13), "เย็น"], "INVALID_WORD"],
    [["ห้องสมุด", "เย็น"], "FORBIDDEN_NAME"],
    [["แถวโรงยิม", "เย็น"], "FORBIDDEN_NAME"],
    [["ห้อง", "สมุด"], "FORBIDDEN_NAME"],
    [["ดาด", "ฟ้า"], "FORBIDDEN_NAME"],
    [["โรงอาหาร", "เย็น"], "FORBIDDEN_NAME"],
    [["ห้องน\u0E49\u0E4D\u0E32", "เย็น"], "FORBIDDEN_NAME"],
    [["player-ghost", "เย็น"], "FORBIDDEN_NAME"],
    [["PLAYER-GHOST", "เย็น"], "FORBIDDEN_NAME"],
  ])("%j ต้องโดนปฏิเสธ", (words, code) => {
    const state = next(twoWords());
    expect(errorOf(state, "child", hint(words))).toBe(code);
    if (code !== "WRONG_WORD_COUNT") {
      expect(errorOf(twoWords(), "ghost", {
        type: "JAM",
        jam: { mode: "REPLACE", hints: [words] },
      })).toBe(code);
      const badWhisper = words[0] === "" ? "มี ช่องว่าง" : words.join("");
      expect(errorOf(state, "child", hint(["มืด", "เย็น"], badWhisper))).not.toBeNull();
    }
  });

  test("ทุกคนเห็นคำใบ้ที่ซ่อนเหมือนกัน ยกเว้นวิญญาณเด็กเห็นคำเต็ม", () => {
    const state = next(act(next(twoWords()), "child", hint(["ชั้นหนังสือ", "เงียบ"], "กระดาษ")));
    const views = ["ghost", "gifted", "athlete", "student1"].map((id) => toPlayerView(state, id));
    const words = views[0].history[0].answers![0].words!;
    for (const view of views) {
      expect(view.history[0].answers).toEqual([{ words }]);
      expect(view.history[0].whisper).toBe(view.me.id === "gifted" ? "กระดาษ" : undefined);
    }
    for (const word of words) expect(word).toContain("_");
    const child = toPlayerView(state, "child").history[0];
    expect(child.answers![0].fullWords).toEqual(["ชั้นหนังสือ", "เงียบ"]);
    expect(child.whisper).toBe("กระดาษ");
  });

  test("ตอบไม่ทันขึ้นไม่มีสัญญาณเฉพาะข้อนั้น", () => {
    let state = next(toNight(5, "partial", 2));
    const [count] = state.rounds[0].wordCounts;
    state = act(state, "child", {
      type: "SUBMIT_HINTS",
      hints: [Array.from({ length: count }, () => "มืด"), []],
    });
    const [first, second] = toPlayerView(next(state), "student1").history[0].answers!;
    expect(first.words).toHaveLength(count);
    expect(second.words).toBeNull();
  });

  test("เด็กมีของถูกลัก ข้ามคำกระซิบรอบนั้นโดยไม่บอกวิญญาณเด็ก ช่วยกลับมาแล้วได้รับต่อ", () => {
    let state = next(act(toNight(5), "ghost", kidnap("gifted")));
    const whisper = (text: string): ActionBody => ({
      type: "SUBMIT_HINTS",
      hints: state.rounds.at(-1)!.wordCounts.map(() => []),
      whisper: text,
    });
    state = next(act(state, "child", whisper("หนึ่ง")));
    expect(toPlayerView(state, "gifted").history[0]).toMatchObject({ answers: null });
    expect(toPlayerView(state, "gifted").history[0].whisper).toBeUndefined();
    expect(toPlayerView(state, "child").history[0].whisper).toBe("หนึ่ง");
    state = act(goTo(state, "NIGHT", 2), "athlete", { type: "RESCUE", target: "gifted" });
    state = next(state);
    state = next(act(state, "child", whisper("สอง")));
    const { history } = toPlayerView(state, "gifted");
    expect(history.map((r) => r.whisper)).toEqual([undefined, "สอง"]);
    expect(history[0].answers).not.toBeNull();
  });
});

describe("รบกวนสัญญาณ", () => {
  const replace = (hints: string[][]): ActionBody => ({ type: "JAM", jam: { mode: "REPLACE", hints } });
  const opposite: ActionBody = { type: "JAM", jam: { mode: "OPPOSITE" } };

  test("ใช้ได้ 4 ครั้งต่อเกม", () => {
    let state = toNight(5);
    for (let round = 1; round <= RULES.ghost.jams; round++) {
      state = act(goTo(state, "NIGHT", round), "ghost", opposite);
    }
    expect(errorOf(goTo(state, "NIGHT", 5), "ghost", opposite)).toBe("ALREADY_USED");
  });

  test("กลับความหมาย: เฉพาะผีและวิญญาณเด็กรู้", () => {
    const state = next(act(toNight(5), "ghost", opposite));
    expect(toPlayerView(state, "child").me.private).toMatchObject({ jam: "OPPOSITE" });
    const discuss = next(state);
    for (const { id } of state.players) {
      const jam = toPlayerView(discuss, id).history[0].jam;
      expect(jam).toBe(id === "ghost" || id === "child" ? "OPPOSITE" : undefined);
    }
  });

  test("แทนที่: วิญญาณเด็กแก้คำใบ้ไม่ได้แต่ยังกระซิบได้", () => {
    let state = toNight(5);
    const fake = state.rounds[0].wordCounts.map((n) => Array.from({ length: n }, () => "ร้อนมาก"));
    state = next(act(state, "ghost", replace(fake)));
    expect(errorOf(state, "child", { type: "SUBMIT_HINTS", hints: fake })).toBe("NOT_ALLOWED");
    state = act(state, "child", { type: "SUBMIT_HINTS", hints: [], whisper: "ระวัง" });
    state = next(state);
    const seen = (id: string) => toPlayerView(state, id).history[0];
    expect(seen("ghost").answers![0].fullWords).toEqual(fake[0]);
    expect(seen("child").answers![0].fullWords).toEqual(fake[0]);
    expect(seen("student1").answers![0].fullWords).toBeUndefined();
    expect(seen("gifted").whisper).toBe("ระวัง");
  });

  test("จองแบบแทนที่ไว้แล้วพิมพ์ไม่ทัน กลายเป็นกลับความหมาย", () => {
    const night = toNight(5);
    const reserved = act(night, "ghost", replace([]));
    expect(errorOf(reserved, "ghost", opposite)).toBe("ALREADY_USED");
    expect(next(reserved).rounds[0].jam).toEqual({ mode: "OPPOSITE", hints: null });
    const fake = night.rounds[0].wordCounts.map((n) => Array.from({ length: n }, () => "ร้อน"));
    const typed = act(reserved, "ghost", replace(fake));
    expect(typed.ghost.jamsUsed).toBe(1);
    expect(next(typed).rounds[0].jam).toEqual({ mode: "REPLACE", hints: fake });
    expect(errorOf(typed, "ghost", replace(fake))).toBe("ALREADY_USED");
  });
});

test("ครบ 6 รอบแล้วไปเลือกห้อง แม้ไม่มีใครทำอะไรเลย", () => {
  const state = toRoomVote(5);
  expect(state.rounds).toHaveLength(6);
});
