"use client";

import { Pin } from "lucide-react";
import { useState } from "react";
import { RULES } from "@/game/config";
import { cleanText, graphemes } from "@/game/text";
import type { DogSignal, JamMode, RolePrivateView } from "@/game/types";
import { ConfirmButton } from "../confirm-button";
import { useAction, useGame } from "../game-context";
import { HintForm, RoundTranscript } from "../hints";
import { useDraft } from "../hooks";
import { Button, ErrorText, Notice } from "../parts";
import { PeekButton } from "../secret";
import { QuestionList } from "../question-list";

export function Static({ children }: { children: string }) {
  return (
    <div className="radio grid flex-1 content-center gap-5 rounded-lg px-6 py-12 text-center">
      <div className="waves" aria-hidden>
        {Array.from({ length: 17 }, (_, i) => (
          <i key={i} style={{ animationDelay: `${-((i * 0.37) % 1.9)}s` }} />
        ))}
      </div>
      <p>{children}</p>
    </div>
  );
}

export function Question() {
  const { game, draftKey } = useGame();
  const { act, error, isSending } = useAction();
  const [text, setText] = useDraft(draftKey("question"), "");
  const [isPinned, setPinned] = useDraft(draftKey("pin"), false);
  const { me } = game;

  if (me.private.role === "LOST_CHILD" || me.private.role === "DOG") {
    return (
      <Static>
        {me.private.role === "DOG" ? "เพื่อน ๆ กำลังเขียน คุณมองดูอยู่ใต้โต๊ะ" : "เพื่อน ๆ กำลังเขียนคำถามถึงคุณ"}
      </Static>
    );
  }
  if (me.question) {
    return (
      <>
        <p className="paper text-lg">{me.question.text}</p>
        <p className="text-center text-mist">
          ส่งแล้ว{me.question.pinned && " และปักหมุดไว้"} รอเพื่อนคนอื่น
        </p>
      </>
    );
  }

  const { maxLength, maxPerRound } = RULES.questions;
  const length = graphemes(cleanText(text)).length;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void act({ type: "SUBMIT_QUESTION", text, pin: isPinned });
      }}
    >
      <label className="paper block">
        <span className="sr-only">คำถามของคุณ</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value.replace(/\n/g, " "))}
          rows={4}
          placeholder="เช่น ตอนนี้ได้กลิ่นอะไร"
          className="block w-full resize-none bg-transparent text-lg leading-8 outline-none placeholder:text-ink/45"
        />
      </label>
      <p className="flex justify-between gap-4 text-sm text-mist">
        <span>ห้ามถามแบบใช่หรือไม่ มีตัวเลือก หรือถามชื่อ</span>
        <span className={`tabular-nums ${length > maxLength ? "font-semibold text-blood" : ""}`}>
          {length}/{maxLength}
        </span>
      </p>
      {me.private.role === "GIFTED" && (
        <label className="flex min-h-12 items-center gap-3 rounded-md border border-seam bg-slab/85 px-4">
          <input
            type="checkbox"
            checked={isPinned}
            onChange={(event) => setPinned(event.target.checked)}
            className="size-5 accent-lamp"
          />
          <Pin className="size-4 text-lamp" aria-hidden /> ปักหมุด ข้อนี้ถูกเลือกแน่นอน
        </label>
      )}
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={length === 0 || length > maxLength || isSending}>
        ส่งคำถาม
      </Button>
      <p className="text-center text-sm text-mist">
        ส่งแล้วแก้ไม่ได้ ถ้ามีเกิน {maxPerRound} ข้อ ระบบสุ่มเลือก
      </p>
    </form>
  );
}

