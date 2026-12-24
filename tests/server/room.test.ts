import { beforeEach, describe, expect, test, vi } from "vitest";
import { TIMER_PRESETS } from "@/game/config";
import type { GameState, JamState, RoomId } from "@/game/types";
import { devToolsEnabled } from "@/server/env";
import { timersSchema } from "@/server/http";
import type { RoomView } from "@/server/room";
import { type DevCommand, RoomService, type Ticket } from "@/server/service";
import { MemoryRoomStore } from "@/server/store";

let now = 0;
let store: MemoryRoomStore;
let service: RoomService;

beforeEach(() => {
  now = 1_000_000;
  store = new MemoryRoomStore();
  service = new RoomService(store, () => now);
});

const view = async (p: Ticket): Promise<RoomView> => (await service.view(p.code, p.token)).view!;
const code = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: { code?: string }) => error.code,
  );

async function lobby(size: number) {
  const host = await service.create("เจ้าของ");
  const people = [host];
  for (let i = 1; i < size; i++) people.push(await service.join(host.code, `เพื่อน ${i}`));
  return people;
}

async function startedGame(size = 5) {
  const people = await lobby(size);
  await service.start(people[0].code, people[0].token);
  const { room } = (await store.read(people[0].code))!;
  const byRole = (role: string) => {
    const { id } = room.game!.players.find((p) => p.role === role)!;
    return people.find((p) => p.playerId === id)!;
  };
  return { people, child: byRole("LOST_CHILD"), ghost: byRole("GHOST") };
}

/** Moves time forward while the given players keep polling. */
async function pollFor(ms: number, people: Ticket[]) {
  for (const end = now + ms; now < end; ) {
    now = Math.min(end, now + 1500);
    for (const p of people) await view(p);
  }
}

