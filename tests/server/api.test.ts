import { afterEach, describe, expect, test, vi } from "vitest";
import { chooseBotAction } from "@/game/bots";
import { POST as actionRoute } from "@/app/api/rooms/[code]/action/route";
import { POST as devRoute } from "@/app/api/rooms/[code]/dev/route";
import { POST as joinRoute } from "@/app/api/rooms/[code]/join/route";
import { POST as startRoute } from "@/app/api/rooms/[code]/start/route";
import { GET as viewRoute } from "@/app/api/rooms/[code]/view/route";
import { POST as createRoute } from "@/app/api/rooms/route";
import type { RoomView } from "@/server/room";
import { redisTest } from "./stores";

type Reply = {
  status: number;
  headers: Headers;
  body: {
    ok: boolean;
    code: string;
    token: string;
    hash: string;
    serverNow: number;
    view: RoomView | null;
  };
};
type RoomRoute = (
  request: Request,
  ctx: { params: Promise<{ code: string }> },
) => Promise<Response>;

async function call(
  route: RoomRoute,
  options: { code?: string; token?: string; body?: unknown; query?: string } = {},
): Promise<Reply> {
  const { code = "", token, body, query = "" } = options;
  const request = new Request(`http://test/api${query}`, {
    method: body === undefined && route === viewRoute ? "GET" : "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await route(request, { params: Promise.resolve({ code }) });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

function reset() {
  delete (globalThis as { __roomService?: unknown }).__roomService;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  reset();
});

const environments: [string, Record<string, string>][] = [
  ["หน่วยความจำ", { KV_REST_API_URL: "", KV_REST_API_TOKEN: "" }],
];
if (redisTest.url && redisTest.token) {
  environments.push([
    "Redis",
    { KV_REST_API_URL: redisTest.url, KV_REST_API_TOKEN: redisTest.token },
  ]);
}

describe.each(environments)("API: %s", (_, env) => {
  test("8 คนเล่นผ่าน API จนจบ และใช้ token เดิมกลับเข้าได้ทุกช่วง", async () => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    reset();
    // Only the clock is fake, so network calls to Redis still work.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });

    const created = await call(createRoute, { body: { name: "คน 0" } });
    const { code } = created.body;
    const joins = await Promise.all(
      [1, 2, 3, 4, 5, 6, 7].map((n) =>
        call(joinRoute, { code: code.toLowerCase(), body: { name: `คน ${n}` } }),
      ),
    );
    const tokens = [created, ...joins].map((reply) => reply.body.token);
    expect(new Set(tokens).size).toBe(8);
    expect((await call(startRoute, { code, token: tokens[0] })).body.ok).toBe(true);

    const phases = new Set<string>();
    for (let step = 0; ; step++) {
      expect(step).toBeLessThan(60);
      // Coming back after a refresh is the same call with nothing remembered.
      const views = await Promise.all(tokens.map((token) => call(viewRoute, { code, token })));
      const games = views.map((reply) => reply.body.view!.game!);
      expect(new Set(games.map((game) => game.phaseId)).size).toBe(1);
      const { phase, phaseEndsAt } = games[0];
      phases.add(phase);
      if (phase === "GAME_OVER") {
        for (const game of games) expect(game.summary).toEqual(games[0].summary);
        break;
      }
      for (const { body } of views) {
        const json = JSON.stringify(body);
        for (const secret of ["seed", "tokenHash", "submissions", "version"]) {
          expect(json).not.toContain(`"${secret}"`);
        }
      }
      const replies = await Promise.all(
        games.map((game, i) => {
          const action = chooseBotAction(game, "api");
          if (!action) return null;
          return call(actionRoute, {
            code,
            token: tokens[i],
            body: { phaseId: game.phaseId, action },
          });
        }),
      );
      for (const reply of replies) if (reply) expect(reply.body).toMatchObject({ ok: true });

      // Everyone stays online while the phase runs out. Presence is saved every
      // 5 seconds and lapses after 10, so longer steps would pause the game.
      while (Date.now() < phaseEndsAt!) {
        vi.setSystemTime(Math.min(phaseEndsAt!, Date.now() + 5_000));
        await Promise.all(tokens.map((token) => call(viewRoute, { code, token })));
      }
    }
    expect(phases).toContain("JAR_VOTE");
  }, 60_000);
});

describe("คำขอที่ผิด", () => {
  test("ตอบ code และ message โดยไม่ cache", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    const { body, headers } = await call(createRoute, { body: { name: "เอ" } });
    expect(headers.get("cache-control")).toBe("no-store");
    const { code, token } = body;
    const cases: [Reply, number, string][] = [
      [await call(createRoute, { body: {} }), 400, "INVALID_REQUEST"],
      [await call(viewRoute, { code }), 401, "UNKNOWN_PLAYER"],
      [await call(viewRoute, { code, token: "x" }), 401, "UNKNOWN_PLAYER"],
      [await call(viewRoute, { code: "../..", token }), 404, "ROOM_NOT_FOUND"],
      [await call(startRoute, { code, token }), 409, "NOT_ENOUGH_PLAYERS"],
      [
        await call(actionRoute, {
          code,
          token,
          body: { phaseId: "1", action: { type: "WIN" } },
        }),
        400,
        "INVALID_REQUEST",
      ],
      [await call(devRoute, { code, token, body: { type: "STATE" } }), 404, "ROOM_NOT_FOUND"],
    ];
    for (const [reply, status, errorCode] of cases) {
      expect(reply.status).toBe(status);
      expect(reply.body).toMatchObject({ ok: false, code: errorCode });
    }
  });

  test("บน Vercel ที่ไม่มี Redis ต้อง error ไม่แอบใช้หน่วยความจำ", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    vi.stubEnv("VERCEL", "1");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const reply = await call(createRoute, { body: { name: "เอ" } });
    expect(reply.status).toBe(500);
    expect(reply.body).toMatchObject({ code: "SERVER_ERROR" });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
