"use client";

import { BookOpen, Eye, Radio, ScrollText } from "lucide-react";
import { type ComponentType, useEffect, useState } from "react";
import type { Phase } from "@/game/types";
import { ConfirmButton } from "./confirm-button";
import { PHASE_NAMES, formatTime, taskFor } from "./copy";
import { EndGameButton } from "./end-game";
import { useGame } from "./game-context";
import { useNow } from "./hooks";
import { LogSheet } from "./log-sheet";
import { Building, ErrorText, type Mood } from "./parts";
import { RulesButton } from "./rules-sheet";
import { Away } from "./screens/away";
import { GameOver, JarResult, JarVote, RoomResult, RoomVote } from "./screens/finale";
import { Answer, Discuss, Question, Review, TraceHint } from "./screens/investigate";
import { Night } from "./screens/night";
import { GhostSetup, RoleReveal } from "./screens/setup";
import { PeekButton } from "./secret";

const SCREENS: Record<Exclude<Phase, "LOBBY">, ComponentType> = {
  ROLE_REVEAL: RoleReveal,
  GHOST_SETUP: GhostSetup,
  QUESTION: Question,
  REVIEW: Review,
  NIGHT: Night,
  ANSWER: Answer,
  DISCUSS: Discuss,
  ROOM_VOTE: RoomVote,
  ROOM_RESULT: RoomResult,
  TRACE_NIGHT: Night,
  TRACE_HINT: TraceHint,
  JAR_VOTE: JarVote,
  JAR_RESULT: JarResult,
  GAME_OVER: GameOver,
};

/** What a taken or removed player can still watch. */
const PUBLIC_PHASES: Phase[] = ["ROOM_RESULT", "JAR_RESULT", "GAME_OVER"];

/** The lamp fails once when one of these begins. */
const LIGHTS_OUT: Phase[] = ["GHOST_SETUP", "NIGHT", "TRACE_NIGHT"];

const MOODS: Partial<Record<Phase, Mood>> = {
  NIGHT: "night",
  TRACE_NIGHT: "night",
  ANSWER: "signal",
  TRACE_HINT: "signal",
  DISCUSS: "signal",
  JAR_VOTE: "verdict",
  JAR_RESULT: "verdict",
};

export function GameShell() {
  const { room, game } = useGame();
  const { phase, phaseId, me } = game;
  const isAway = me.status === "KIDNAPPED" || me.status === "ELIMINATED";
  const Screen =
    isAway && !PUBLIC_PHASES.includes(phase) ? Away : SCREENS[phase as Exclude<Phase, "LOBBY">];

  useEffect(() => {
    window.scrollTo(0, 0);
    // Phones lie on the table while people talk. Every phone buzzes alike.
    navigator.vibrate?.(60);
  }, [phaseId]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <Building mood={isAway && phase !== "GAME_OVER" ? "night" : MOODS[phase]} />
      {LIGHTS_OUT.includes(phase) && <div key={`dark-${phaseId}`} className="lights-out" aria-hidden />}
      <Header />
      <main key={phaseId} className="emerge flex flex-1 flex-col gap-5 px-5 pt-4 pb-6">
        <Screen />
      </main>
      {phase !== "GAME_OVER" && <Footer />}
      {room.status === "PAUSED" && <Paused />}
    </div>
  );
}

function Header() {
  const { room, game } = useGame();
  const isInvestigating = game.round > 0 && game.voteResults.length === 0 && game.phase !== "ROOM_VOTE";
  return (
    <header className="sticky top-0 z-20 bg-gradient-to-b from-pitch from-85% to-transparent px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="haunt text-[1.9rem]">{PHASE_NAMES[game.phase]}</h1>
          {isInvestigating && (
            <p className="flex items-center gap-1.5 text-sm text-mist">
              รอบ {game.round} จาก {game.totalRounds}
              <span aria-hidden className="ml-1 flex gap-1">
                {Array.from({ length: game.totalRounds }, (_, i) => (
                  <i key={i} className={`h-3 w-1 ${i < game.round ? "bg-lamp" : "bg-seam"}`} />
                ))}
              </span>
            </p>
          )}
          {game.isLastChance && game.phase !== "GAME_OVER" && (
            <p className="text-sm font-semibold text-blood">โอกาสแก้ตัวครั้งเดียว</p>
          )}
        </div>
        {game.phaseEndsAt && room.status === "PLAYING" && <Countdown key={game.phaseId} />}
      </div>
      <p aria-live="polite" className="mt-1.5 leading-snug text-pretty text-bone/90">
        {taskFor(game)}
      </p>
      <LostChild />
    </header>
  );
}

