import { describe, expect, test } from "vitest";
import { ROOM_IDS } from "@/game/config";
import type { ActionBody, GameState, RoomId } from "@/game/types";
import { getLegalActions, toPlayerView } from "@/game/view";
import {
  DECOY,
  REAL,
  TRACES,
  act,
  errorOf,
  findSeed,
  goTo,
  next,
  toNight,
  toRoomVote,
  voteJar,
  voteRoom,
} from "./helpers";

const room = (id: RoomId): ActionBody => ({ type: "VOTE_ROOM", room: id });
const jar = (target: string): ActionBody => ({ type: "VOTE_JAR", target });
/** From a vote result screen to whatever comes next. */
const visit = (state: GameState, id: RoomId) => next(voteRoom(state, id));
const toJar = (count: 5 | 6 | 7 | 8, found: boolean, seed = "seed") => {
  let state = toRoomVote(count, seed);
  if (found) return visit(state, REAL);
  state = goTo(visit(state, TRACES[0]), "ROOM_VOTE");
  return goTo(visit(state, TRACES[1]), "JAR_VOTE");
};

describe("เลือกห้อง", () => {
  test("ห้องจริง: เจอเด็กแล้วไปโหวตลงไหทันที", () => {
    const state = toJar(5, true);
    expect(state).toMatchObject({ phase: "JAR_VOTE", childFound: true });
  });

  test("เสมอแล้วโหวตใหม่ 1 ครั้ง ยังเสมอให้วงล้อเลือกจากห้องที่เสมอ", () => {
    let state = toRoomVote(5);
    const split = (s: GameState) =>
      next(act(act(s, "ghost", room("GYM")), "student1", room("CLASSROOM")));
    state = split(state);
    expect(state.phase).toBe("ROOM_VOTE");
    expect(state.vote!.ballot).toBe(2);
    state = split(state);
    expect(state.phase).toBe("ROOM_RESULT");
    expect(state.closedVotes[1].usedWheel).toBe(true);
    expect(["GYM", "CLASSROOM"]).toContain(state.closedVotes[1].winner);
  });

  test("ไม่มีใครโหวตถือว่าเสมอทุกห้อง", () => {
    const state = next(next(toRoomVote(5)));
    expect(state.phase).toBe("ROOM_RESULT");
    expect(state.closedVotes[1].tied).toEqual(ROOM_IDS);
  });

  test("ห้องร่องรอย: ได้คำใบ้แล้วเลือกใหม่ได้ครั้งเดียว", () => {
    let state = visit(toRoomVote(5), TRACES[0]);
    expect(state.phase).toBe("TRACE_NIGHT");
    state = next(state);
    expect(errorOf(state, "child", { type: "SUBMIT_HINTS", hints: [["ห้องสมุด"]] })).toBe(
      "FORBIDDEN_NAME",
    );
    state = next(act(state, "child", { type: "SUBMIT_HINTS", hints: [["กระดาษ"]] }));
    expect(state.phase).toBe("ROOM_VOTE");
    expect(toPlayerView(state, "student1").visits[0].traceHint!.words![0]).toContain("_");
    expect(errorOf(state, "student1", room(TRACES[0]))).toBe("INVALID_TARGET");
    state = goTo(visit(state, TRACES[1]), "TRACE_HINT");
    expect(next(state).phase).toBe("JAR_VOTE");
  });

  test("ผีรบกวนคำใบ้ห้องร่องรอยได้ 1 ครั้ง ทั้งแบบแทนที่และกลับความหมาย", () => {
    const start = visit(toRoomVote(5), TRACES[0]);
    const replace: ActionBody = { type: "JAM", jam: { mode: "REPLACE", hints: [["ลูกบอล"]] } };
    let state = next(act(start, "ghost", replace));
    expect(errorOf(state, "child", { type: "SUBMIT_HINTS", hints: [["กระดาษ"]] })).toBe(
      "NOT_ALLOWED",
    );
    state = next(state);
    expect(toPlayerView(state, "ghost").visits[0].traceHint!.fullWords).toEqual(["ลูกบอล"]);
    expect(toPlayerView(state, "student1").visits[0].jam).toBeUndefined();
    state = visit(state, TRACES[1]);
    expect(errorOf(state, "ghost", { type: "JAM", jam: { mode: "OPPOSITE" } })).toBe(
      "ALREADY_USED",
    );
    const flipped = next(act(start, "ghost", { type: "JAM", jam: { mode: "OPPOSITE" } }));
    expect(toPlayerView(flipped, "child").me.private).toMatchObject({ jam: "OPPOSITE" });
  });

  test("ไปได้สูงสุด 3 ห้อง", () => {
    let state = goTo(visit(toRoomVote(8), TRACES[0]), "ROOM_VOTE");
    state = visit(state, DECOY);
    expect(state.phase).toBe("ROOM_VOTE");
    state = goTo(visit(state, TRACES[1]), "JAR_VOTE");
    expect(state.visits).toHaveLength(3);
  });
});

