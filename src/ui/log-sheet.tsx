"use client";

import { ROOM_KINDS } from "./copy";
import { useGame } from "./game-context";
import { HintWords, RoundTranscript } from "./hints";
import { roomName } from "./parts";
import { Ballots } from "./screens/finale";
import { Sheet } from "./sheet";

/** Public record of the game so far, newest first. */
export function LogSheet({ onClose }: { onClose: () => void }) {
  const { game, nameOf } = useGame();
  const jarVotes = game.voteResults.filter((vote) => vote.kind === "JAR" && vote.winner);
  const isEmpty = game.history.length === 0 && game.visits.length === 0;
  return (
    <Sheet title="คำใบ้ที่ผ่านมา" onClose={onClose}>
      {isEmpty && <p className="text-mist">ยังไม่มีคำใบ้ รอรอบแรกจบก่อน</p>}
      <div className="grid gap-7">
        {jarVotes.map((vote) => (
          <section key={vote.winner}>
            <h3 className="mb-2 font-semibold text-lamp">{nameOf(vote.winner!)} ถูกผนึกลงไห</h3>
            <Ballots result={vote} />
          </section>
        ))}
        {game.visits.toReversed().map((visit) => (
          <section key={visit.room}>
            <h3 className="font-semibold text-lamp">
              {roomName(visit.room)}: {ROOM_KINDS[visit.kind]}
            </h3>
            {visit.eliminated && <p>{nameOf(visit.eliminated)} หลุดออกจากเกม</p>}
            {visit.traceHint && <HintWords answer={visit.traceHint} size="text-2xl" />}
          </section>
        ))}
        {game.history.toReversed().map((round) => (
          <section key={round.round}>
            <h3 className="mb-2 font-semibold text-lamp">รอบ {round.round}</h3>
            <RoundTranscript round={round} size="text-2xl" />
            {round.kidnapped.length > 0 && (
              <p className="mt-2 text-mist">ถูกลัก: {round.kidnapped.map(nameOf).join(", ")}</p>
            )}
            {round.rescued.length > 0 && (
              <p className="mt-2 text-mist">กลับมาแล้ว: {round.rescued.map(nameOf).join(", ")}</p>
            )}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