describe("ห้องรอ", () => {
  test("รหัส 5 ตัว ไม่มีตัวที่สับสนง่าย", async () => {
    for (let i = 0; i < 50; i++) {
      expect((await service.create("ก")).code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
    }
  });

  test("ชื่อเล่นยาว 1–20 ตัวอักษร และห้ามซ้ำในห้อง", async () => {
    const [host] = await lobby(1);
    expect(await code(service.join(host.code, "   "))).toBe("INVALID_NAME");
    expect(await code(service.join(host.code, "ก".repeat(21)))).toBe("INVALID_NAME");
    expect(await code(service.join(host.code, " เจ้าของ "))).toBe("NAME_TAKEN");
    expect(await code(service.join("ZZZZZ", "ใครสักคน"))).toBe("ROOM_NOT_FOUND");
  });

  test("รับไม่เกิน 8 คน และเริ่มได้เมื่อครบ 5 คนโดยเจ้าของห้อง", async () => {
    const people = await lobby(4);
    const [host] = people;
    expect(await code(service.start(host.code, host.token))).toBe("NOT_ENOUGH_PLAYERS");
    people.push(await service.join(host.code, "คนที่ห้า"));
    expect(await code(service.start(host.code, people[1].token))).toBe("HOST_ONLY");
    for (let i = 0; i < 3; i++) await service.join(host.code, `เสริม ${i}`);
    expect(await code(service.join(host.code, "คนที่เก้า"))).toBe("ROOM_FULL");
    expect((await service.start(host.code, host.token)).view!.status).toBe("PLAYING");
    expect(await code(service.start(host.code, host.token))).toBe("GAME_STARTED");
    expect(await code(service.join(host.code, "มาสาย"))).toBe("GAME_STARTED");
  });

  test("ออกเองได้ เจ้าของห้องเอาคนอื่นออกได้ และโอนสิทธิ์ให้คนถัดไป", async () => {
    const [host, second, third] = await lobby(3);
    expect(await code(service.leave(host.code, second.token, third.playerId))).toBe("HOST_ONLY");
    await service.leave(host.code, host.token, third.playerId);
    expect(await code(view(third))).toBe("UNKNOWN_PLAYER");
    await service.leave(host.code, host.token);
    const left = await view(second);
    expect(left.hostId).toBe(second.playerId);
    expect(left.members).toHaveLength(1);
  });

  test("เจ้าของห้องหายไปเกิน 30 วินาที โอนให้คนที่ยังอยู่", async () => {
    const [host, second, third] = await lobby(3);
    await pollFor(29_000, [second, third]);
    expect((await view(third)).hostId).toBe(host.playerId);
    await pollFor(3_000, [second, third]);
    expect((await view(third)).hostId).toBe(second.playerId);
  });
});

describe("token และ hash", () => {
  test("token ผิดใช้ไม่ได้ และห้องไม่เก็บ token ตรง ๆ", async () => {
    const [host] = await lobby(1);
    expect(await code(service.view(host.code, "wrong"))).toBe("UNKNOWN_PLAYER");
    expect(JSON.stringify(await store.read(host.code))).not.toContain(host.token);
  });

  test("ไม่ส่ง view ซ้ำถ้าไม่มีอะไรเปลี่ยน", async () => {
    const [host] = await lobby(1);
    const first = await service.view(host.code, host.token);
    const second = await service.view(host.code, host.token, first.hash);
    expect(second).toMatchObject({ hash: first.hash, view: null });
    await service.join(host.code, "คนใหม่");
    expect((await service.view(host.code, host.token, first.hash)).view).not.toBeNull();
  });

  test("ผีทำแอ็กชันตอนกลางคืนแล้ว hash ของคนอื่นไม่เปลี่ยน", async () => {
    const { people, ghost } = await startedGame();
    while ((await view(ghost)).game!.phase !== "NIGHT") await pollFor(1500, people);
    const others = people.filter((p) => p !== ghost);
    const hashes = () =>
      Promise.all(others.map(async (p) => (await service.view(p.code, p.token)).hash));
    const before = await hashes();
    const { phaseId } = (await view(ghost)).game!;
    await service.act(ghost.code, ghost.token, phaseId, { type: "JAM", jam: { mode: "OPPOSITE" } });
    expect(await hashes()).toEqual(before);
  });
});

describe("เวลา", () => {
  test("ทุกคนหายไปนาน กลับมาแล้วเลื่อนแค่ 1 ช่วงและนับเวลาใหม่", async () => {
    const { child } = await startedGame();
    now += 60 * 60 * 1000;
    const back = await view(child);
    expect(back.game).toMatchObject({ phase: "GHOST_SETUP", phaseEndsAt: now + 45_000 });
    expect((await view(child)).game!.phase).toBe("GHOST_SETUP");
  });

  test("แอ็กชันที่มาหลังหมดเวลาโดนปฏิเสธ", async () => {
    const { people, ghost } = await startedGame();
    await pollFor(20_000, people);
    const { phaseId } = (await view(ghost)).game!;
    now += 45_000;
    for (const p of people) await store.touch(p.code, p.playerId, now);
    const late = service.act(ghost.code, ghost.token, phaseId, {
      type: "CHOOSE_HIDEOUT",
      real: "GYM",
      decoy: "LIBRARY",
    });
    expect(await code(late)).toBe("STALE_PHASE");
  });
});

describe("หลุดกลางเกม", () => {
  test("วิญญาณเด็กหลุด เกมหยุดรอ กลับมาแล้วได้เวลาที่เหลือคืน", async () => {
    const { people, child, ghost } = await startedGame();
    const others = people.filter((p) => p !== child);
    await pollFor(6_000, people);
    const endsAt = (await view(ghost)).game!.phaseEndsAt!;
    const leftAt = now;
    await pollFor(120_000, others);
    const paused = await view(ghost);
    expect(paused).toMatchObject({ status: "PAUSED", game: { phase: "ROLE_REVEAL" } });
    expect(paused.members.find((m) => m.id === child.playerId)!.isConnected).toBe(false);
    // Presence is saved every 5 seconds, so up to that much extra time is given back.
    expect(paused.pausedRemainingMs).toBeGreaterThanOrEqual(endsAt - leftAt);
    expect(paused.pausedRemainingMs).toBeLessThanOrEqual(endsAt - leftAt + 5_000);
    const action = { type: "CHOOSE_HIDEOUT", real: "GYM", decoy: "LIBRARY" } as const;
    expect(
      await code(service.act(ghost.code, ghost.token, paused.game!.phaseId, action)),
    ).toBe("PAUSED");

    const back = await view(child);
    expect(back.status).toBe("PLAYING");
    expect(back.game!.phaseEndsAt).toBe(now + paused.pausedRemainingMs!);
  });

  test("ผีหรือคนอื่นหลุด เกมเดินต่อ", async () => {
    const { people, child, ghost } = await startedGame();
    await pollFor(40_000, [child]);
    const state = await view(child);
    expect(state.status).toBe("PLAYING");
    expect(state.game!.phase).not.toBe("ROLE_REVEAL");
    expect(state.members.filter((m) => !m.isConnected)).toHaveLength(people.length - 1);
    expect((await view(ghost)).status).toBe("PLAYING");
  });

  test("ตอนเกมหยุดรอ เจ้าของห้องคนใหม่ยกเลิกแล้วกลับห้องรอได้", async () => {
    const { people, child } = await startedGame();
    const [host] = people;
    const others = people.filter((p) => p !== child);
    await pollFor(15_000, others);
    const current = (await view(others[0])).hostId;
    const boss = others.find((p) => p.playerId === current);
    // When the host is the lost child, the role passes on after 30 seconds.
    if (!boss) await pollFor(20_000, others);
    const hostId = (await view(others[0])).hostId;
    const cancelled = await service.cancel(
      host.code,
      others.find((p) => p.playerId === hostId)!.token,
    );
    expect(cancelled.view).toMatchObject({ status: "LOBBY", game: null });
  });
});

describe("ตั้งเวลา", () => {
  const custom = { ...TIMER_PRESETS.NORMAL, question: 90, discuss: 30 };
  const secondsLeft = async (p: Ticket) => ((await view(p)).game!.phaseEndsAt! - now) / 1000;

  test("เจ้าของห้องตั้งได้เฉพาะในห้องรอ และทุกคนเห็นค่าเดียวกัน", async () => {
    const people = await lobby(5);
    const [host, guest] = people;
    expect((await view(guest)).timers).toEqual(TIMER_PRESETS.NORMAL);
    expect(await code(service.setTimers(guest.code, guest.token, custom))).toBe("HOST_ONLY");
    await service.setTimers(host.code, host.token, custom);
    expect((await view(guest)).timers).toEqual(custom);
    await service.start(host.code, host.token);
    expect(await code(service.setTimers(host.code, host.token, custom))).toBe("GAME_STARTED");
  });

  test("เกมใช้เวลาที่ตั้งไว้ และเกมถัดไปในห้องเดิมใช้ต่อ", async () => {
    const [host] = await lobby(5);
    await service.setTimers(host.code, host.token, custom);
    const seen: Record<string, number> = {};
    for (let game = 0; game < 2; game++) {
      await service.start(host.code, host.token);
      for (let i = 0; i < 7; i++) {
        seen[(await view(host)).game!.phase] = await secondsLeft(host);
        await service.dev(host.code, host.token, { type: "SKIP_PHASE" });
      }
      expect(seen).toEqual({
        ROLE_REVEAL: 20,
        GHOST_SETUP: 45,
        QUESTION: 90,
        REVIEW: 20,
        NIGHT: 45,
        ANSWER: 90,
        DISCUSS: 30,
      });
      await service.cancel(host.code, host.token);
    }
  });

  test("รับเฉพาะเวลาในช่วงที่กำหนด", () => {
    for (const preset of Object.values(TIMER_PRESETS)) {
      expect(timersSchema.safeParse(preset).success).toBe(true);
    }
    for (const discuss of [0, 29, 601, 45.5, "60", null]) {
      expect(timersSchema.safeParse({ ...custom, discuss }).success).toBe(false);
    }
    expect(timersSchema.safeParse({ discuss: 60 }).success).toBe(false);
  });
});

describe("จบเกมกลางคัน", () => {
  test("เจ้าของห้องจบได้ระหว่างเล่น ทุกคนกลับห้องรอเดิม แล้วเริ่มใหม่ได้", async () => {
    const { people } = await startedGame();
    const [host, friend] = people;
    await pollFor(30_000, people);
    expect(await code(service.cancel(host.code, friend.token))).toBe("HOST_ONLY");
    await service.cancel(host.code, host.token);
    const waiting = await view(friend);
    expect(waiting).toMatchObject({ status: "LOBBY", game: null });
    expect(waiting.members).toHaveLength(5);
    const again = await service.start(host.code, host.token);
    expect(again.view).toMatchObject({ gameNo: 2, game: { phase: "ROLE_REVEAL" } });
  });
});

describe("คุยจบแล้วไปต่อ", () => {
  /** Three people and two bots, at the start of the first discussion. */
  async function discussion() {
    const people = await lobby(3);
    const [host] = people;
    for (let i = 0; i < 2; i++) await service.addBot(host.code, host.token);
    await service.start(host.code, host.token);
    // No ghost moves by people, and bots may only jam, so nobody goes missing.
    const stored = (await store.read(host.code))!;
    stored.room.game!.ghost.kidnapsUsed = 1;
    await store.write(stored.room, stored.version);
    for (let i = 0; i < 6; i++) {
      await service.dev(host.code, host.token, { type: "SKIP_PHASE" });
    }
    const { game } = await view(host);
    expect(game!.phase).toBe("DISCUSS");
    const ready = (p: Ticket, isReady = true) =>
      service.setReady(p.code, p.token, game!.phaseId, isReady);
    return { people, ready };
  }

  test("ไปต่อทันทีเมื่อคนจริงกดครบ ไม่รอบอท และเปลี่ยนใจได้", async () => {
    const { people, ready } = await discussion();
    const [a, b, c] = people;
    expect((await view(a)).ready).toEqual({ isMe: false, count: 0, total: 3 });
    await ready(a);
    await ready(a);
    expect((await ready(b)).view!.ready).toEqual({ isMe: true, count: 2, total: 3 });
    await ready(a, false);
    expect((await ready(c)).view!.game!.phase).toBe("DISCUSS");
    const next = (await ready(a)).view!;
    expect(next).toMatchObject({ ready: null, game: { phase: "QUESTION", round: 2 } });
    expect(await code(ready(b))).toBe("STALE_PHASE");
    expect(await code(service.setReady(a.code, a.token, next.game!.phaseId, true))).toBe(
      "NOT_ALLOWED",
    );
  });

  test("ไม่รอคนที่หลุดหรือถูกลัก", async () => {
    const { people, ready } = await discussion();
    const child = (await view(people[0])).game!.players.find((p) => p.isLostChild)!.id;
    const here = people.find((p) => p.playerId === child)!;
    const [taken, gone] = people.filter((p) => p !== here);
    const stored = (await store.read(here.code))!;
    stored.room.game!.players.find((p) => p.id === taken.playerId)!.kidnappedRound = 1;
    await store.write(stored.room, stored.version);
    expect(await code(ready(taken))).toBe("NOT_ALLOWED");
    expect((await ready(here)).view!.ready).toEqual({ isMe: true, count: 1, total: 2 });
    await pollFor(9_000, [here, taken]);
    expect((await view(here)).game!.phase).toBe("DISCUSS");
    await pollFor(6_000, [here, taken]);
    expect((await view(here)).game!.phase).toBe("QUESTION");
    expect((await view(gone)).status).toBe("PLAYING");
  });
});

describe("ส่งคำใบ้แล้วไปต่อ", () => {
  /** A game at the start of `phase`, after `change` was made to its state. */
  async function gameAt(phase: "ANSWER" | "TRACE_HINT", change: (game: GameState) => void) {
    const { people, child } = await startedGame();
    const { room, version } = (await store.read(child.code))!;
    const game = room.game!;
    Object.assign(game, { phase, phaseSeq: 20, phaseEndsAt: now + 90_000 });
    game.hideout = { real: "GYM", decoy: "LIBRARY" };
    change(game);
    room.phaseStartedAt = now;
    await store.write(room, version);
    const { phaseId } = (await view(child)).game!;
    const send = (hints: string[][], whisper?: string) =>
      service.act(child.code, child.token, phaseId, { type: "SUBMIT_HINTS", hints, whisper });
    return { people, child, send };
  }

  const JAMMED: JamState = { mode: "REPLACE", hints: [["มืด", "เย็น"]] };
  const round = (jam: JamState | null) => (game: GameState) => {
    const questions = [{ id: "r1q1", text: "ได้กลิ่นอะไร" }];
    const blank = { submissions: [], reserves: [], ghostMove: null, rescue: null, sniff: null };
    const empty = { kidnapped: [], rescued: [], childHints: [], whisper: null, answers: null };
    game.rounds = [
      { round: 1, questions, wordCounts: [2], jam, whisperDelivered: false, ...blank, ...empty },
    ];
  };
  const trace = (jam: JamState | null) => (game: GameState) => {
    round(null)(game);
    const visit = { jam, childHint: [], answer: null };
    game.visits = [{ room: "CLASSROOM", kind: "TRACE", eliminated: null, trace: visit }];
  };

  test("วิญญาณเด็กส่งแล้วอภิปรายทันที", async () => {
    const { people, send } = await gameAt("ANSWER", round(null));
    await pollFor(6_000, people);
    expect((await view(people[0])).game!.phase).toBe("ANSWER");
    expect((await send([["ฝุ่น", "เก่า"]], "ลูกบอล")).view!.game!.phase).toBe("DISCUSS");
  });

  test("รอบที่ผีเขียนแทน ส่งแล้วยังรอราวเท่าเวลาพิมพ์ และคนอื่นไม่เห็นความต่าง", async () => {
    const { people, child, send } = await gameAt("ANSWER", round(JAMMED));
    const others = people.filter((p) => p !== child);
    const hashes = () =>
      Promise.all(others.map(async (p) => (await service.view(p.code, p.token)).hash));
    const before = await hashes();
    expect((await send([], "ลูกบอล")).view!.game!.phase).toBe("ANSWER");
    expect(await hashes()).toEqual(before);
    await pollFor(23_000, people);
    expect((await view(child)).game!.phase).toBe("ANSWER");
    await pollFor(15_000, people);
    expect((await view(child)).game!.phase).toBe("DISCUSS");
  });

  test("ห้องร่องรอยใช้กฎเดียวกัน", async () => {
    const plain = await gameAt("TRACE_HINT", trace(null));
    expect((await plain.send([["ฝุ่น"]])).view!.game!.phase).toBe("ROOM_VOTE");
    const jammed = await gameAt("TRACE_HINT", trace({ mode: "REPLACE", hints: [["มืด"]] }));
    await pollFor(18_000, jammed.people);
    expect((await view(jammed.child)).game!.phase).toBe("TRACE_HINT");
    await pollFor(14_000, jammed.people);
    expect((await view(jammed.child)).game!.phase).toBe("ROOM_VOTE");
  });
});

describe("โหวตครบแล้วไปต่อ", () => {
  async function roomVote() {
    const { people, child } = await startedGame();
    const [host] = people;
    await service.dev(host.code, host.token, { type: "SKIP_TO_ROOMS" });
    const others = people.filter((p) => p !== child);
    const vote = async (p: Ticket, room: RoomId) => {
      const { phaseId } = (await view(p)).game!;
      return (await service.act(p.code, p.token, phaseId, { type: "VOTE_ROOM", room })).view!;
    };
    return { child, others, vote };
  }

  test("ปิดโหวตเมื่อคนสุดท้ายโหวต ก่อนหน้านั้นเปลี่ยนใจได้และเห็นแค่จำนวน", async () => {
    const { child, others, vote } = await roomVote();
    const [a, b, c, d] = others;
    await vote(a, "GYM");
    await vote(a, "LIBRARY");
    await vote(b, "LIBRARY");
    await vote(c, "LIBRARY");
    const waiting = await view(child);
    expect(waiting).toMatchObject({ ready: { isMe: false, count: 3, total: 4 } });
    expect(waiting.game!.phase).toBe("ROOM_VOTE");
    expect(waiting.game!.voteResults).toHaveLength(0);
    const { game, ready } = await vote(d, "GYM");
    expect(ready).toBeNull();
    expect(game!.phase).toBe("ROOM_RESULT");
    expect(game!.voteResults[0]).toMatchObject({ winner: "LIBRARY", counts: { LIBRARY: 3, GYM: 1 } });
  });

  test("คะแนนเสมอเปิดโหวตใหม่ และไม่รอคนที่หลุด", async () => {
    const { child, others, vote } = await roomVote();
    const [a, b, c, d] = others;
    await vote(a, "GYM");
    await vote(b, "GYM");
    await vote(c, "LIBRARY");
    const again = await vote(d, "LIBRARY");
    expect(again).toMatchObject({ ready: { isMe: false, count: 0, total: 4 } });
    expect(again.game).toMatchObject({ phase: "ROOM_VOTE", ballot: { ballot: 2 } });
    await vote(a, "GYM");
    await vote(b, "GYM");
    await vote(c, "GYM");
    await pollFor(9_000, [child, a, b, c]);
    expect((await view(a)).game!.phase).toBe("ROOM_VOTE");
    await pollFor(4_000, [child, a, b, c]);
    expect((await view(a)).game!.phase).toBe("ROOM_RESULT");
  });
});

describe("บอท", () => {
  test("คนเดียวกับบอท 4 ตัวเล่นจนจบ แล้วเล่นใหม่ได้", async () => {
    const [host] = await lobby(1);
    const filled = await service.dev(host.code, host.token, { type: "ADD_BOTS", total: 5 });
    expect(filled.view!.members.filter((m) => m.isBot)).toHaveLength(4);
    await service.start(host.code, host.token);
    let current = await view(host);
    for (let i = 0; current.status !== "OVER"; i++) {
      if (i > 5000) throw new Error("Game did not finish");
      await pollFor(1500, [host]);
      current = await view(host);
    }
    const { room } = (await store.read(host.code))!;
    // Bots really played: somebody asked and somebody voted.
    expect(room.game!.rounds.some((r) => r.submissions.length > 0)).toBe(true);
    expect(room.game!.closedVotes.some((v) => Object.keys(v.votes).length > 0)).toBe(true);
    const again = await service.rematch(host.code, host.token);
    expect(again.view).toMatchObject({ status: "PLAYING", game: { phase: "ROLE_REVEAL" } });
  });

  test("เจ้าของห้องเพิ่มได้ทีละตัวจนครบ 8 คน เอาออกได้ และเพิ่มหลังเริ่มเกมไม่ได้", async () => {
    const [host, friend] = await lobby(2);
    const add = () => service.addBot(host.code, host.token);
    expect(await code(service.addBot(host.code, friend.token))).toBe("HOST_ONLY");
    const [bot] = (await add()).view!.members.filter((m) => m.isBot);
    await add();
    await service.leave(host.code, host.token, bot.id);
    let current = await add();
    for (let i = 0; i < 4; i++) current = await add();
    expect(current.view!.members).toHaveLength(8);
    expect(new Set(current.view!.members.map((m) => m.name)).size).toBe(8);
    expect(await code(add())).toBe("ROOM_FULL");
    await service.leave(host.code, host.token, current.view!.members.at(-1)!.id);
    await service.start(host.code, host.token);
    expect(await code(add())).toBe("GAME_STARTED");
  });

  test("วิญญาณเด็กเป็นคนจริงเสมอ และหมุนเวียนกันได้", async () => {
    const children = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const [host, friend] = await lobby(2);
      for (let n = 0; n < 6; n++) await service.addBot(host.code, host.token);
      const { view: started } = await service.start(host.code, host.token);
      const child = started!.game!.players.find((p) => p.isLostChild)!;
      expect([host.playerId, friend.playerId]).toContain(child.id);
      children.add(child.name);
      const { room } = (await store.read(host.code))!;
      expect(new Set(room.game!.players.map((p) => p.role)).size).toBe(7);
    }
    expect(children.size).toBe(2);
  });

  test("ไม่โหวตถ้ายังมีคนจริงโหวตได้", async () => {
    const [host] = await lobby(1);
    const dev = (command: DevCommand) => service.dev(host.code, host.token, command);
    await dev({ type: "ADD_BOTS", total: 5 });
    await dev({ type: "START", role: "GHOST", seed: "votes" });
    const { game } = (await dev({ type: "SKIP_TO_ROOMS" })).view!;
    await service.act(host.code, host.token, game!.phaseId, { type: "VOTE_ROOM", room: "GYM" });
    await pollFor(61_000, [host]);
    const { room } = (await store.read(host.code))!;
    expect(room.game!.closedVotes[0]).toMatchObject({
      votes: { [host.playerId]: "GYM" },
      winner: "GYM",
    });
  });

  test("รอ 1–3 วินาทีก่อนทำแอ็กชัน", async () => {
    const [host] = await lobby(1);
    await service.dev(host.code, host.token, { type: "ADD_BOTS", total: 5 });
    await service.start(host.code, host.token);
    now += 900;
    await view(host);
    expect((await store.read(host.code))!.room.botsActed).toHaveLength(0);
    now += 2_100;
    await view(host);
    expect((await store.read(host.code))!.room.botsActed).toHaveLength(4);
  });
});

