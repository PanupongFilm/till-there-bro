"use client";

import { RULES } from "@/game/config";
import type { ActionBody, LegalAction, PlayerId } from "@/game/types";
import { getLegalActions } from "@/game/view";
import { useAction, useGame } from "../game-context";
import { HintForm } from "../hints";
import { useDraft } from "../hooks";
import { Button, ErrorText, Notice, PlayerChoices } from "../parts";
import { QuestionList } from "../question-list";

type Option = {
  id: string;
  title: string;
  note: string;
  /** Players to choose from, and exactly or at most how many. */
  targets?: PlayerId[];
  min?: number;
  max?: number;
  /** Missing when the option does nothing. */
  toAction?: (targets: PlayerId[]) => ActionBody;
};

/** Turns what the player may do into cards that look alike for every role. */
function optionsFrom(actions: LegalAction[], everyone: PlayerId[]): Option[] {
  const options = actions.flatMap((action): Option[] => {
    switch (action.type) {
      case "KIDNAP":
        return [
          {
            id: "KIDNAP",
            title: "ลักพาตัว",
            note: action.maxTargets > 1 ? `ไม่เกิน ${action.maxTargets} คน ใช้ได้ครั้งเดียวทั้งเกม` : "ใช้ได้ครั้งเดียวทั้งเกม",
            targets: action.targets,
            min: 1,
            max: action.maxTargets,
            toAction: (targets) => ({ type: "KIDNAP", targets }),
          },
        ];
      case "JAM":
        if (action.wordCounts.length === 0) return [];
        return [
          {
            id: "OPPOSITE",
            title: "ป่วนให้กลับความหมาย",
            note: "เด็กต้องใบ้ตรงข้ามกับความจริง",
            toAction: () => ({ type: "JAM", jam: { mode: "OPPOSITE" } }),
          },
          {
            id: "REPLACE",
            title: "ป่วนแล้วเขียนแทน",
            note: "คุณพิมพ์คำใบ้เอง ถ้าพิมพ์ไม่ทันจะเป็นกลับความหมาย",
            toAction: () => ({ type: "JAM", jam: { mode: "REPLACE", hints: [] } }),
          },
        ];
      case "RESCUE":
        return [
          {
            id: "RESCUE",
            title: "ช่วยเพื่อนกลับมา",
            note: "ใช้ได้ครั้งเดียวทั้งเกม",
            targets: action.targets,
            min: 1,
            max: 1,
            toAction: ([target]) => ({ type: "RESCUE", target }),
          },
        ];
      case "SNIFF":
        return [
          {
            id: "SNIFF",
            title: "ดมกลิ่น 2 คน",
            note: "รู้ว่ามีผีอยู่ในสองคนนี้ไหม",
            targets: action.targets,
            min: 2,
            max: 2,
            toAction: ([a, b]) => ({ type: "SNIFF", targets: [a, b] }),
          },
        ];
      default:
        return [];
    }
  });
  if (options.length === 0) {
    options.push({ id: "WATCH", title: "จับตาดู", note: "ไม่มีผลกับเกม", targets: everyone, min: 1, max: 2 });
  }
  return [...options, { id: "IDLE", title: "อยู่เฉย ๆ", note: "ไม่ทำอะไรคืนนี้" }];
}

