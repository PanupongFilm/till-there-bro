import { z } from "zod";
import { ROLES, ROOM_IDS, TIMER_LIMITS } from "@/game/config";
import type { ActionBody, Timers } from "@/game/types";
import { RoomError } from "./errors";

const headers = { "Cache-Control": "no-store" };

/** Runs a route and turns every outcome into `{ ok: true, ... }` or `{ ok: false, code, message }`. */
export async function respond(run: () => Promise<object | null>): Promise<Response> {
  try {
    return Response.json({ ok: true, ...(await run()) }, { headers });
  } catch (error) {
    const known = error instanceof RoomError ? error : new RoomError("SERVER_ERROR");
    if (known !== error) console.error("Room request failed", error);
    return Response.json(
      { ok: false, code: known.code, message: known.message },
      { status: known.status, headers },
    );
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new RoomError("INVALID_REQUEST");
  return parsed.data;
}

/** The token is the only thing that says who is calling. */
export function readToken(request: Request): string {
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme !== "Bearer" || !token) throw new RoomError("UNKNOWN_PLAYER");
  return token;
}

export async function readCode(params: Promise<{ code: string }>): Promise<string> {
  const code = (await params).code.toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) throw new RoomError("ROOM_NOT_FOUND");
  return code;
}

// Limits here only stop oversized input. The engine checks the actual rules.
const id = z.string().min(1).max(32);
const text = z.string().max(400);
const hints = z.array(z.array(z.string().max(100)).max(8)).max(8);
const room = z.enum(ROOM_IDS);

const actionBody = z.discriminatedUnion("type", [
  z.object({ type: z.literal("CHOOSE_HIDEOUT"), real: room, decoy: room }),
  z.object({ type: z.literal("SUBMIT_QUESTION"), text, pin: z.boolean().optional() }),
  z.object({ type: z.literal("REJECT_QUESTION"), questionId: id }),
  z.object({ type: z.literal("KIDNAP"), targets: z.array(id).max(8) }),
  z.object({
    type: z.literal("JAM"),
    jam: z.discriminatedUnion("mode", [
      z.object({ mode: z.literal("OPPOSITE") }),
      z.object({ mode: z.literal("REPLACE"), hints }),
    ]),
  }),
  z.object({ type: z.literal("RESCUE"), target: id }),
  z.object({ type: z.literal("SNIFF"), targets: z.tuple([id, id]) }),
  z.object({
    type: z.literal("SUBMIT_HINTS"),
    hints,
    whisper: z.string().max(100).optional(),
  }),
  z.object({
    type: z.literal("DOG_SIGNAL"),
    signal: z.enum(["BARK", "HOWL", "SIT"]),
    target: id.optional(),
  }),
  z.object({ type: z.literal("VOTE_ROOM"), room }),
  z.object({ type: z.literal("VOTE_JAR"), target: id }),
]) satisfies z.ZodType<ActionBody>;

export const nameSchema = z.object({ name: z.string().max(200) });
export const leaveSchema = z.object({ playerId: id.optional() });
export const actionSchema = z.object({ phaseId: z.string().max(40), action: actionBody });
export const readySchema = z.object({ phaseId: z.string().max(40), isReady: z.boolean() });
const seconds = (key: keyof Timers) =>
  z.number().int().min(TIMER_LIMITS[key].min).max(TIMER_LIMITS[key].max);
export const timersSchema = z.object({
  roleReveal: seconds("roleReveal"),
  question: seconds("question"),
  review: seconds("review"),
  night: seconds("night"),
  answer: seconds("answer"),
  discuss: seconds("discuss"),
  vote: seconds("vote"),
}) satisfies z.ZodType<Timers>;
export const devSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ADD_BOTS"), total: z.number().int().min(1).max(8) }),
  z.object({
    type: z.literal("START"),
    role: z.enum(ROLES).optional(),
    seed: z.string().max(80).optional(),
  }),
  z.object({ type: z.literal("SKIP_PHASE") }),
  z.object({ type: z.literal("SKIP_TO_ROOMS") }),
  z.object({ type: z.literal("STATE") }),
]);
