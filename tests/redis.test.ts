import { afterEach, expect, test, vi } from "vitest";
import { getRedis, redisKey } from "@/server/redis";

afterEach(() => vi.unstubAllEnvs());

test("keys are separated by Vercel environment", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect(redisKey("room", "ABCDE")).toBe("production:room:ABCDE");
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(redisKey("room", "ABCDE")).toBe("preview:room:ABCDE");
});

test("Redis is off when it is not configured", () => {
  vi.stubEnv("KV_REST_API_URL", "");
  vi.stubEnv("KV_REST_API_TOKEN", "");
  expect(getRedis()).toBeNull();
});
