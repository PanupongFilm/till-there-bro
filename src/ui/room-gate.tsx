"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import type { Ticket } from "@/server/service";
import { request } from "./api";
import { DevPanel } from "./dev-panel";
import { GameProvider } from "./game-context";
import { GameShell } from "./game-shell";
import { FIELD } from "./home";
import { useWakeLock } from "./hooks";
import { Lobby } from "./lobby";
import { Building, Button, ErrorText, GatePage, Notice, preloadArt } from "./parts";
import { rememberName, saveSession, useRememberedName, useSession } from "./session";
import { useRoom } from "./use-room";

/** Decides between the join form and the room, based on the saved token. */
export function RoomGate({ code, devTools }: { code: string; devTools: boolean }) {
  const token = useSession(code, devTools);
  const [notice, setNotice] = useState<string | null>(null);
  if (token === undefined) return <Waiting />;
  if (token === null) return <JoinForm code={code} devTools={devTools} notice={notice} />;
  return (
    <Room
      key={token}
      code={code}
      token={token}
      devTools={devTools}
      onLeave={(message) => {
        setNotice(message);
        saveSession(code, null, devTools);
      }}
    />
  );
}

function Waiting() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <Building />
      <p className="text-mist">กำลังเปิดประตู</p>
    </main>
  );
}

function JoinForm({ code, devTools, notice }: { code: string; devTools: boolean; notice: string | null }) {
  const remembered = useRememberedName();
  const [typedName, setTypedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const name = typedName ?? remembered;

  async function join(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === "") return setError("ตั้งชื่อเล่นก่อน");
    setBusy(true);
    const reply = await request<Ticket>(`/${code}/join`, { body: { name } });
    setBusy(false);
    if (!reply.ok) return setError(reply.message);
    rememberName(name.trim());
    saveSession(code, reply.token, devTools);
  }

  return (
    <GatePage
      heading={
        <>
          <p className="text-bone/85">เพื่อนเรียกคุณไปที่ห้อง</p>
          <h1 className="text-5xl font-semibold tracking-widest text-lamp">{code}</h1>
        </>
      }
    >
      {notice && <Notice>{notice}</Notice>}
      <form onSubmit={join} className="grid gap-3">
        <label className="grid gap-1">
          <span className="text-sm text-mist">ชื่อเล่นที่เพื่อนเรียก</span>
          <input
            className={FIELD}
            value={name}
            onChange={(event) => setTypedName(event.target.value)}
            maxLength={40}
            autoComplete="nickname"
          />
        </label>
        <Button type="submit" disabled={isBusy}>
          เข้าห้อง
        </Button>
        <ErrorText>{error}</ErrorText>
      </form>
      <Link href="/" className="w-fit py-2 text-mist underline underline-offset-4">
        กลับหน้าแรก
      </Link>
    </GatePage>
  );
}

type RoomProps = {
  code: string;
  token: string;
  devTools: boolean;
  onLeave: (message: string | null) => void;
};

function Room({ code, token, devTools, onLeave }: RoomProps) {
  const { view, clockOffset, isReconnecting, ended, send } = useRoom(code, token);
  useWakeLock(view !== null);
  useEffect(preloadArt, []);

  if (ended) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-6">
        <Building mood="night" />
        <h1 className="haunt text-4xl">ไม่มีใครอยู่ตรงนี้</h1>
        <p className="text-mist">{ended.message}</p>
        {ended.code === "UNKNOWN_PLAYER" && (
          <Button onClick={() => onLeave("ใส่ชื่อเพื่อเข้าห้องอีกครั้ง")}>เข้าห้องใหม่</Button>
        )}
        <Link href="/" className="w-fit py-2 text-mist underline underline-offset-4">
          กลับหน้าแรก
        </Link>
      </main>
    );
  }
  if (!view) return <Waiting />;

  return (
    <>
      {isReconnecting && (
        <p
          role="status"
          className="fixed inset-x-5 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm rounded-md bg-blood px-4 py-2 text-center font-semibold text-pitch"
        >
          สัญญาณหาย กำลังเชื่อมต่อใหม่
        </p>
      )}
      {view.game ? (
        <GameProvider room={view} game={view.game} clockOffset={clockOffset} send={send}>
          <GameShell />
        </GameProvider>
      ) : (
        <Lobby room={view} send={send} onLeave={() => onLeave(null)} />
      )}
      {devTools && <DevPanel room={view} token={token} send={send} />}
    </>
  );
}
