"use client";

import { Corridor } from "../corridor";
import { useGame } from "../game-context";

/** For players the ghost took and players the wheel removed. */
export function Away() {
  const { game } = useGame();
  const isTaken = game.me.status === "KIDNAPPED";
  return (
    <div className="grid flex-1 place-content-center gap-3 px-2 text-center">
      <div className="fixed inset-0 -z-10 opacity-45">
        <Corridor />
      </div>
      <p className="haunt apparition text-5xl" data-text={isTaken ? "มืดไปหมด" : "ประตูปิดแล้ว"}>
        {isTaken ? "มืดไปหมด" : "ประตูปิดแล้ว"}
      </p>
      <p className="mx-auto max-w-[28ch] text-mist">
        {isTaken
          ? "คุณอยู่ที่ไหนสักแห่งในอาคาร ได้ยินเสียงเพื่อนแต่ตะโกนไม่ออก คุณยังชนะไปกับทีมได้"
          : "ห้องหลอกเอาคุณไป ตั้งแต่นี้ไม่มีส่วนร่วมกับเกม แต่ถ้าทีมชนะ คุณก็ชนะด้วย"}
      </p>
    </div>
  );
}
