"use client";

import { ROOM_IDS } from "@/game/config";
import type { RoomId } from "@/game/types";
import { ROLES } from "../copy";
import { Corridor } from "../corridor";
import { useAction, useGame } from "../game-context";
import { useDraft, useHold } from "../hooks";
import { ROLE_ICONS } from "../icons";
import { Art, Button, ErrorText, Notice } from "../parts";
import { RoomGrid } from "../room-grid";

export function RoleReveal() {
  const { game, nameOf } = useGame();
  const { isHeld, holdProps } = useHold();
  const mine = game.me.private;
  const role = ROLES[mine.role];
  const child = game.players.find((p) => p.isLostChild)!;
  return (
    <>
      <div className="card-scene mx-auto w-full max-w-[min(20rem,45dvh)]">
        <button
          type="button"
          aria-label="กดค้างเพื่อดูบทของคุณ"
          className="card hold block w-full"
          data-open={isHeld}
          {...holdProps}
        >
          <span className="card-back rounded-lg border-2 border-lamp/60">
            <Art file="ui/card-back.webp" alt="" standIn={<Corridor />} className="absolute inset-0 rounded-md" priority />
          </span>
          <span className="card-face overflow-hidden rounded-lg border-2 border-lamp bg-pitch">
            {/* Nothing secret stays in the page while the card is face down. */}
            {isHeld && (
              <>
                <Art file={role.art} alt="" icon={ROLE_ICONS[mine.role]} className="absolute inset-0" priority />
                <span
                  role="status"
                  className="absolute inset-x-0 bottom-0 grid gap-1 bg-gradient-to-t from-pitch from-60% to-transparent px-4 pt-14 pb-4 text-left text-sm leading-snug"
                >
                  <span className="haunt text-3xl text-lamp">{role.name}</span>
                  <span>{role.ability}</span>
                  <span className="text-mist">ชนะเมื่อ{role.win}</span>
                  {mine.role === "LOST_CHILD" && (
                    <strong className="text-base text-spirit">วิญญาณร้ายคือ {nameOf(mine.secrets.ghostId)}</strong>
                  )}
                </span>
              </>
            )}
          </span>
        </button>
      </div>
      <Notice>
        วิญญาณเด็กที่หายไปคือ <strong className="text-spirit">{child.name}</strong> ทุกคนรู้ได้
        แต่ห้ามถามกันว่าใครได้บทอะไร
      </Notice>
    </>
  );
}

/** Everyone taps rooms here, so the ghost is not the only one busy. */
export function GhostSetup() {
  const { game, draftKey } = useGame();
  const { act, error, isSending } = useAction();
  const mine = game.me.private;
  const isGhost = mine.role === "GHOST";
  const [picked, setPicked] = useDraft<RoomId[]>(draftKey("rooms"), []);
  const [isDone, setDone] = useDraft(draftKey("done"), false);

  if (mine.role === "LOST_CHILD") {
    return <Notice>มีบางอย่างลากคุณไปตามทางเดิน อีกเดี๋ยวจะรู้ว่าถูกซ่อนไว้ห้องไหน</Notice>;
  }

  const labels = isGhost ? ["ห้องจริง", "ห้องหลอก"] : ["น่ากลัวสุด", "น่ากลัวรอง"];
  const marks = Object.fromEntries(picked.map((id, i) => [id, labels[i]]));
  const toggle = (id: RoomId) => {
    setDone(false);
    if (picked.includes(id)) setPicked(picked.filter((other) => other !== id));
    else setPicked([...picked, id].slice(-2));
  };
  const confirm = async () => {
    const [real, decoy] = picked;
    if (!isGhost || (await act({ type: "CHOOSE_HIDEOUT", real, decoy }))) setDone(true);
  };

  return (
    <>
      <p className="text-mist">
        {isGhost
          ? "แตะห้องแรกเพื่อซ่อนเด็ก แตะห้องที่สองเป็นห้องหลอก"
          : "คุณไม่ใช่ผี แตะ 2 ห้องที่คิดว่าน่ากลัว ไม่มีผลกับเกม"}
      </p>
      <RoomGrid rooms={ROOM_IDS} marks={marks} onPick={toggle} />
      <ErrorText>{error}</ErrorText>
      <Button disabled={picked.length < 2 || isDone || isSending} onClick={confirm}>
        {isDone ? "ยืนยันแล้ว" : "ยืนยัน 2 ห้องนี้"}
      </Button>
    </>
  );
}
