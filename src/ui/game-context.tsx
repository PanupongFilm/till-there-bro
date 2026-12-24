"use client";

import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
import type { ActionBody, PlayerId, PlayerView } from "@/game/types";
import type { RoomView } from "@/server/room";
import type { SendResult } from "./use-room";

type GameContextValue = {
  room: RoomView;
  game: PlayerView;
  /** Everyone's ids in seating order. */
  order: PlayerId[];
  nameOf: (id: PlayerId) => string;
  /** Storage key for unsent input. Never carries over to another phase or game. */
  draftKey: (field: string, lasts?: "phase" | "game") => string;
  clockOffset: number;
  send: (path: string, body?: unknown) => Promise<SendResult>;
};

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({
  room,
  game,
  clockOffset,
  send,
  children,
}: Omit<GameContextValue, "order" | "nameOf" | "draftKey"> & { children: ReactNode }) {
  const value = useMemo(() => {
    const names = new Map(game.players.map((p) => [p.id, p.name]));
    return {
      room,
      game,
      clockOffset,
      send,
      order: game.players.map((p) => p.id),
      nameOf: (id: PlayerId) => names.get(id) ?? "?",
      draftKey: (field: string, lasts: "phase" | "game" = "phase") =>
        [room.code, room.gameNo, game.me.id, lasts === "phase" ? game.phaseId : "", field].join("/"),
    };
  }, [room, game, clockOffset, send]);
  return <GameContext value={value}>{children}</GameContext>;
}

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error("useGame needs a GameProvider");
  return value;
}

/** Sends one action in the current phase and keeps its error for display. */
/** Runs shortly before time is up, while there is still time to send something. */
export function useLastCall(run: () => void) {
  const { game, clockOffset } = useGame();
  const onLastCall = useEffectEvent(run);
  useEffect(() => {
    if (!game.phaseEndsAt) return;
    const wait = game.phaseEndsAt - (Date.now() + clockOffset) - 2500;
    if (wait <= 0) return;
    const timer = setTimeout(onLastCall, wait);
    return () => clearTimeout(timer);
  }, [game.phaseEndsAt, clockOffset]);
}

export function useAction() {
  const { game, send } = useGame();
  const [error, setError] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);
  const act = async (action: ActionBody): Promise<boolean> => {
    setSending(true);
    const result = await send("action", { phaseId: game.phaseId, action });
    setSending(false);
    setError(result.error);
    return result.error === null;
  };
  return { act, error, isSending };
}
