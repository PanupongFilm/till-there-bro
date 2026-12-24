import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomView } from "@/server/room";
import type { Snapshot } from "@/server/service";
import { type Failure, request } from "./api";

const POLL_MS = { PLAYING: 1500, PAUSED: 1500, LOBBY: 2500, OVER: 2500 } as const;

type RoomState = {
  view: RoomView | null;
  /** Add to the local clock to get server time. */
  clockOffset: number;
  isReconnecting: boolean;
  /** The room or the player no longer exists. */
  ended: Failure | null;
};

export type SendResult = { error: string | null };

/** Keeps one room up to date by polling, and sends this player's requests. */
export function useRoom(code: string, token: string) {
  const [state, setState] = useState<RoomState>({
    view: null,
    clockOffset: 0,
    isReconnecting: false,
    ended: null,
  });
  const link = useRef({
    hash: "",
    lastSent: 0,
    lastApplied: 0,
    sending: 0,
    failures: 0,
    view: null as RoomView | null,
    clockOffset: 0,
    pollSoon: () => {},
  });

  /** Replies can arrive out of order, so an older one never replaces a newer one. */
  const receive = useCallback((order: number, sentAt: number, reply: Snapshot) => {
    const current = link.current;
    if (order < current.lastApplied) return;
    current.lastApplied = order;
    current.failures = 0;
    current.clockOffset = reply.serverNow - (sentAt + Date.now()) / 2;
    if (reply.view) {
      current.hash = reply.hash;
      current.view = reply.view;
    }
    setState((old) => ({
      view: reply.view ?? old.view,
      // Small wobbles would make the countdown jump.
      clockOffset:
        Math.abs(old.clockOffset - current.clockOffset) > 400
          ? current.clockOffset
          : old.clockOffset,
      isReconnecting: false,
      ended: null,
    }));
  }, []);

  useEffect(() => {
    const current = link.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStopped = false;
    let isPolling = false;

    const schedule = () => {
      if (isStopped) return;
      const { view, clockOffset } = current;
      let delay: number = view ? POLL_MS[view.status] : 1000;
      const endsAt = view?.status === "PLAYING" ? view.game?.phaseEndsAt : null;
      if (endsAt) {
        // Ask again right after the phase ends, spread out a little.
        const untilEnd = endsAt - (Date.now() + clockOffset) + 80 + Math.random() * 250;
        delay = Math.min(delay, Math.max(untilEnd, 400));
      }
      clearTimeout(timer);
      timer = setTimeout(poll, delay);
    };

    const poll = async () => {
      if (isPolling || isStopped) return;
      // A poll during a send could show the state from just before it.
      if (current.sending > 0) return schedule();
      isPolling = true;
      const order = ++current.lastSent;
      const sentAt = Date.now();
      const reply = await request(`/${code}/view?hash=${current.hash}`, { token });
      isPolling = false;
      if (isStopped) return;
      if (reply.ok) {
        receive(order, sentAt, reply);
      } else if (reply.code === "UNKNOWN_PLAYER" || reply.code === "ROOM_NOT_FOUND") {
        setState((old) => ({ ...old, ended: reply }));
        return;
      } else if (++current.failures >= 2) {
        setState((old) => ({ ...old, isReconnecting: true }));
      }
      schedule();
    };

    const wake = () => {
      if (document.visibilityState === "visible") void poll();
    };
    current.pollSoon = () => void poll();
    void poll();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      isStopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [code, token, receive]);

  const send = useCallback(
    async (path: string, body: unknown = {}): Promise<SendResult> => {
      const current = link.current;
      current.sending += 1;
      const order = ++current.lastSent;
      const sentAt = Date.now();
      const reply = await request(`/${code}/${path}`, { token, body });
      current.sending -= 1;
      if (reply.ok) {
        if (reply.serverNow) receive(order, sentAt, reply);
        return { error: null };
      }
      // The phase moved on without us, so catch up straight away.
      if (reply.code === "STALE_PHASE" || reply.code === "PHASE_CLOSED") current.pollSoon();
      return { error: reply.message };
    },
    [code, token, receive],
  );

  return { ...state, send };
}
