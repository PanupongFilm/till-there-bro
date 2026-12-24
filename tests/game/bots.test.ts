import { describe, expect, test } from "vitest";
import { BOT_QUESTIONS, BOT_WORDS, botDelayMs, chooseBotAction } from "@/game/bots";
import { RULES } from "@/game/config";
import { createGame } from "@/game/engine";
import { forbiddenNameCheck } from "@/game/rules";
import { foldText, graphemes } from "@/game/text";
import { toPlayerView } from "@/game/view";
import { NOW, goTo, playRandomGame, toNight } from "./helpers";

describe("คลังคำของบอท", () => {
  test("คำถามไม่ซ้ำ ไม่ยาวเกิน และพอสำหรับทั้งเกม", () => {
    expect(new Set(BOT_QUESTIONS.map(foldText)).size).toBe(BOT_QUESTIONS.length);
    expect(BOT_QUESTIONS.length).toBeGreaterThan(RULES.rounds * RULES.questions.maxPerRound);
    for (const text of BOT_QUESTIONS) {
      expect(graphemes(text).length).toBeLessThanOrEqual(RULES.questions.maxLength);
    }
  });

  test("คำใบ้ทุกคำถูกกฎ", () => {
    expect(new Set(BOT_WORDS).size).toBe(BOT_WORDS.length);
    for (const word of BOT_WORDS) {
      expect(word).not.toMatch(/\s/);
      expect(graphemes(word).length).toBeLessThanOrEqual(RULES.hints.maxGraphemesPerWord);
      expect(forbiddenNameCheck([])([word])).toBe(false);
    }
  });
});

describe("บอท", () => {
  test("view และ seed เดิมได้แอ็กชันและเวลารอเดิม โดยรอ 1–3 วินาที", () => {
    const view = toPlayerView(toNight(8), "ghost");
    expect(chooseBotAction(view, "a")).toEqual(chooseBotAction(view, "a"));
    const delays = Array.from({ length: 200 }, (_, i) => botDelayMs(view, `s${i}`));
    expect(botDelayMs(view, "s0")).toBe(delays[0]);
    expect(Math.min(...delays)).toBeGreaterThanOrEqual(1000);
    expect(Math.max(...delays)).toBeLessThanOrEqual(3000);
    expect(new Set(delays).size).toBeGreaterThan(100);
  });

  test("ชื่อเล่นชนกับคำทั้งคลังแล้วบอทข้าม ไม่ส่งแอ็กชันที่ผิดกฎ", () => {
    // Eight nicknames cannot cover every word, so give the view more players.
    const view = toPlayerView(goTo(toNight(5), "ANSWER"), "child");
    view.players = BOT_WORDS.map((name, i) => ({
      id: `n${i}`,
      name,
      status: "ACTIVE",
      isLostChild: false,
    }));
    expect(chooseBotAction(view, "a")).toBeNull();
  });

  test("ใช้ความสามารถครบทุกแบบเมื่อเล่นหลายเกม", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      playRandomGame(8, `cover-${i}`, (state) => {
        if (state.phase === "GAME_OVER") return;
        for (const { id } of state.players) {
          const body = chooseBotAction(toPlayerView(state, id), state.seed);
          if (body) seen.add(body.type === "JAM" ? `JAM_${body.jam.mode}` : body.type);
        }
      });
    }
    expect([...seen].sort()).toEqual([
      "CHOOSE_HIDEOUT", "DOG_SIGNAL", "JAM_OPPOSITE", "JAM_REPLACE", "KIDNAP",
      "REJECT_QUESTION", "RESCUE", "SNIFF", "SUBMIT_HINTS", "SUBMIT_QUESTION",
      "VOTE_JAR", "VOTE_ROOM",
    ]);
  });

  test("เกมที่ไม่ได้กำหนดบทเองก็เล่นได้", () => {
    const players = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id }));
    const state = goTo(createGame(players, "auto", NOW), "GHOST_SETUP");
    const ghost = state.players.find((p) => p.role === "GHOST")!;
    expect(chooseBotAction(toPlayerView(state, ghost.id), "auto")?.type).toBe("CHOOSE_HIDEOUT");
  });
});
