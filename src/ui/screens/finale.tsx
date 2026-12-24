"use client";

import { type ReactNode, useState } from "react";
import type { RoomId, VoteResultView } from "@/game/types";
import { ENDINGS, JAMS, ROLES, ROOM_ART, ROOM_KINDS } from "../copy";
import { useAction, useGame, useLastCall } from "../game-context";
import { HintWords } from "../hints";
import { JAR_ICON, ROLE_ICONS, ROOM_ICONS } from "../icons";
import { Art, Button, ErrorText, Notice, PlayerChoices, RolePortrait, roomName } from "../parts";
import { RoomGrid } from "../room-grid";

/** A tap only marks a choice. The last vote ends the phase, so sending takes a button. */
function useVote(toAction: (id: string) => Parameters<ReturnType<typeof useAction>["act"]>[0]) {
  const { game } = useGame();
  const { act, error, isSending } = useAction();
  const [marked, setMarked] = useState<string | null>(null);
  const picked = marked ?? game.me.vote;
  const isSent = picked !== null && picked === game.me.vote;
  const send = () => {
    if (picked !== null && !isSent && !isSending) void act(toAction(picked));
  };
  useLastCall(send);
  return { picked, pick: setMarked, isSent, send, isSending, error };
}

type Vote = ReturnType<typeof useVote>;

const markFor = ({ isSent }: Vote) => (isSent ? "โหวตแล้ว" : "เลือกไว้");

function LastBallot({ nameOption }: { nameOption: (id: string) => string }) {
  const { game } = useGame();
  const last = game.voteResults.at(-1);
  if (!last || !game.ballot || game.ballot.ballot === 1) return null;
  return (
    <Notice tone="danger">
      คะแนนเสมอ: {last.tied.map(nameOption).join(", ")} โหวตอีกครั้ง ถ้ายังเสมอระบบจะสุ่มให้
    </Notice>
  );
}

/** Stays above the footer, since the options are taller than most phones. */
function VoteBar({ vote, nameOption }: { vote: Vote; nameOption: (id: string) => string }) {
  const { room, game } = useGame();
  const { picked, isSent, send, isSending, error } = vote;
  const label =
    picked === null
      ? "แตะเลือกก่อน"
      : isSent
        ? `โหวต ${nameOption(picked)} แล้ว`
        : `${game.me.vote ? "เปลี่ยนเป็น" : "โหวต"} ${nameOption(picked)}`;
  return (
    <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-5 mt-auto grid gap-1.5 border-t border-seam/60 bg-pitch/95 px-5 py-3">
      <ErrorText>{error}</ErrorText>
      {game.me.canVote ? (
        <Button disabled={picked === null || isSent || isSending} onClick={send}>
          {label}
        </Button>
      ) : (
        <p className="text-center">คุณไม่มีสิทธิ์โหวตครั้งนี้ รอดูผลไปด้วยกัน</p>
      )}
      {room.ready && (
        <p role="status" className="text-center text-sm text-mist">
          โหวตแล้ว {room.ready.count} จาก {room.ready.total} คน ครบเมื่อไรเปิดผลทันที
        </p>
      )}
    </div>
  );
}

export function RoomVote() {
  const { game } = useGame();
  const vote = useVote((id) => ({ type: "VOTE_ROOM", room: id as RoomId }));
  const traces = game.visits.filter((visit) => visit.traceHint);
  const visited = Object.fromEntries(game.rooms.flatMap((r) => (r.visited ? [[r.id, r.visited]] : [])));
  return (
    <>
      <LastBallot nameOption={roomName} />
      {traces.map((visit) => (
        <section key={visit.room} className="radio rounded-lg px-5 py-4">
          <p className="text-mist">ร่องรอยใน{roomName(visit.room)}</p>
          <HintWords answer={visit.traceHint!} />
        </section>
      ))}
      <RoomGrid
        rooms={game.rooms.map((r) => r.id)}
        marks={vote.picked ? { [vote.picked]: markFor(vote) } : {}}
        visited={visited}
        onPick={game.me.canVote ? vote.pick : undefined}
      />
      <VoteBar vote={vote} nameOption={roomName} />
    </>
  );
}

