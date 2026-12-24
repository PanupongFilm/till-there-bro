"use client";

import { type LucideIcon, ImageOff } from "lucide-react";
import Image from "next/image";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { ROOM_NAMES } from "@/game/config";
import type { PlayerStatus, RoomId } from "@/game/types";

export type Mood = "corridor" | "night" | "signal" | "verdict";

/** Fixed scenery behind the content. */
export function Building({ mood = "corridor" }: { mood?: Mood }) {
  return (
    <div className="building" data-mood={mood} aria-hidden>
      {mood === "night" && (
        <>
          <span className="eyes" style={{ top: "24%", left: "80%" }}><i /><i /></span>
          <span className="eyes" style={{ top: "72%", left: "12%", animationDelay: "-7s" }}><i /><i /></span>
          <span className="eyes" style={{ top: "83%", left: "60%", animationDelay: "-3.5s" }}><i /><i /></span>
        </>
      )}
      <div className="fog" />
    </div>
  );
}

type ButtonProps = ComponentProps<"button"> & { tone?: "lamp" | "plain" | "danger" };

const TONES = {
  lamp: "bg-lamp text-pitch active:bg-[#d98f22] disabled:bg-slab-lit disabled:text-mist",
  plain: "border border-seam bg-slab text-bone active:bg-slab-lit disabled:text-mist/70",
  danger: "border border-blood/60 bg-blood/15 text-[#ffb4ab] active:bg-blood/30",
};

export function Button({ tone = "lamp", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 py-2.5 font-semibold ${TONES[tone]} ${className}`}
    />
  );
}

export function Notice({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "danger" }) {
  const colors =
    tone === "danger" ? "border-blood bg-blood/15 text-[#ffd0ca]" : "border-seam bg-slab/80 text-mist";
  return <p className={`rounded-md border px-4 py-3 ${colors}`}>{children}</p>;
}

/** Always present, so screen readers announce errors as they appear. */
export function ErrorText({ children }: { children: string | null }) {
  return (
    <p role="alert" className={children ? "text-[#ffa79d]" : "sr-only"}>
      {children}
    </p>
  );
}

type ArtProps = {
  file: string;
  alt: string;
  icon?: LucideIcon;
  /** Drawn instead of the icon while the file is missing. */
  standIn?: ReactNode;
  className?: string;
  priority?: boolean;
};

/** A picture from public/art, or an icon until the file exists. */
export function Art({ file, alt, icon: Icon = ImageOff, standIn, className = "", priority }: ArtProps) {
  const [isMissing, setMissing] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The error event may have fired before React was listening.
    const element = image.current;
    if (element?.complete && element.naturalWidth === 0) queueMicrotask(() => setMissing(true));
  }, []);
  return (
    <span className={`art ${className}`}>
      {isMissing ? (
        <span
          role="img"
          aria-label={alt}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-mist/70"
        >
          {standIn ?? <Icon className="size-1/4 max-h-20 max-w-20 min-h-5 min-w-5" strokeWidth={1.2} />}
          {process.env.NODE_ENV === "development" && (
            <span className="absolute top-1 left-2 text-[10px] opacity-70">{file}</span>
          )}
        </span>
      ) : (
        <Image
          ref={image}
          src={`/art/${file}`}
          alt={alt}
          fill
          unoptimized
          priority={priority}
          draggable={false}
          onError={() => setMissing(true)}
        />
      )}
    </span>
  );
}

const AVATAR_COLORS = ["#7fb6a6", "#d9a05b", "#8fa8d6", "#c98ba0", "#a9b665", "#b595d1", "#d6857a", "#6fb3c4"];

/** First letter on a colour. Never a role picture, which would give the role away. */
export function Avatar({ name, index, size = "size-10" }: { name: string; index: number; size?: string }) {
  // Skip a leading vowel, which looks odd without its consonant.
  const letter = Array.from(name.replace(/^[เแโใไ]/, ""))[0] ?? "?";
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-pitch ${size}`}
      style={{ background: AVATAR_COLORS[index % AVATAR_COLORS.length] }}
    >
      {letter}
    </span>
  );
}

export const STATUS_LABELS: Record<PlayerStatus, string | null> = {
  ACTIVE: null,
  KIDNAPPED: "ถูกลัก",
  ELIMINATED: "ออกจากเกม",
  SEALED: "เคยถูกผนึก",
};

type Choice = { id: string; label: string; note?: string | null; isDisabled?: boolean };

/** Tappable list of players. Selection shows as a mark, not only as a colour. */
export function PlayerChoices({
  choices,
  order,
  selected,
  onPick,
  mark = "เลือก",
}: {
  choices: Choice[];
  /** Everyone's ids in seating order, which keeps avatar colours stable. */
  order: string[];
  selected: string[];
  onPick: (id: string) => void;
  mark?: string;
}) {
  return (
    <ul className="grid gap-2">
      {choices.map(({ id, label, note, isDisabled }) => {
        const isOn = selected.includes(id);
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={isOn}
              disabled={isDisabled}
              onClick={() => onPick(id)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-md border px-3 py-2 text-left disabled:opacity-45 ${
                isOn ? "border-lamp bg-lamp/15" : "border-seam bg-slab/85 active:bg-slab-lit"
              }`}
            >
              <Avatar name={label} index={order.indexOf(id)} size="size-9" />
              <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
              {note && <span className="text-sm text-mist">{note}</span>}
              {isOn && <span className="rounded bg-lamp px-2 py-0.5 text-sm font-semibold text-pitch">{mark}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function roomName(id: string): string {
  return ROOM_NAMES[id as RoomId] ?? id;
}
