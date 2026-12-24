"use client";

import { Bot, Crown, Share2, UserMinus } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { RULES } from "@/game/config";
import type { RoomView } from "@/server/room";
import { ConfirmButton } from "./confirm-button";
import { GAME_TITLE } from "./copy";
import { Avatar, Building, Button, ErrorText } from "./parts";
import { RulesButton } from "./rules-sheet";
import { TimeSettings } from "./time-settings";
import type { SendResult } from "./use-room";

type Props = {
  room: RoomView;
  send: (path: string, body?: unknown) => Promise<SendResult>;
  onLeave: () => void;
};

export function Lobby({ room, send, onLeave }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setCopied] = useState(false);
  const [isStarting, setStarting] = useState(false);
  const [isAddingBot, setAddingBot] = useState(false);
  const isHost = room.hostId === room.meId;
  const { min, max } = RULES.players;
  const missing = min - room.members.length;
  const link = `${window.location.origin}/r/${room.code}`;

  async function share() {
    const text = `มาเล่น ${GAME_TITLE} กัน รหัสห้อง ${room.code}`;
    try {
      if (navigator.share) return await navigator.share({ title: GAME_TITLE, text, url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch (reason) {
      if (reason instanceof Error && reason.name === "AbortError") return;
      setError(`แชร์ไม่ได้ ส่งลิงก์นี้แทน: ${link}`);
    }
  }

  async function start() {
    setStarting(true);
    setError((await send("start")).error);
    setStarting(false);
  }

  async function addBot() {
    setAddingBot(true);
    setError((await send("bots")).error);
    setAddingBot(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <Building hasSchool />
      <section className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-mist">รหัสห้อง</h1>
          <p className="text-[clamp(2rem,11.5vw,3.2rem)] leading-tight font-semibold tracking-[0.08em] text-lamp">
            {room.code}
          </p>
          <Button tone="plain" className="mt-2 px-3.5!" onClick={share}>
            <Share2 className="size-5" aria-hidden />
            {isCopied ? "คัดลอกแล้ว" : "ส่งลิงก์"}
          </Button>
        </div>
        <div className="shrink-0 rounded-md bg-bone p-2">
          <QRCodeSVG value={link} size={100} bgColor="#f0e7d3" fgColor="#071718" title="QR เข้าห้องนี้" />
        </div>
      </section>

      <section className="flex-1">
        <h2 className="mb-2 flex items-baseline justify-between">
          <span className="text-lg font-semibold">คนที่มาแล้ว</span>
          <span className="text-mist">
            {room.members.length} จาก {max} คน
          </span>
        </h2>
        <ul className="divide-y divide-seam/60 border-y border-seam/60">
          {room.members.map((member, index) => (
            <li key={member.id} className="flex min-h-14 items-center gap-3 py-1.5">
              <Avatar name={member.name} index={index} size="size-9" />
              <span className={`min-w-0 flex-1 truncate font-semibold ${member.isConnected ? "" : "text-mist/70"}`}>
                {member.name}
                {member.id === room.meId && <span className="font-normal text-mist"> (คุณ)</span>}
              </span>
              {!member.isConnected && <span className="text-sm text-mist">หลุดอยู่</span>}
              {member.id === room.hostId && (
                <span className="flex items-center gap-1 text-sm text-lamp">
                  <Crown className="size-4" aria-hidden /> เจ้าของห้อง
                </span>
              )}
              {isHost && member.id !== room.meId && (
                <ConfirmButton
                  label={`เอา ${member.name} ออก`}
                  confirmLabel="เอาออก"
                  icon={<UserMinus className="size-5" aria-hidden />}
                  onConfirm={async () => setError((await send("leave", { playerId: member.id })).error)}
                />
              )}
            </li>
          ))}
        </ul>
        {isHost && room.members.length < max && (
          <button
            type="button"
            disabled={isAddingBot}
            onClick={addBot}
            className="mt-3 flex min-h-14 w-full items-center gap-3 rounded-md border border-dashed border-seam px-3 py-2 text-left active:bg-slab-lit disabled:opacity-60"
          >
            <Bot className="size-6 shrink-0 text-lamp" aria-hidden />
            <span>
              <span className="block font-semibold">เพิ่มบอท</span>
              <span className="block text-sm text-mist">ถามและใช้พลังได้ แต่ไม่คุยและไม่โหวต</span>
            </span>
          </button>
        )}
        <TimeSettings timers={room.timers} isHost={isHost} send={send} />
      </section>

      <div className="sticky bottom-0 -mx-5 grid gap-2 bg-gradient-to-t from-pitch via-pitch/95 to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ErrorText>{error}</ErrorText>
        {isHost ? (
          <Button disabled={missing > 0 || isStarting} onClick={start}>
            {missing > 0 ? `รออีกอย่างน้อย ${missing} คน` : "เริ่มเกม"}
          </Button>
        ) : (
          <p className="py-2 text-center text-mist">
            {missing > 0 ? `รออีกอย่างน้อย ${missing} คน` : "รอเจ้าของห้องกดเริ่ม"}
          </p>
        )}
        <div className="flex items-center justify-between">
          <RulesButton className="min-h-11 px-1 text-mist underline underline-offset-4" />
          <ConfirmButton
            label="ออกจากห้อง"
            confirmLabel="ยืนยันออก"
            onConfirm={async () => {
              const { error: problem } = await send("leave");
              if (problem) setError(problem);
              else onLeave();
            }}
          />
        </div>
      </div>
    </main>
  );
}
