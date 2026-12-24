import { beforeEach, describe, expect, test, vi } from "vitest";
import { devToolsEnabled } from "@/server/env";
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

  test("ยกเลิกได้เฉพาะเจ้าของห้องตอนเกมหยุดรอ แล้วกลับห้องรอ", async () => {
    const { people, child } = await startedGame();
    const [host] = people;
    expect(await code(service.cancel(host.code, host.token))).toBe("GAME_NOT_OVER");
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
