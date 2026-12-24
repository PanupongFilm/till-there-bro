"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { RULES } from "@/game/config";
import { forbiddenNameCheck } from "@/game/rules";
import { cleanText, graphemes } from "@/game/text";
import type { AnswerView, RoundView } from "@/game/types";
import { useGame } from "./game-context";
import { useDraft } from "./hooks";
import { Button, ErrorText } from "./parts";
import { RULE_OF_WORDS } from "./secret";

/** One received hint. Missing letters stay as gaps for everyone to fill in. */
export function HintWords({ answer, size = "text-3xl" }: { answer: AnswerView; size?: string }) {
  if (!answer.words) return <p className="text-mist">ไม่มีสัญญาณ</p>;
  return (
    <p className={`flex flex-wrap gap-x-5 gap-y-1 font-semibold ${size}`}>
      {answer.words.map((word, i) => (
        <span key={i} className="break-all">
          {word}
        </span>
      ))}
    </p>
  );
}

export function RoundTranscript({ round, size }: { round: RoundView; size?: string }) {
  if (!round.answers) return <p className="text-mist">คุณไม่ได้อยู่ฟังคำใบ้รอบนี้</p>;
  if (round.questions.length === 0) return <p className="text-mist">รอบนี้ไม่มีคำถาม มีแต่เสียงซ่า</p>;
  return (
    <ol className="grid gap-5">
      {round.questions.map((question, i) => (
        <li key={question.id}>
          <p className="mb-1 text-mist">{question.text}</p>
          <HintWords answer={round.answers![i]} size={size} />
        </li>
      ))}
    </ol>
  );
}

type Row = { id: string; title: string; wordCount: number };

type HintFormProps = {
  rows: Row[];
  /** What the server already has, for someone returning on another phone. */
  saved?: { hints: string[][]; whisper: string };
  hasWhisper?: boolean;
  /** Lets some fields stay empty, after asking once. Empty rows show up as "no signal". */
  canBePartial?: boolean;
  submitLabel: string;
  sentLabel?: string;
  /** What happens after sending. */
  note?: string;
  onSubmit: (hints: string[][], whisper: string) => Promise<boolean>;
  error: string | null;
  isSending: boolean;
  /** Sends whatever is valid just before time runs out. */
  autoSend?: boolean;
};

const NOTHING_SAVED = { hints: [], whisper: "" };