describe("ห้องหลอก", () => {
  test("ตัดคนเมื่อยังเหลือผู้โหวตอย่างน้อย 3 คน แล้วเลือกห้องใหม่", () => {
    const result = voteRoom(toRoomVote(5), DECOY);
    const out = result.visits[0].eliminated!;
    expect(["gifted", "athlete", "student1"]).toContain(out);
    const state = next(result);
    expect(state.phase).toBe("ROOM_VOTE");
    expect(errorOf(state, out, room(REAL))).toBe("NOT_ALLOWED");
    const jarState = visit(state, REAL);
    expect(errorOf(jarState, "ghost", jar(out))).toBe("INVALID_TARGET");
  });

  test("ไม่ตัดคนเมื่อจะเหลือไม่ถึง 3 คน แล้วไปโหวตลงไห", () => {
    let state = act(toNight(5), "ghost", { type: "KIDNAP", targets: ["student1"] });
    state = voteRoom(goTo(state, "ROOM_VOTE"), DECOY);
    expect(state.visits[0].eliminated).toBeNull();
    expect(next(state).phase).toBe("JAR_VOTE");
  });

  test("วงล้อไม่เลือกผี หมา วิญญาณเด็ก หรือคนที่ถูกลัก", () => {
    const out = new Set<string>();
    for (let i = 0; i < 80; i++) {
      let state = act(toNight(8, `w${i}`), "ghost", {
        type: "KIDNAP",
        targets: ["student1", "gifted"],
      });
      state = voteRoom(goTo(state, "ROOM_VOTE"), DECOY);
      out.add(state.visits[0].eliminated!);
    }
    expect([...out].sort()).toEqual(["athlete", "student2", "trouble"]);
  });

  test("คนที่ถูกตัดออกไม่เห็นคำใบ้ห้องร่องรอยหลังจากนั้น", () => {
    let state = visit(toRoomVote(8), DECOY);
    const out = state.visits[0].eliminated!;
    state = goTo(visit(state, TRACES[0]), "TRACE_HINT");
    state = next(act(state, "child", { type: "SUBMIT_HINTS", hints: [["กระดาษ"]] }));
    expect(toPlayerView(state, out).visits[1].traceHint).toBeUndefined();
    expect(toPlayerView(state, "ghost").visits[1].traceHint).toBeDefined();
  });
});

describe("โหวตลงไห", () => {
  test("วิญญาณเด็กโหวตไม่ได้และถูกโหวตไม่ได้ ผีและหมาโหวตได้ โหวตตัวเองได้", () => {
    const state = toJar(8, true);
    expect(errorOf(state, "child", jar("ghost"))).toBe("NOT_ALLOWED");
    expect(errorOf(state, "ghost", jar("child"))).toBe("INVALID_TARGET");
    expect(errorOf(state, "ghost", jar("dog"))).toBeNull();
    expect(errorOf(state, "dog", jar("dog"))).toBeNull();
  });

  test("เปลี่ยนใจได้ และเห็นว่าใครโหวตใครหลังปิดโหวตเท่านั้น", () => {
    let state = act(toJar(5, true), "student1", jar("gifted"));
    state = act(state, "student1", jar("ghost"));
    const open = toPlayerView(state, "ghost");
    expect(open.voteResults.filter((v) => v.kind === "JAR")).toHaveLength(0);
    expect(JSON.stringify(open)).not.toContain('"student1":"ghost"');
    const closed = toPlayerView(next(state), "ghost").voteResults.at(-1)!;
    expect(closed.votes).toEqual({ student1: "ghost" });
    expect(closed.counts.ghost).toBe(1);
  });

  test("เสมอแล้วโหวตใหม่ได้เฉพาะคนที่เสมอ แล้วใช้วงล้อ", () => {
    let state = toJar(5, true);
    state = next(act(act(state, "ghost", jar("gifted")), "gifted", jar("ghost")));
    expect(state).toMatchObject({ phase: "JAR_VOTE", vote: { ballot: 2 } });
    expect(errorOf(state, "student1", jar("athlete"))).toBe("INVALID_TARGET");
    state = next(state);
    expect(state.phase).toBe("JAR_RESULT");
    expect(["ghost", "gifted"]).toContain(state.sealed[0].playerId);
  });
});