/** Stays up all game, for anyone who missed it while roles were dealt. */
function LostChild() {
  const { game } = useGame();
  if (game.phase === "ROLE_REVEAL" || game.phase === "GAME_OVER") return null;
  const child = game.players.find((p) => p.isLostChild)!;
  return (
    <p className="mt-1 flex items-center gap-1.5 text-sm text-spirit">
      <Radio className="size-4 shrink-0" aria-hidden />
      {child.id === game.me.id ? (
        "คุณคือวิญญาณเด็ก ห้ามพูดหรือทำท่าใบ้"
      ) : (
        <span className="truncate">
          วิญญาณเด็กคือ <strong>{child.name}</strong>
        </span>
      )}
    </p>
  );
}

function Countdown() {
  const { game, clockOffset } = useGame();
  const now = useNow();
  const left = Math.max(0, Math.ceil((game.phaseEndsAt! - now - clockOffset) / 1000));
  // Result screens are short, and nobody has to hurry there.
  const isLast = left <= 10 && !PUBLIC_PHASES.includes(game.phase);
  return (
    <p
      role="timer"
      aria-label={`เหลือ ${left} วินาที`}
      className={`shrink-0 text-4xl font-semibold tabular-nums ${isLast ? "last-seconds text-blood" : "text-lamp"}`}
    >
      {formatTime(left)}
    </p>
  );
}

function Footer() {
  const { room } = useGame();
  const [isLogOpen, setLogOpen] = useState(false);
  const item = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-mist active:text-bone";
  return (
    <nav
      aria-label="เครื่องมือ"
      className="sticky bottom-0 z-20 flex border-t border-seam/60 bg-pitch pb-[env(safe-area-inset-bottom)]"
    >
      <button type="button" className={item} onClick={() => setLogOpen(true)}>
        <ScrollText className="size-5" aria-hidden /> คำใบ้ที่ผ่านมา
      </button>
      <PeekButton className={`${item} text-lamp!`}>
        <Eye className="size-5" aria-hidden /> กดค้างดูบทลับ
      </PeekButton>
      <RulesButton className={item}>
        <BookOpen className="size-5" aria-hidden /> กฎย่อ
      </RulesButton>
      {room.hostId === room.meId && <EndGameButton className={item} />}
      {isLogOpen && <LogSheet onClose={() => setLogOpen(false)} />}
    </nav>
  );
}

function Paused() {
  const { room, game, send } = useGame();
  const [error, setError] = useState<string | null>(null);
  const child = game.players.find((p) => p.isLostChild);
  return (
    <div role="alertdialog" aria-label="เกมหยุดรอ" className="fixed inset-0 z-30 grid place-items-center bg-pitch/92 px-8">
      <div className="grid max-w-sm gap-4 text-center">
        <p className="haunt text-4xl text-spirit">สัญญาณขาดหาย</p>
        <p>รอ {child?.name} กลับมา เกมจะเดินต่อเองพร้อมเวลาที่เหลือ</p>
        <ErrorText>{error}</ErrorText>
        {room.hostId === room.meId && (
          <ConfirmButton
            label="ยกเลิกเกมนี้"
            confirmLabel="ยืนยันยกเลิก กลับห้องรอ"
            onConfirm={async () => setError((await send("cancel")).error)}
          />
        )}
      </div>
    </div>
  );
}