export function HintForm({
  rows,
  saved = NOTHING_SAVED,
  hasWhisper = false,
  canBePartial = false,
  submitLabel,
  sentLabel,
  note,
  onSubmit,
  error,
  isSending,
  autoSend = false,
}: HintFormProps) {
  const { game, clockOffset, draftKey } = useGame();
  const [words, setWords] = useDraft<string[][]>(
    draftKey("words"),
    rows.map((row, r) => Array.from({ length: row.wordCount }, (_, w) => saved.hints[r]?.[w] ?? "")),
  );
  const [whisper, setWhisper] = useDraft(draftKey("whisper"), saved.whisper);
  const [sent, setSent] = useDraft(draftKey("sent"), "");
  const [problem, setProblem] = useState<string | null>(null);
  /** The entries for which leaving some empty was pointed out. */
  const [warned, setWarned] = useState("");

  const isForbidden = forbiddenNameCheck(game.players);
  const checkRow = (row: string[]): string | null => {
    const cleaned = row.map(cleanText);
    if (cleaned.some((word) => word === "")) return "ยังกรอกไม่ครบทุกช่อง";
    const tooLong = cleaned.some((word) => graphemes(word).length > RULES.hints.maxGraphemesPerWord);
    if (tooLong || cleaned.some((word) => /\s/.test(word))) return RULE_OF_WORDS;
    return isForbidden(cleaned) ? "ห้ามใช้ชื่อผู้เล่นหรือชื่อห้อง" : null;
  };

  const snapshot = JSON.stringify([words, whisper]);
  const isSent = sent === snapshot;
  const blankRows = words.filter((row) => row.every((word) => cleanText(word) === "")).length;
  const blanks = [
    blankRows > 0 && `คำใบ้ ${blankRows} ข้อ`,
    hasWhisper && cleanText(whisper) === "" && "คำกระซิบ",
  ].filter((text) => text !== false);
  const isWarned = warned === snapshot && !isSent;

  async function submit(hints: string[][], secret: string) {
    if (await onSubmit(hints, secret)) setSent(snapshot);
  }

  function submitAll() {
    const problems = words.map((row) => {
      const isBlank = row.every((word) => cleanText(word) === "");
      return canBePartial && isBlank ? null : checkRow(row);
    });
    if (cleanText(whisper) !== "") problems.push(checkRow([whisper]));
    const first = problems.find((text) => text !== null) ?? null;
    setProblem(first);
    if (first) return;
    if (canBePartial && blanks.length > 0 && !isWarned) return setWarned(snapshot);
    void submit(
      words.map((row) => (row.every((word) => cleanText(word) === "") ? [] : row)),
      whisper,
    );
  }

  const sendWhatIsReady = useEffectEvent(() => {
    if (isSent || isSending) return;
    const hints = words.map((row) => (checkRow(row) === null ? row : []));
    if (!canBePartial && hints.some((row) => row.length === 0)) return;
    const secret = whisper !== "" && checkRow([whisper]) === null ? whisper : "";
    if (hints.every((row) => row.length === 0) && secret === "") return;
    void submit(hints, secret);
  });
  useEffect(() => {
    if (!autoSend || !game.phaseEndsAt) return;
    const wait = game.phaseEndsAt - (Date.now() + clockOffset) - 2500;
    if (wait <= 0) return;
    const timer = setTimeout(sendWhatIsReady, wait);
    return () => clearTimeout(timer);
  }, [autoSend, game.phaseEndsAt, clockOffset]);

  const field =
    "min-h-12 w-full min-w-0 rounded-md border border-spirit/40 bg-pitch/70 px-3 text-lg text-spirit placeholder:text-mist/50 focus:border-spirit focus:outline-none";

  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submitAll();
      }}
      onKeyDown={(event) => {
        // Sending is final, so Enter on a phone keyboard only moves on.
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        const fields = [...event.currentTarget.querySelectorAll("input")];
        const next = fields[fields.indexOf(event.target) + 1];
        if (next) next.focus();
        else event.target.blur();
      }}
    >
      {rows.map((row, r) => (
        <fieldset key={row.id} className="grid gap-2">
          <legend className="mb-2">
            <span className="font-semibold">{row.title}</span>
            <span className="text-mist"> ({row.wordCount} คำ)</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {words[r]?.map((word, w) => (
              <input
                key={w}
                className={field}
                value={word}
                aria-label={`${row.title} คำที่ ${w + 1}`}
                placeholder={`คำที่ ${w + 1}`}
                maxLength={60}
                autoComplete="off"
                enterKeyHint="next"
                onChange={(event) =>
                  setWords(
                    words.map((old, i) =>
                      i === r ? old.map((text, j) => (j === w ? event.target.value.replace(/\s/g, "") : text)) : old,
                    ),
                  )
                }
              />
            ))}
          </div>
        </fieldset>
      ))}
      {hasWhisper && (
        <label className="grid gap-2">
          <span>
            <span className="font-semibold">กระซิบถึงเด็กมีของ</span>
            <span className="text-mist"> (1 คำ เห็นเต็มคำคนเดียว)</span>
          </span>
          <input
            className={field}
            value={whisper}
            placeholder="คำกระซิบ"
            maxLength={60}
            autoComplete="off"
            onChange={(event) => setWhisper(event.target.value.replace(/\s/g, ""))}
          />
        </label>
      )}
      <p className="text-sm text-mist">{RULE_OF_WORDS}</p>
      <ErrorText>{problem ?? error ?? (isWarned ? `ยังไม่ได้ใส่${blanks.join(" และ")}` : null)}</ErrorText>
      <div className="grid gap-1.5">
        <Button type="submit" disabled={isSending || isSent}>
          {isSent && sentLabel ? sentLabel : isWarned ? "กดอีกครั้งเพื่อส่งเลย" : submitLabel}
        </Button>
        {note && <p className="text-center text-sm text-mist">{note}</p>}
      </div>
    </form>
  );
}