describe("ผลแพ้ชนะ", () => {
  const winner = (state: GameState) => state.result?.winner;

  test("เด็กมีปัญหาถูกผนึก: ชนะเดี่ยว ไม่ว่าเจอเด็กหรือไม่", () => {
    for (const found of [true, false]) {
      const state = next(voteJar(toJar(7, found), "trouble"));
      expect(state.result).toEqual({ winner: "TROUBLEMAKER", winnerIds: ["trouble"] });
    }
  });

  test("เด็กมีปัญหาชนะเมื่อวงล้อเลือกด้วย", () => {
    const spin = (seed: string) => next(next(toJar(7, true, seed)));
    const state = spin(findSeed((seed) => spin(seed).sealed[0].playerId === "trouble"));
    expect(state.closedVotes.at(-1)!.usedWheel).toBe(true);
    expect(winner(next(state))).toBe("TROUBLEMAKER");
  });

  test("เจอเด็กและจับผีได้: ฝั่งนักเรียนชนะทุกคน แม้ถูกลัก", () => {
    let state = act(toNight(8), "ghost", { type: "KIDNAP", targets: ["student1"] });
    state = next(voteJar(visit(goTo(state, "ROOM_VOTE"), REAL), "ghost"));
    expect(winner(state)).toBe("STUDENTS");
    expect(state.result!.winnerIds.sort()).toEqual(
      ["athlete", "child", "dog", "gifted", "student1", "student2"],
    );
  });

  test("พลาดทั้งคู่: วิญญาณร้ายชนะทันที", () => {
    const state = next(voteJar(toJar(5, false), "gifted"));
    expect(state.result).toEqual({ winner: "GHOST", winnerIds: ["ghost"] });
  });

  describe("เจอเด็กแต่จับผีไม่ได้", () => {
    const lastChance = (count: 5 | 7) => next(voteJar(toJar(count, true), "gifted"));

    test("โหวตใหม่ 1 ครั้ง คนที่ถูกผนึกผิดยังโหวตได้แต่ถูกโหวตไม่ได้", () => {
      const state = lastChance(5);
      expect(state).toMatchObject({ phase: "JAR_VOTE", isLastChance: true });
      expect(errorOf(state, "gifted", jar("ghost"))).toBeNull();
      expect(errorOf(state, "student1", jar("gifted"))).toBe("INVALID_TARGET");
    });

    test("แก้ตัวสำเร็จ ไม่สำเร็จ และเด็กมีปัญหาชนะได้", () => {
      expect(winner(next(voteJar(lastChance(5), "ghost")))).toBe("STUDENTS");
      expect(winner(next(voteJar(lastChance(5), "athlete")))).toBe("GHOST");
      expect(winner(next(voteJar(lastChance(7), "trouble")))).toBe("TROUBLEMAKER");
    });
  });

  describe("จับผีได้แต่ไม่เจอเด็ก", () => {
    const lastChance = () => next(voteJar(toJar(5, false), "ghost"));

    test("เลือกห้องที่ยังไม่ถูกตัด โดยผีโหวตไม่ได้", () => {
      const state = lastChance();
      expect(state).toMatchObject({ phase: "ROOM_VOTE", isLastChance: true });
      expect(errorOf(state, "ghost", room(REAL))).toBe("NOT_ALLOWED");
      expect(errorOf(state, "student1", room(TRACES[0]))).toBe("INVALID_TARGET");
      expect(getLegalActions(toPlayerView(state, "student1"))).toEqual([
        { type: "VOTE_ROOM", rooms: [TRACES[2], REAL, DECOY].sort() },
      ].map((a) => ({ ...a, rooms: expect.arrayContaining(a.rooms) })));
    });

    test("ห้องจริงเท่านั้นที่ชนะ ห้องอื่นแพ้ทันทีโดยไม่ตัดคนและไม่มีคำใบ้", () => {
      expect(winner(visit(lastChance(), REAL))).toBe("STUDENTS");
      const decoy = visit(lastChance(), DECOY);
      expect(winner(decoy)).toBe("GHOST");
      expect(decoy.visits.at(-1)!.eliminated).toBeNull();
      expect(winner(visit(lastChance(), TRACES[2]))).toBe("GHOST");
    });
  });
});