describe("คำสั่ง Dev", () => {
  test("เลือกบทและ seed เองได้ ข้ามช่วง และข้ามไป Phase 2", async () => {
    const [host] = await lobby(1);
    const dev = (command: DevCommand) => service.dev(host.code, host.token, command);
    await dev({ type: "ADD_BOTS", total: 8 });
    const started = await dev({ type: "START", role: "DOG", seed: "fixed" });
    expect(started.view!.game!.me.private.role).toBe("DOG");
    const { room } = (await store.read(host.code))!;
    expect(room.game!.seed).toBe("fixed");
    expect(room.game!.players.filter((p) => p.role === "DOG")).toHaveLength(1);
    expect((await dev({ type: "SKIP_PHASE" })).view!.game!.phase).toBe("GHOST_SETUP");
    expect((await dev({ type: "SKIP_TO_ROOMS" })).view!.game).toMatchObject({
      phase: "ROOM_VOTE",
      round: 6,
    });
  });
});

test("DEV_TOOLS ใช้คู่กับ production ไม่ได้", () => {
  vi.stubEnv("DEV_TOOLS", "1");
  vi.stubEnv("NODE_ENV", "production");
  expect(() => devToolsEnabled()).toThrow();
  vi.stubEnv("NODE_ENV", "development");
  expect(devToolsEnabled()).toBe(true);
  vi.stubEnv("DEV_TOOLS", "");
  expect(devToolsEnabled()).toBe(false);
  vi.unstubAllEnvs();
});
