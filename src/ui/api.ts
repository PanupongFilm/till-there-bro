import type { Snapshot } from "@/server/service";

export type Failure = { ok: false; code: string; message: string };
export type Success<T> = { ok: true } & T;

const OFFLINE: Failure = {
  ok: false,
  code: "OFFLINE",
  message: "เชื่อมต่อไม่ได้ ลองอีกครั้ง",
};

/** Never throws: a lost connection comes back as the code OFFLINE. */
export async function request<T = Snapshot>(
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<Success<T> | Failure> {
  const { token, body } = options;
  try {
    const response = await fetch(`/api/rooms${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    return (await response.json()) as Success<T> | Failure;
  } catch {
    return OFFLINE;
  }
}