function Counts({ result, nameOption }: { result: VoteResultView; nameOption: (id: string) => string }) {
  const rows = Object.entries(result.counts)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a);
  return (
    <section className="after-door">
      {result.usedWheel && <p className="mb-1 text-mist">คะแนนเสมอ ระบบสุ่มจากตัวเลือกที่เสมอกัน</p>}
      <dl className="divide-y divide-seam/60 border-y border-seam/60">
        {rows.map(([id, count]) => (
          <div key={id} className="flex justify-between gap-4 py-2">
            <dt className={id === result.winner ? "font-semibold text-lamp" : ""}>{nameOption(id)}</dt>
            <dd className="tabular-nums">{count} เสียง</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function RoomResult() {
  const { game, nameOf } = useGame();
  const visit = game.visits.at(-1);
  const result = game.voteResults.at(-1);
  if (!visit || !result) return null;
  const child = game.players.find((p) => p.isLostChild)!;

  const outcome: ReactNode = {
    REAL: (
      <>
        เจอ <strong className="text-spirit">{child.name}</strong> แล้ว
      </>
    ),
    DECOY: visit.eliminated ? (
      <>
        ประตูกระแทกปิด <strong className="text-blood">{nameOf(visit.eliminated)}</strong> หลุดออกจากเกม
      </>
    ) : (
      "ไม่มีใครอยู่ข้างใน"
    ),
    TRACE: game.isLastChance ? "ไม่มีใครอยู่ข้างใน" : "มีคนเคยอยู่ที่นี่ และทิ้งบางอย่างไว้",
  }[visit.kind];

  return (
    <>
      <div className="door overflow-hidden rounded-lg border-2 border-seam">
        <Art file={ROOM_ART[visit.room]} alt="" icon={ROOM_ICONS[visit.room]} className="aspect-[3/2]" />
      </div>
      <div className="after-door text-center" role="status">
        <p className="text-mist">{roomName(visit.room)}</p>
        <p className={`haunt text-5xl ${visit.kind === "DECOY" ? "text-blood" : "text-lamp"}`}>
          {ROOM_KINDS[visit.kind]}
        </p>
        <p className="mt-1 text-lg">{outcome}</p>
      </div>
      <Counts result={result} nameOption={roomName} />
    </>
  );
}

export function JarVote() {
  const { game, order, nameOf } = useGame();
  const vote = useVote((id) => ({ type: "VOTE_JAR", target: id }));
  const options = game.ballot?.options ?? [];
  return (
    <>
      <LastBallot nameOption={nameOf} />
      <PlayerChoices
        choices={options.map((id) => ({
          id,
          label: nameOf(id),
          note: id === game.me.id ? "คุณ" : null,
          isDisabled: !game.me.canVote,
        }))}
        order={order}
        selected={vote.picked ? [vote.picked] : []}
        onPick={vote.pick}
        mark={markFor(vote)}
      />
      <VoteBar vote={vote} nameOption={nameOf} />
    </>
  );
}

export function JarResult() {
  const { game, nameOf } = useGame();
  const sealed = game.sealed.at(-1);
  const result = game.voteResults.at(-1);
  if (!sealed || !result) return null;
  return (
    <>
      <Art file="ui/jar.webp" alt="ไหปิดผนึก" icon={JAR_ICON} className="jar mx-auto aspect-square w-full max-w-56 bg-none" />
      <div className="after-door text-center" role="status">
        <p className="haunt text-5xl text-lamp">{nameOf(sealed.playerId)}</p>
        <p className="mt-1 text-lg">
          {sealed.isGhost ? "คือวิญญาณร้าย จับได้แล้ว" : "ไม่ใช่วิญญาณร้าย"}
        </p>
      </div>
      <Counts result={result} nameOption={nameOf} />
      <Ballots result={result} />
    </>
  );
}

export function Ballots({ result }: { result: VoteResultView }) {
  const { nameOf } = useGame();
  const votes = Object.entries(result.votes ?? {});
  if (votes.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1 font-semibold">ใครโหวตใคร</h2>
      <ul className="grid gap-1">
        {votes.map(([voter, target]) => (
          <li key={voter} className="flex justify-between gap-4">
            <span className="text-mist">{nameOf(voter)}</span>
            <span>{nameOf(target)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GameOver() {
  const { room, game, order, nameOf, send } = useGame();
  const [error, setError] = useState<string | null>(null);
  const { summary } = game;
  if (!summary) return null;
  const ending = ENDINGS[summary.winner];
  const didWin = summary.winnerIds.includes(game.me.id);
  const lastJar = game.voteResults.findLast((vote) => vote.kind === "JAR");
  const run = async (path: string) => setError((await send(path)).error);

  return (
    <>
      <div className="door overflow-hidden rounded-lg border-2 border-seam">
        <Art
          file={ending.art}
          fallback={ending.fallback}
          alt=""
          icon={ROLE_ICONS[summary.winner === "STUDENTS" ? "STUDENT" : summary.winner]}
          className="aspect-[3/2] [&_img]:object-[50%_18%]"
        />
      </div>
      <div className="after-door" role="status">
        <p className="haunt text-4xl text-lamp">{ending.title}</p>
        <p>{ending.story}</p>
        <p className={`mt-2 text-lg font-semibold ${didWin ? "text-spirit" : "text-mist"}`}>
          {didWin ? "คุณชนะ" : "คุณแพ้"}
        </p>
      </div>

      <section>
        <h2 className="mb-1 font-semibold">ใครเป็นอะไร</h2>
        <ul className="divide-y divide-seam/60 border-y border-seam/60">
          {order.map((id) => (
            <li key={id} className="flex items-center gap-3 py-1.5">
              <RolePortrait role={summary.roles[id]} className="size-12" />
              <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(id)}</span>
              <span className={summary.roles[id] === "GHOST" ? "font-semibold text-blood" : "text-mist"}>
                {ROLES[summary.roles[id]].name}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <dl className="grid gap-1">
        <Line label="ห้องจริง">{roomName(summary.real)}</Line>
        <Line label="ห้องหลอก">{roomName(summary.decoy)}</Line>
        {summary.jammedRounds.map(({ round, mode }) => (
          <Line key={round} label={`รอบ ${round} ถูกป่วน`}>
            {JAMS[mode]}
          </Line>
        ))}
        {summary.jammedTraceRooms.map(({ room: id, mode }) => (
          <Line key={id} label={`ร่องรอยใน${roomName(id)}ถูกป่วน`}>
            {JAMS[mode]}
          </Line>
        ))}
      </dl>
      {lastJar && <Ballots result={lastJar} />}

      <div className="mt-2 grid gap-2">
        <ErrorText>{error}</ErrorText>
        {room.hostId === room.meId ? (
          <>
            <Button onClick={() => run("rematch")}>เล่นอีกเกม</Button>
            <Button tone="plain" onClick={() => run("cancel")}>
              กลับห้องรอ
            </Button>
          </>
        ) : (
          <p className="text-center text-mist">รอเจ้าของห้องเริ่มเกมใหม่</p>
        )}
      </div>
    </>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-mist">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}
