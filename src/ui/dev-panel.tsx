"use client";

import { useState } from "react";
import { ROLES as ROLE_IDS } from "@/game/config";
import type { RoomView } from "@/server/room";
import { request } from "./api";
import { ROLES } from "./copy";
import { FIELD } from "./home";
import { Button, ErrorText } from "./parts";
import { Sheet } from "./sheet";
import type { SendResult } from "./use-room";

type Props = {
  room: RoomView;
  token: string;
  send: (path: string, body?: unknown) => Promise<SendResult>;
};

/** Only rendered when the server runs with DEV_TOOLS=1. */
export function DevPanel({ room, token, send }: Props) {
  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const [seed, setSeed] = useState("");
  const [state, setState] = useState<string | null>(null);

  const run = async (command: object, keepOpen = false) => {
    const result = await send("dev", command);
    setError(result.error);
    if (!result.error && !keepOpen) setOpen(false);
  };
  const loadState = async () => {
    const reply = await request<{ state: unknown }>(`/${room.code}/dev`, { token, body: { type: "STATE" } });
    if (reply.ok) setState(JSON.stringify(reply.state, null, 1));
    else setError(reply.message);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed top-1/2 right-0 z-30 rounded-l-md bg-spirit px-1.5 py-3 text-xs font-semibold text-pitch [writing-mode:vertical-rl]"
      >
        DEV
      </button>
      {isOpen && (
        <Sheet title="เครื่องมือ Dev" onClose={() => setOpen(false)}>
          <div className="grid gap-4">
            <ErrorText>{error}</ErrorText>
            {!room.game && (
              <>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 6, 7, 8].map((total) => (
                    <Button key={total} tone="plain" className="px-1" onClick={() => run({ type: "ADD_BOTS", total }, true)}>
                      ครบ {total}
                    </Button>
                  ))}
                </div>
                <label className="grid gap-1 text-sm text-mist">
                  บทของฉัน
                  <select className={FIELD} value={role} onChange={(event) => setRole(event.target.value)}>
                    <option value="">สุ่ม</option>
                    {ROLE_IDS.map((id) => (
                      <option key={id} value={id}>
                        {ROLES[id].name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm text-mist">
                  Seed (เว้นว่างได้)
                  <input className={FIELD} value={seed} onChange={(event) => setSeed(event.target.value)} />
                </label>
                <Button onClick={() => run({ type: "START", role: role || undefined, seed: seed || undefined })}>
                  เริ่มเกม ({room.members.length} คน)
                </Button>
              </>
            )}
            {room.game && (
              <>
                <Button onClick={() => run({ type: "SKIP_PHASE" })}>ข้ามช่วงนี้</Button>
                <Button tone="plain" onClick={() => run({ type: "SKIP_TO_ROOMS" })}>
                  ข้ามไปเลือกห้อง
                </Button>
                <Button tone="plain" onClick={loadState}>
                  ดู state เต็ม
                </Button>
                {state && <pre className="max-h-80 overflow-auto bg-pitch p-3 text-xs select-text">{state}</pre>}
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
