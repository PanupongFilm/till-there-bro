"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { RULES } from "@/game/config";
import type { Ticket } from "@/server/service";
import { request } from "./api";
import { GAME_TAGLINE, GAME_TITLE } from "./copy";
import { Building, Button, ErrorText } from "./parts";
import { School } from "./school";
import { rememberName, saveSession, useRememberedName } from "./session";

export const FIELD =
  "min-h-12 w-full rounded-md border border-seam bg-pitch/70 px-4 text-bone placeholder:text-mist/60 focus:border-lamp focus:outline-none";

export function Home({ devTools }: { devTools: boolean }) {
  const router = useRouter();
  const remembered = useRememberedName();
  const [typedName, setTypedName] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const name = typedName ?? remembered;

  async function enter(path: string) {
    if (name.trim() === "") return setError("ตั้งชื่อเล่นก่อน");
    setBusy(true);
    const reply = await request<Ticket>(path, { body: { name } });
    if (!reply.ok) {
      setBusy(false);
      return setError(reply.message);
    }
    rememberName(name.trim());
    saveSession(reply.code, reply.token, devTools);
    router.push(`/r/${reply.code}`);
  }

  function join(event: FormEvent) {
    event.preventDefault();
    if (code.length !== RULES.room.codeLength) return setError("รหัสห้องมี 5 ตัว");
    void enter(`/${code}/join`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col">
      <Building />
      <div className="px-6 pt-[max(2rem,env(safe-area-inset-top))]">
        <h1 className="haunt apparition w-fit text-[clamp(2.7rem,14.5vw,4rem)] text-bone" data-text={GAME_TITLE}>
          {GAME_TITLE}
        </h1>
        <p className="mt-1 max-w-[30ch] text-mist">{GAME_TAGLINE}</p>
      </div>
      <div className="mt-auto -mb-2">
        <School />
      </div>
      <div className="relative grid gap-3 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <label className="grid gap-1">
          <span className="text-sm text-mist">ชื่อเล่นที่เพื่อนเรียก</span>
          <input
            className={FIELD}
            value={name}
            onChange={(event) => setTypedName(event.target.value)}
            maxLength={40}
            autoComplete="nickname"
            enterKeyHint="done"
          />
        </label>
        <Button disabled={isBusy} onClick={() => enter("")}>
          สร้างห้องใหม่
        </Button>
        <form onSubmit={join} className="flex gap-2">
          <input
            className={`${FIELD} flex-1 uppercase`}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, RULES.room.codeLength))
            }
            placeholder="มีรหัสห้องแล้ว"
            aria-label="รหัสห้อง 5 ตัว"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button tone="plain" type="submit" disabled={isBusy}>
            เข้าห้อง
          </Button>
        </form>
        <ErrorText>{error}</ErrorText>
      </div>
    </main>
  );
}
