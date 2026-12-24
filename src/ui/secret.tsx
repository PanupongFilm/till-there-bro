"use client";

import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { RULES } from "@/game/config";
import { JAMS, ROLES } from "./copy";
import { useGame } from "./game-context";
import { useHold } from "./hooks";
import { ROLE_ICONS } from "./icons";
import { Art, roomName } from "./parts";

/**
 * Everything private lives behind press-and-hold, and every role has the same
 * button, so a glance at someone's phone gives nothing away.
 */
export function PeekButton({ className, children }: { className: string; children?: ReactNode }) {
  const { isHeld, holdProps } = useHold();
  return (
    <>
      <button type="button" className={`hold ${className}`} {...holdProps}>
        {children ?? (
          <>
            <Eye className="size-5" aria-hidden /> กดค้างดูบทลับ
          </>
        )}
      </button>
      {isHeld &&
        createPortal(
          <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden bg-pitch px-6 pt-[max(1.75rem,env(safe-area-inset-top))]">
            <SecretArt />
            <div className="relative mx-auto max-w-md">
              <SecretNotes />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** The player's own character, faint enough to read over. */
function SecretArt() {
  const { role } = useGame().game.me.private;
  return <Art file={ROLES[role].art} alt="" icon={ROLE_ICONS[role]} className="absolute inset-0 mx-auto max-w-md opacity-25" />;
}

function SecretNotes() {
  const { game } = useGame();
  const mine = game.me.private;
  const role = ROLES[mine.role];
  return (
    <div role="status">
      <p className="haunt text-4xl text-lamp">{role.name}</p>
      <p className="mt-2">{role.ability}</p>
      <p className="mt-1 text-mist">ชนะเมื่อ{role.win}</p>
      <SecretFacts />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-mist">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

function SecretFacts() {
  const { game, nameOf } = useGame();
  const mine = game.me.private;
  const latest = game.history.at(-1);
  const facts: ReactNode[] = [];

  if (mine.role === "GHOST" || mine.role === "LOST_CHILD") {
    const { ghostId, real, decoy } = mine.secrets;
    if (mine.role === "LOST_CHILD") {
      facts.push(<Fact key="ghost" label="วิญญาณร้ายคือ">{nameOf(ghostId)}</Fact>);
    }
    facts.push(
      <Fact key="real" label="ห้องจริง">{real ? roomName(real) : "ยังไม่ได้เลือก"}</Fact>,
      <Fact key="decoy" label="ห้องหลอก">{decoy ? roomName(decoy) : "ยังไม่ได้เลือก"}</Fact>,
    );
  }
  if (mine.role === "GHOST") {
    facts.push(
      <Fact key="uses" label="เหลือ">
        ลัก {mine.kidnapsLeft} ป่วน {mine.jamsLeft} ป่วนร่องรอย {mine.traceJamsLeft}
      </Fact>,
    );
  }
  if (mine.role === "GHOST" || mine.role === "LOST_CHILD") {
    if (latest?.jam) {
      facts.push(<Fact key="jam" label={`รอบ ${latest.round} ถูกป่วน`}>{JAMS[latest.jam]}</Fact>);
    }
    latest?.answers?.forEach((answer, i) => {
      if (answer.fullWords) {
        facts.push(<Fact key={`full${i}`} label={`คำเต็มข้อ ${i + 1}`}>{answer.fullWords.join(" ")}</Fact>);
      }
    });
  }
  if (mine.role === "GIFTED") {
    const whispers = game.history.filter((round) => round.whisper);
    if (whispers.length === 0) facts.push(<Fact key="none" label="คำกระซิบ">ยังไม่ได้ยิน</Fact>);
    for (const { round, whisper } of whispers) {
      facts.push(<Fact key={round} label={`กระซิบรอบ ${round}`}>{whisper}</Fact>);
    }
  }
  if (mine.role === "ATHLETE") {
    facts.push(<Fact key="left" label="ช่วยเพื่อนได้อีก">{mine.rescuesLeft} คน</Fact>);
    if (mine.escape) {
      facts.push(
        <Fact key="escape" label={`รอบ ${mine.escape.round} ถูกลัก`}>
          ทอยได้ {mine.escape.roll} {mine.escape.escaped ? "หนีรอด แต่ช่วยใครไม่ได้แล้ว" : "หนีไม่พ้น"}
        </Fact>,
      );
    }
  }
  if (mine.role === "DOG") {
    facts.push(<Fact key="left" label="ดมได้อีก">{mine.sniffsLeft} ครั้ง</Fact>);
    for (const { round, targets, hasGhost } of mine.sniffs) {
      facts.push(
        <Fact key={round} label={`รอบ ${round}: ${targets.map(nameOf).join(" กับ ")}`}>
          {hasGhost ? "มีกลิ่นผี" : "สะอาดทั้งคู่"}
        </Fact>,
      );
    }
  }
  if (facts.length === 0) {
    facts.push(<Fact key="none" label="บันทึกลับ">ไม่มี</Fact>);
  }
  return <dl className="mt-4 divide-y divide-seam/60 border-y border-seam/60">{facts}</dl>;
}

export const RULE_OF_WORDS = `คำละ 1 ช่อง ไม่เกิน ${RULES.hints.maxGraphemesPerWord} ตัวอักษร ห้ามเว้นวรรค ห้ามใช้ชื่อคนหรือชื่อห้อง`;
