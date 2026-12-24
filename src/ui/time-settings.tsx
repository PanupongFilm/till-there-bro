"use client";

import { ChevronRight, Minus, Plus, Timer } from "lucide-react";
import { useState } from "react";
import { RULES, TIMER_LIMITS, TIMER_PRESETS, type TimerPreset } from "@/game/config";
import { estimateMinutes, findPreset } from "@/game/timers";
import type { Timers } from "@/game/types";
import { TIMER_NAMES, TIMER_PRESET_NAMES, formatTime } from "./copy";
import { Button, ErrorText } from "./parts";
import { Sheet } from "./sheet";
import type { SendResult } from "./use-room";

type Props = {
  timers: Timers;
  isHost: boolean;
  send: (path: string, body?: unknown) => Promise<SendResult>;
};

const GROUPS: { title: string; keys: (keyof Timers)[] }[] = [
  { title: "เริ่มเกม", keys: ["roleReveal"] },
  {
    title: `ทุกรอบ เล่น ${RULES.rounds} รอบ`,
    keys: ["question", "review", "night", "answer", "discuss"],
  },
  { title: "ท้ายเกม", keys: ["vote"] },
];

/** Lobby row. Everyone sees the times, and the host can change them. */
export function TimeSettings({ timers, isHost, send }: Props) {
  const [isOpen, setOpen] = useState(false);
  const preset = findPreset(timers);
  const summary = (
    <>
      <Timer className="size-6 shrink-0 text-lamp" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          เวลาเล่น: {preset ? TIMER_PRESET_NAMES[preset] : "ตั้งเอง"}
        </span>
        <span className="block text-sm text-mist">ประมาณ {estimateMinutes(timers)} นาทีต่อเกม</span>
      </span>
    </>
  );
  const row = "mt-3 flex min-h-14 w-full items-center gap-3 rounded-md border border-seam px-3 py-2 text-left";
  if (!isHost) return <div className={row}>{summary}</div>;
  return (
    <>
      <button type="button" className={`${row} bg-slab active:bg-slab-lit`} onClick={() => setOpen(true)}>
        {summary}
        <span className="flex items-center text-mist">
          ปรับ <ChevronRight className="size-5" aria-hidden />
        </span>
      </button>
      {isOpen && (
        <Sheet title="เวลาเล่น" onClose={() => setOpen(false)}>
          <TimeForm saved={timers} send={send} onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  );
}

function TimeForm({ saved, send, onDone }: { saved: Timers; send: Props["send"]; onDone: () => void }) {
  const [timers, setTimers] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const preset = findPreset(timers);

  async function save() {
    setSaving(true);
    const { error: problem } = await send("timers", timers);
    setSaving(false);
    setError(problem);
    if (!problem) onDone();
  }

  return (
    <div className="grid gap-4">
      <div role="group" aria-label="ชุดเวลา" className="grid grid-cols-3 gap-2">
        {(Object.keys(TIMER_PRESETS) as TimerPreset[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={preset === name}
            onClick={() => setTimers(TIMER_PRESETS[name])}
            className="min-h-14 rounded-md border border-seam bg-slab py-1.5 text-center active:bg-slab-lit aria-pressed:border-lamp aria-pressed:text-lamp"
          >
            <span className="block font-semibold">{TIMER_PRESET_NAMES[name]}</span>
            <span className="block text-sm text-mist">{estimateMinutes(TIMER_PRESETS[name])} นาที</span>
          </button>
        ))}
      </div>
      {GROUPS.map(({ title, keys }) => (
        <section key={title}>
          <h3 className="text-sm text-mist">{title}</h3>
          <ul className="divide-y divide-seam/60 border-y border-seam/60">
            {keys.map((key) => (
              <Stepper
                key={key}
                name={key}
                value={timers[key]}
                onChange={(value) => setTimers({ ...timers, [key]: value })}
              />
            ))}
          </ul>
        </section>
      ))}
      <p className="text-sm text-mist">
        ช่วงวิญญาณเด็กใบ้จบเมื่อส่งคำใบ้ ช่วงอภิปรายจบเมื่อทุกคนกด “คุยจบแล้ว” แต่ถ้าเลือกห้องผิดหรือโหวตเสมอ เกมจะยาวขึ้น
      </p>
      {/* Reaches over the padding of the sheet, so no row shows below the button. */}
      <div className="sticky -bottom-(--edge) -mx-5 -mb-(--edge) grid gap-2 border-t border-seam/60 bg-night px-5 pt-3 pb-(--edge) [--edge:max(1.5rem,env(safe-area-inset-bottom))]">
        <ErrorText>{error}</ErrorText>
        <Button disabled={isSaving} onClick={save}>
          ใช้เวลานี้ (ประมาณ {estimateMinutes(timers)} นาที)
        </Button>
      </div>
    </div>
  );
}

type StepperProps = { name: keyof Timers; value: number; onChange: (value: number) => void };

function Stepper({ name, value, onChange }: StepperProps) {
  const { min, max, step } = TIMER_LIMITS[name];
  const button =
    "grid size-11 place-items-center rounded-md border border-seam bg-slab active:bg-slab-lit disabled:opacity-40";
  return (
    <li className="flex items-center gap-1 py-1.5">
      <span className="min-w-0 flex-1 font-semibold">{TIMER_NAMES[name]}</span>
      <button
        type="button"
        aria-label={`ลดเวลา${TIMER_NAMES[name]}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className={button}
      >
        <Minus className="size-5" aria-hidden />
      </button>
      <output className="w-16 text-center text-lg font-semibold text-lamp tabular-nums">{formatTime(value)}</output>
      <button
        type="button"
        aria-label={`เพิ่มเวลา${TIMER_NAMES[name]}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className={button}
      >
        <Plus className="size-5" aria-hidden />
      </button>
    </li>
  );
}
