import { describe, expect, test } from "vitest";
import type { PlayerCount } from "@/game/config";
import { getLegalActions, toPlayerView } from "@/game/view";
import { DECOY, REAL, act, goTo, newGame, playRandomGame, toNight } from "./helpers";

describe("ใครเห็นอะไรก่อนเกมจบ", () => {
  test("ทุกคนรู้ว่าใครเป็นวิญญาณเด็ก และเห็นแค่บทของตัวเอง", () => {
    const state = newGame(8);
    for (const { id, role } of state.players) {
      const view = toPlayerView(state, id);
      expect(view.players.filter((p) => p.isLostChild).map((p) => p.id)).toEqual(["child"]);
      expect(view.me.private.role).toBe(role);
      expect(view.players.every((p) => !("role" in p))).toBe(true);
      expect(view.summary).toBeNull();
    }
  });

  test("เฉพาะผีและวิญญาณเด็กรู้ตัวผีและห้อง โดยวิญญาณเด็กรู้ห้องหลังผีเลือกเสร็จ", () => {
    const setup = act(goTo(newGame(5), "GHOST_SETUP"), "ghost", {
      type: "CHOOSE_HIDEOUT",
      real: REAL,
      decoy: DECOY,
    });
    expect(toPlayerView(setup, "child").me.private).toMatchObject({
      secrets: { ghostId: "ghost", real: null, decoy: null },
    });
    const state = toNight(5);
    for (const { id } of state.players) {
      const mine = toPlayerView(state, id).me.private;
      if (id === "ghost" || id === "child") {
        expect(mine).toMatchObject({ secrets: { ghostId: "ghost", real: REAL, decoy: DECOY } });
      } else {
        expect(mine).not.toHaveProperty("secrets");
      }
    }
  });

  test("ผลดมเห็นเฉพาะหมา ผลสุ่มหนีเห็นเฉพาะนักกีฬา", () => {
    let state = act(toNight(8), "dog", { type: "SNIFF", targets: ["ghost", "gifted"] });
    state = goTo(act(state, "ghost", { type: "KIDNAP", targets: ["athlete"] }), "DISCUSS");
    for (const { id } of state.players) {
      const json = JSON.stringify(toPlayerView(state, id));
      expect(json.includes('"hasGhost":true')).toBe(id === "dog");
      expect(json.includes('"roll":')).toBe(id === "athlete");
    }
  });

  test("จบเกมแล้วเปิดบท ห้อง และรอบที่ป่วน แต่ไม่บอกคนถาม", () => {
    let state = act(toNight(5), "ghost", { type: "JAM", jam: { mode: "OPPOSITE" } });
    state = goTo(state, "GAME_OVER");
    const view = toPlayerView(state, "student1");
    expect(view.summary).toMatchObject({
      roles: { ghost: "GHOST", child: "LOST_CHILD" },
      real: REAL,
      decoy: DECOY,
      jammedRounds: [{ round: 1, mode: "OPPOSITE" }],
    });
    expect(JSON.stringify(view)).not.toContain("pinned\":true");
    expect(getLegalActions(view)).toEqual([]);
  });

  test("คนนอกเกมขอ view ไม่ได้", () => {
    expect(() => toPlayerView(newGame(5), "stranger")).toThrow();
  });
});

describe("เล่นสุ่มจนจบ", () => {
  test.each([5, 6, 7, 8] as PlayerCount[])("%i คน: ทุกแอ็กชันใน getLegalActions ใช้ได้จริง", (count) => {
    for (let i = 0; i < 100; i++) {
      expect(playRandomGame(count, `play-${i}`).result).not.toBeNull();
    }
  });

  test("seed และแอ็กชันเดิมให้ผลเหมือนเดิม และ state แปลงเป็น JSON ได้ครบ", () => {
    for (const count of [5, 8] as PlayerCount[]) {
      const first = playRandomGame(count, "replay");
      expect(playRandomGame(count, "replay")).toEqual(first);
      expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    }
  });
});
