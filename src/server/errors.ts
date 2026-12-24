import type { RuleErrorCode } from "@/game/types";

const ERRORS = {
  INVALID_REQUEST: [400, "ข้อมูลที่ส่งมาไม่ถูกต้อง"],
  INVALID_NAME: [400, "ชื่อเล่นต้องยาว 1–20 ตัวอักษร"],
  UNKNOWN_PLAYER: [401, "ไม่พบผู้เล่นนี้ในห้อง กรุณาเข้าห้องใหม่"],
  HOST_ONLY: [403, "เฉพาะเจ้าของห้องทำได้"],
  ROOM_NOT_FOUND: [404, "ไม่พบห้องนี้ หรือห้องหมดอายุแล้ว"],
  NAME_TAKEN: [409, "มีคนใช้ชื่อนี้ในห้องแล้ว"],
  ROOM_FULL: [409, "ห้องเต็มแล้ว"],
  GAME_STARTED: [409, "เกมเริ่มไปแล้ว"],
  GAME_NOT_STARTED: [409, "เกมยังไม่เริ่ม"],
  GAME_NOT_OVER: [409, "เกมยังไม่จบ"],
  NOT_ENOUGH_PLAYERS: [409, "ต้องมีผู้เล่น 5–8 คน"],
  PAUSED: [409, "เกมหยุดรอวิญญาณเด็กกลับมา"],
  BUSY: [503, "ระบบกำลังยุ่ง ลองอีกครั้ง"],
  SERVER_ERROR: [500, "ระบบมีปัญหา ลองอีกครั้ง"],
} as const satisfies Record<string, readonly [number, string]>;

export type RoomErrorCode = keyof typeof ERRORS;

/** An expected refusal. Its message is safe to show to the player. */
export class RoomError extends Error {
  readonly status: number;
  readonly code: RoomErrorCode | RuleErrorCode;

  constructor(code: RoomErrorCode);
  constructor(code: RuleErrorCode, message: string);
  constructor(code: RoomErrorCode | RuleErrorCode, message?: string) {
    const known = ERRORS[code as RoomErrorCode] as readonly [number, string] | undefined;
    super(message ?? known?.[1]);
    this.status = known?.[0] ?? 409;
    this.code = code;
  }
}
