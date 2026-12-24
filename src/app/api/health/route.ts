import { connection } from "next/server";
import { getRedis, redisKey } from "@/server/redis";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  await connection();

  const redis = getRedis();
  if (!redis) {
    return Response.json(
      { ok: false, redis: "not_configured" },
      { status: 503, headers },
    );
  }

  try {
    const id = crypto.randomUUID();
    const key = redisKey("health", id);
    const startedAt = Date.now();
    await redis.set(key, id, { ex: 60 });
    const ok = (await redis.get<string>(key)) === id;
    return Response.json(
      {
        ok,
        redis: ok ? "ok" : "mismatch",
        roundTripMs: Date.now() - startedAt,
        region: process.env.VERCEL_REGION ?? null,
      },
      { status: ok ? 200 : 503, headers },
    );
  } catch (error) {
    console.error("Redis health check failed", error);
    return Response.json(
      { ok: false, redis: "error" },
      { status: 503, headers },
    );
  }
}