export function Night() {
  const { game, order, nameOf, draftKey } = useGame();
  const { act, error, isSending } = useAction();
  const [choice, setChoice] = useDraft(draftKey("night"), { option: "", targets: [] as PlayerId[], isDone: false });
  const mine = game.me.private;

  if (mine.role === "LOST_CHILD") {
    return (
      <>
        <Notice>
          {game.phase === "NIGHT"
            ? "มีเสียงฝีเท้าอยู่หน้าห้อง ระหว่างนี้คิดไว้ก่อนว่าจะใบ้แต่ละข้อว่าอะไร"
            : "ระหว่างนี้คิดไว้ก่อนว่าจะทิ้งร่องรอย 1 คำว่าอะไร"}
        </Notice>
        <QuestionList />
      </>
    );
  }

  const legal = getLegalActions(game);
  const jam = mine.role === "GHOST" && mine.tonight?.type === "JAM" ? mine.tonight : null;
  if (jam?.mode === "REPLACE" && jam.hints === null) return <WriteAsChild />;

  const isServerDone =
    (mine.role === "GHOST" && mine.tonight !== null) ||
    (mine.role === "ATHLETE" && mine.rescueTonight !== null) ||
    (mine.role === "DOG" && mine.sniffTonight !== null);
  if (isServerDone || choice.isDone) {
    return (
      <>
        <Notice>เลือกแล้ว วางมือนิ่ง ๆ รอให้ทุกคนเลือกเสร็จ</Notice>
        <QuestionList />
        {!isServerDone && (
          <Button tone="plain" onClick={() => setChoice({ ...choice, isDone: false })}>
            เปลี่ยนใจ
          </Button>
        )}
      </>
    );
  }

  const others = game.players.filter((p) => p.id !== game.me.id && !p.isLostChild).map((p) => p.id);
  const options = optionsFrom(legal, others);
  const option = options.find((o) => o.id === choice.option);
  const targets = option?.targets ? choice.targets.filter((id) => option.targets!.includes(id)) : [];
  const isReady = option !== undefined && targets.length >= (option.min ?? 0);

  const toggle = (id: PlayerId) => {
    const next = targets.includes(id) ? targets.filter((t) => t !== id) : [...targets, id].slice(-(option?.max ?? 1));
    setChoice({ ...choice, targets: next });
  };
  const confirm = async () => {
    if (option?.toAction) await act(option.toAction(targets));
    else setChoice({ ...choice, isDone: true });
  };

  return (
    <>
      {legal.length === 0 && (
        <p className="text-mist">คืนนี้คุณไม่มีพลังให้ใช้ แตะเล่นให้เหมือนคนอื่น จะได้ไม่มีใครจับทางได้</p>
      )}
      <ul className="grid gap-2">
        {options.map(({ id, title, note }) => {
          const isOn = option?.id === id;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={isOn}
                onClick={() => setChoice({ option: id, targets: [], isDone: false })}
                className={`min-h-14 w-full rounded-md border px-4 py-2.5 text-left ${
                  isOn ? "border-lamp bg-lamp/15" : "border-seam bg-slab/85 active:bg-slab-lit"
                }`}
              >
                <span className="flex items-center justify-between gap-3 font-semibold">
                  {title}
                  {isOn && <span className="rounded bg-lamp px-2 py-0.5 text-sm text-pitch">เลือก</span>}
                </span>
                <span className="block text-sm text-mist">{note}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {option?.targets && (
        <PlayerChoices
          choices={option.targets.map((id) => ({ id, label: nameOf(id) }))}
          order={order}
          selected={targets}
          onPick={toggle}
        />
      )}
      <ErrorText>{error}</ErrorText>
      <Button disabled={!isReady || isSending} onClick={confirm}>
        ยืนยัน
      </Button>
      <QuestionList />
    </>
  );
}

/** The jam is already reserved, so running out of time still counts as one. */
function WriteAsChild() {
  const { game } = useGame();
  const { act, error, isSending } = useAction();
  const rows =
    game.phase === "TRACE_NIGHT"
      ? [{ id: "trace", title: "ร่องรอยปลอม", wordCount: RULES.hints.traceWords }]
      : game.questions.map((q) => ({ id: q.id, title: q.text, wordCount: q.wordCount ?? 1 }));
  return (
    <HintForm
      rows={rows}
      autoSend
      submitLabel="ส่งคำใบ้ปลอม"
      onSubmit={(hints) => act({ type: "JAM", jam: { mode: "REPLACE", hints } })}
      error={error}
      isSending={isSending}
    />
  );
}
