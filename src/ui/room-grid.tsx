"use client";

import type { RoomId, RoomKind } from "@/game/types";
import { ROOM_ART, ROOM_KINDS } from "./copy";
import { ROOM_ICONS } from "./icons";
import { Art, roomName } from "./parts";

type Props = {
  rooms: RoomId[];
  /** Label on each picked room. */
  marks: Record<string, string>;
  visited?: Partial<Record<RoomId, RoomKind>>;
  onPick?: (id: RoomId) => void;
};

export function RoomGrid({ rooms, marks, visited = {}, onPick }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-2.5">
      {rooms.map((id, index) => {
        const mark = marks[id];
        const kind = visited[id];
        const isWide = rooms.length % 2 === 1 && index === rooms.length - 1;
        return (
          <li key={id} className={isWide ? "col-span-2" : ""}>
            <button
              type="button"
              aria-pressed={mark !== undefined}
              disabled={!onPick || kind !== undefined}
              onClick={() => onPick?.(id)}
              className={`relative block w-full overflow-hidden rounded-md border-2 text-left ${
                mark ? "border-lamp" : "border-seam"
              } ${kind ? "opacity-45" : ""}`}
            >
              <Art file={ROOM_ART[id]} alt="" icon={ROOM_ICONS[id]} className={isWide ? "aspect-[16/6]" : "aspect-[16/11]"} />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-pitch to-transparent px-3 pt-8 pb-2 font-semibold">
                {roomName(id)}
                {kind && <span className="block text-sm font-normal text-mist">ไปแล้ว: {ROOM_KINDS[kind]}</span>}
              </span>
              {mark && (
                <span className="absolute top-0 right-0 rounded-bl-md bg-lamp px-2 py-0.5 text-sm font-semibold text-pitch">
                  {mark}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
