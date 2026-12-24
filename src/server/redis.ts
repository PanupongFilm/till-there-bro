import { Redis } from "@upstash/redis";

/** Returns null when Redis is not configured, as in local development. */
export function getRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  // Replies stay raw text, so a nickname like "123" never turns into a number.
  return new Redis({ url, token, automaticDeserialization: false });
}

/** Production and preview share one free database, so keys carry the environment. */
export function redisKey(...parts: string[]): string {
  return [process.env.VERCEL_ENV ?? "local", ...parts].join(":");
}
