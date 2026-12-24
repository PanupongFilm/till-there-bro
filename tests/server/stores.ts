import { Redis } from "@upstash/redis";
import { MemoryRoomStore, RedisRoomStore, type RoomStore } from "@/server/store";

/** Set REDIS_TEST_URL and REDIS_TEST_TOKEN to run the same tests on a real Redis. */
export const redisTest = {
  url: process.env.REDIS_TEST_URL,
  token: process.env.REDIS_TEST_TOKEN,
};

export const STORES: [string, () => RoomStore][] = [
  ["หน่วยความจำ", () => new MemoryRoomStore()],
];
if (redisTest.url && redisTest.token) {
  const { url, token } = redisTest;
  STORES.push([
    "Redis",
    () => new RedisRoomStore(new Redis({ url, token, automaticDeserialization: false })),
  ]);
}
