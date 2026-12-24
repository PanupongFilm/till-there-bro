import { randomBytes } from "node:crypto";
import { describe, expect, test } from "vitest";
import { TIMER_PRESETS } from "@/game/config";
import type { Room } from "@/server/room";
import { RoomService } from "@/server/service";
import { toPlayerView } from "@/game/view";
import { STORES } from "./stores";

const newRoom = (): Room => ({
  code: randomBytes(6).toString("hex"),
  hostId: "p1",
  members: [{ id: "p1", name: "123", tokenHash: "h", isBot: false, joinedAt: 1 }],
  timers: TIMER_PRESETS.NORMAL,
  game: null,
  phaseStartedAt: 0,
  gameNo: 0,
  botsActed: [],
  ready: [],
  pause: null,
});

describe.each(STORES)("RoomStore: %s", (_, createStore) => {
  const store = createStore();

  test("สร้าง อ่าน และไม่ทับรหัสที่มีอยู่", async () => {
    const room = newRoom();
    expect(await store.read(room.code)).toBeNull();
    expect(await store.create(room)).toBe(true);
    expect(await store.create({ ...room, hostId: "p2" })).toBe(false);
    expect(await store.read(room.code)).toEqual({ room, version: 1, seen: {} });
  });

  test("เขียนได้เฉพาะเมื่อ version ตรง", async () => {
    const room = newRoom();
    await store.create(room);
    expect(await store.write({ ...room, hostId: "a" }, 1)).toBe(true);
    expect(await store.write({ ...room, hostId: "b" }, 1)).toBe(false);
    expect(await store.read(room.code)).toMatchObject({ version: 2, room: { hostId: "a" } });
  });

  test("touch ไม่เปลี่ยน version และไม่สร้างห้องที่หมดอายุแล้ว", async () => {
    const room = newRoom();
    await store.touch(room.code, "p1", 5);
    expect(await store.read(room.code)).toBeNull();
    await store.create(room);
    await store.touch(room.code, "p1", 1_798_000_000_000);
    expect(await store.write(room, 1)).toBe(true);
    expect((await store.read(room.code))!.seen).toEqual({ p1: 1_798_000_000_000 });
  });

  test("เข้าห้องพร้อมกัน 7 คน แล้วโหวตพร้อมกัน 8 คน ไม่มีใครหาย", async () => {
    let now = 1_000_000;
    const service = new RoomService(store, () => now);
    const host = await service.create("คน0");
    const guests = await Promise.all(
      [1, 2, 3, 4, 5, 6, 7].map((n) => service.join(host.code, `คน${n}`)),
    );
    const everyone = [host, ...guests];
    const lobby = await service.view(host.code, host.token);
    expect(lobby.view!.members).toHaveLength(8);

    await service.start(host.code, host.token);
    const views = () =>
      Promise.all(everyone.map(async (p) => (await service.view(p.code, p.token)).view!));
    let [first] = await views();
    while (first.game!.phase !== "ROOM_VOTE") {
      now = first.game!.phaseEndsAt!;
      for (const p of everyone) await store.touch(host.code, p.playerId, now);
      [first] = await views();
    }

    const { phaseId } = first.game!;
    const results = await Promise.allSettled(
      everyone.map((p) =>
        service.act(p.code, p.token, phaseId, { type: "VOTE_ROOM", room: "GYM" }),
      ),
    );
    // The lost child has no vote.
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(7);
    const { room } = (await store.read(host.code))!;
    expect(Object.values(room.game!.vote!.votes)).toHaveLength(7);
    for (const p of everyone) {
      const view = toPlayerView(room.game!, p.playerId);
      expect(view.me.vote).toBe(view.me.canVote ? "GYM" : null);
    }
  }, 30_000);
});
