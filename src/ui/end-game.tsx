"use client";

import { DoorOpen } from "lucide-react";
import { useState } from "react";
import { useGame } from "./game-context";
import { Button, ErrorText } from "./parts";
import { Sheet } from "./sheet";

/** Host only. Takes the whole group back to the lobby in the middle of a game. */
export function EndGameButton({ className }: { className: string }) {
  const { send } = useGame();
  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <DoorOpen className="size-5" aria-hidden /> จบเกม
      </button>
      {isOpen && (
        <Sheet title="จบเกมนี้เลยไหม" onClose={() => setOpen(false)}>
          <div className="grid gap-3">
            <p>ทุกคนจะกลับไปห้องรอเดิมพร้อมกัน เกมนี้ไม่มีผลแพ้ชนะ และไม่เฉลยว่าใครเป็นอะไร</p>
            <ErrorText>{error}</ErrorText>
            <Button tone="danger" onClick={async () => setError((await send("cancel")).error)}>
              จบเกมและกลับห้องรอ
            </Button>
            <Button tone="plain" onClick={() => setOpen(false)}>
              เล่นต่อ
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