export function Review() {
  const { game } = useGame();
  const { act, error } = useAction();
  const isChild = game.me.private.role === "LOST_CHILD";
  if (game.questions.length === 0) return <Notice>รอบนี้ไม่มีคำถามเหลืออยู่</Notice>;
  return (
    <>
      <ul className="grid gap-4">
        {game.questions.map((question) => (
          <li key={question.id} className="grid gap-1">
            <p className="paper text-lg">{question.text}</p>
            {isChild && (
              <div className="text-right">
                <ConfirmButton
                  label="ข้อนี้ผิดกฎ"
                  confirmLabel="ยืนยันปฏิเสธ"
                  onConfirm={() => void act({ type: "REJECT_QUESTION", questionId: question.id })}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

type ChildView = Extract<RolePrivateView, { role: "LOST_CHILD" }>;

const JAM_NOTICES = {
  OPPOSITE: "ถูกป่วน! รอบนี้ต้องใบ้ให้ตรงข้ามกับความจริงทุกข้อ",
  REPLACE: "ถูกป่วน! วิญญาณร้ายเขียนคำใบ้แทนคุณไปแล้ว",
};

function JamNotice({ mode }: { mode: JamMode }) {
  return (
    <p role="alert" className="glitch rounded-md border border-blood bg-blood/15 px-4 py-3 text-[#ffd0ca]">
      {JAM_NOTICES[mode]}
    </p>
  );
}

export function Answer() {
  const { game } = useGame();
  const mine = game.me.private;
  if (mine.role === "LOST_CHILD") return <ChildAnswer mine={mine} />;
  return (
    <>
      <Static>{game.questions.length > 0 ? "มีเสียงแทรกเข้ามาในวิทยุ" : "ไม่มีคำถาม มีแต่เสียงซ่า"}</Static>
      <QuestionList />
    </>
  );
}

function ChildAnswer({ mine }: { mine: ChildView }) {
  const { game } = useGame();
  const { act, error, isSending } = useAction();
  const isReplaced = mine.jam === "REPLACE";
  const rows = isReplaced
    ? []
    : game.questions.map((q) => ({ id: q.id, title: q.text, wordCount: q.wordCount ?? 1 }));
  return (
    <>
      {mine.jam && <JamNotice mode={mine.jam} />}
      <PeekButton className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-seam bg-slab/85 px-4 font-semibold">
        กดค้างดูความจริง
      </PeekButton>
      <HintForm
        rows={rows}
        saved={{ hints: mine.draftHints, whisper: mine.draftWhisper ?? "" }}
        hasWhisper
        canBePartial
        autoSend
        submitLabel={isReplaced ? "ส่งคำกระซิบ" : "ส่งคำใบ้"}
        sentLabel="ส่งแล้ว"
        note={
          isReplaced
            ? "ส่งแล้วรออีกสักครู่ เพื่อนจะได้ไม่รู้ว่ารอบนี้ถูกป่วน"
            : "ส่งแล้วไปช่วงอภิปรายทันที แก้ไม่ได้"
        }
        onSubmit={(hints, whisper) => act({ type: "SUBMIT_HINTS", hints, whisper })}
        error={error}
        isSending={isSending}
      />
    </>
  );
}

export function TraceHint() {
  const { game } = useGame();
  const { act, error, isSending } = useAction();
  const mine = game.me.private;
  if (mine.role !== "LOST_CHILD") return <Static>มีรอยขีดเขียนค่อย ๆ โผล่ขึ้นบนผนัง</Static>;
  return (
    <>
      {mine.jam && <JamNotice mode={mine.jam} />}
      <PeekButton className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-seam bg-slab/85 px-4 font-semibold">
        กดค้างดูความจริง
      </PeekButton>
      {mine.jam !== "REPLACE" && (
        <HintForm
          rows={[{ id: "trace", title: "ร่องรอยที่อยากทิ้งไว้", wordCount: RULES.hints.traceWords }]}
          saved={{ hints: mine.draftHints, whisper: "" }}
          autoSend
          submitLabel="ทิ้งร่องรอย"
          sentLabel="ส่งแล้ว"
          note="ส่งแล้วไปต่อทันที แก้ไม่ได้"
          onSubmit={(hints) => act({ type: "SUBMIT_HINTS", hints })}
          error={error}
          isSending={isSending}
        />
      )}
    </>
  );
}

const DOG_SIGNALS: Record<DogSignal, (dog: string, target: string | null) => string> = {
  BARK: (dog, target) => (target ? `${dog} เห่าใส่ ${target}` : `${dog} เห่า`),
  HOWL: (dog, target) => (target ? `${dog} หอนใส่ ${target}` : `${dog} หอน`),
  SIT: (dog, target) => `${dog} ไปนั่งข้าง ${target}`,
};

export function Discuss() {
  const { game, nameOf } = useGame();
  const round = game.history.at(-1);
  const signal = game.dogSignal;
  if (!round) return null;
  return (
    <>
      {round.kidnapped.length > 0 && (
        <Notice tone="danger">
          เมื่อคืน <strong>{round.kidnapped.map(nameOf).join(" กับ ")}</strong> ถูกลักไป
        </Notice>
      )}
      {round.rescued.length > 0 && (
        <Notice>
          <strong className="text-bone">{round.rescued.map(nameOf).join(" กับ ")}</strong> ถูกช่วยกลับมาแล้ว
        </Notice>
      )}
      {signal && (
        <p key={signal.seq} role="status" className="emerge haunt text-center text-3xl text-lamp">
          {DOG_SIGNALS[signal.signal](nameOf(signal.playerId), signal.target && nameOf(signal.target))}
        </p>
      )}
      <section aria-label="คำใบ้รอบนี้" className="radio rounded-lg px-5 py-6">
        <RoundTranscript round={round} />
      </section>
      <p className="text-sm text-mist">ขีด _ คือตัวอักษรที่หายไป</p>
      {game.me.private.role === "DOG" && <DogControls />}
      <PeekButton className="flex min-h-14 items-center justify-center gap-2 rounded-md border border-dashed border-seam bg-slab/85 px-4 font-semibold">
        บันทึกลับ (กดค้าง)
      </PeekButton>
      <DoneTalking />
    </>
  );
}

function DoneTalking() {
  const { room, game, send } = useGame();
  const [error, setError] = useState<string | null>(null);
  if (!room.ready) return null;
  const { isMe, count, total } = room.ready;
  const toggle = async () =>
    setError((await send("ready", { phaseId: game.phaseId, isReady: !isMe })).error);
  return (
    <div className="grid gap-1.5">
      <ErrorText>{error}</ErrorText>
      <Button tone={isMe ? "plain" : "lamp"} aria-pressed={isMe} onClick={toggle}>
        {isMe ? "ขอคุยต่อ" : "คุยจบแล้ว ไปต่อ"}
      </Button>
      <p role="status" className="text-center text-sm text-mist">
        พร้อมแล้ว {count} จาก {total} คน ครบเมื่อไรไปต่อทันที
      </p>
    </div>
  );
}

function DogControls() {
  const { game } = useGame();
  const { act, error, isSending } = useAction();
  const [target, setTarget] = useState("");
  const others = game.players.filter((p) => p.id !== game.me.id);
  const signal = (type: DogSignal) => act({ type: "DOG_SIGNAL", signal: type, target: target || undefined });
  return (
    <section className="grid gap-3 rounded-lg border border-seam bg-slab/85 p-4">
      <label className="grid gap-1 text-sm text-mist">
        หันไปทางใคร
        <select
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          className="min-h-12 rounded-md border border-seam bg-pitch px-3 text-bone"
        >
          <option value="">ไม่เจาะจง</option>
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-3 gap-2">
        <Button tone="plain" className="px-2" disabled={isSending} onClick={() => signal("BARK")}>
          เห่า
        </Button>
        <Button tone="plain" className="px-2" disabled={isSending} onClick={() => signal("HOWL")}>
          หอน
        </Button>
        <Button tone="plain" className="px-1! whitespace-nowrap" disabled={isSending || target === ""} onClick={() => signal("SIT")}>
          นั่งข้าง
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
