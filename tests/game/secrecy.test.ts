import { describe, expect, test } from "vitest";
import type { PlayerCount } from "@/game/config";
import type { GameState, Role } from "@/game/types";
import { toPlayerView } from "@/game/view";
import { playRandomGame } from "./helpers";

/**
 * Changes everything the viewer must not know. If the view changes too,
 * something leaked.
 */
function scrambleSecrets(state: GameState, viewerId: string): GameState {
  const other = structuredClone(state);
  const viewer = other.players.find((p) => p.id === viewerId)!;
  other.seed = "another seed";
  other.rngCursor += 7;

  // A dog that has just barked has shown everyone who it is.
  const isPublic = (role: Role) =>
    role === "LOST_CHILD" || (role === "DOG" && other.dog.signal !== null);
  const hidden = other.players.filter((p) => p !== viewer && !isPublic(p.role));
  const roles = hidden.map((p) => p.role);
  roles.push(roles.shift()!);
  hidden.forEach((p, i) => (p.role = roles[i]));

  const visited = new Set(other.visits.map((v) => v.room));
  if (other.hideout && !visited.has(other.hideout.real) && !visited.has(other.hideout.decoy)) {
    other.hideout = { real: other.hideout.decoy, decoy: other.hideout.real };
  }

  other.ghost = { jamsUsed: 3, traceJamsUsed: 1, kidnapsUsed: 1 };
  if (viewer.role !== "ATHLETE") {
    other.athlete = { rescuesUsed: 1, escape: { round: 1, roll: 2, escaped: true } };
  }
  if (viewer.role !== "DOG") {
    other.dog.sniffs = [{ round: 1, targets: ["ghost", "gifted"], hasGhost: true }];
  }

  for (const round of other.rounds) {
    round.submissions = round.submissions
      .filter((s) => s.playerId === viewerId)
      .concat({ playerId: "x", text: "ความลับ", pinned: true });
    round.reserves = [{ id: "secret", text: "ความลับ" }];
    round.ghostMove = { type: "JAM" };
    round.jam = { mode: "REPLACE", hints: [["ความลับ"]] };
    if (viewer.role !== "ATHLETE") round.rescue = "secret";
    if (viewer.role !== "DOG") round.sniff = ["secret", "secret"];
    round.childHints = [["ความลับ"]];
    if (viewer.role !== "GIFTED") {
      round.whisper = "ความลับ";
      round.whisperDelivered = true;
    }
    for (const answer of round.answers ?? []) {
      if (answer.words) answer.words = answer.words.map(() => "ความลับ");
      answer.by = answer.by === "CHILD" ? "GHOST" : "CHILD";
    }
  }
  for (const visit of other.visits) {
    if (!visit.trace) continue;
    visit.trace.jam = { mode: "REPLACE", hints: [["ความลับ"]] };
    visit.trace.childHint = ["ความลับ"];
    if (visit.trace.answer?.words) visit.trace.answer.words = ["ความลับ"];
  }
  if (other.vote) {
    const own = other.vote.votes[viewerId];
    other.vote.votes = { someone: "secret", ...(own ? { [viewerId]: own } : {}) };
  }
  return other;
}

/** Compares text first because a deep comparison is slow over many states. */
function expectSameView(changed: GameState, original: GameState, viewerId: string) {
  const [a, b] = [toPlayerView(changed, viewerId), toPlayerView(original, viewerId)];
  if (JSON.stringify(a) !== JSON.stringify(b)) expect(a).toEqual(b);
}

describe("PlayerView ไม่รั่วข้อมูลลับ", () => {
  test.each([5, 6, 7, 8] as PlayerCount[])(
    "เกม %i คน: เปลี่ยนความลับแล้ว view ของคนที่ไม่ควรรู้ต้องเหมือนเดิม",
    (count) => {
      const seen = new Set<string>();
      for (let i = 0; i < 25; i++) {
        playRandomGame(count, `leak-${count}-${i}`, (state) => {
          if (state.phase === "GAME_OVER") return;
          for (const { id, role } of state.players) {
            if (role === "GHOST" || role === "LOST_CHILD") continue;
            seen.add(state.phase);
            expectSameView(scrambleSecrets(state, id), state, id);
          }
        });
      }
      for (const phase of ["NIGHT", "ANSWER", "DISCUSS", "TRACE_HINT", "JAR_RESULT"]) {
        expect(seen).toContain(phase);
      }
    },
  );

  test("ผีและวิญญาณเด็กไม่รู้บทของคนอื่น ผลดม ผลสุ่มหนี และคนถาม", () => {
    for (let i = 0; i < 25; i++) {
      playRandomGame(8, `ghost-${i}`, (state) => {
        if (state.phase === "GAME_OVER") return;
        for (const viewer of ["ghost", "child"]) {
          const other = structuredClone(state);
          other.seed = "another seed";
          const swap: Partial<Record<Role, Role>> = {
            GIFTED: "ATHLETE",
            ATHLETE: "TROUBLEMAKER",
            TROUBLEMAKER: "STUDENT",
            STUDENT: "GIFTED",
          };
          for (const p of other.players) p.role = swap[p.role] ?? p.role;
          other.athlete = { rescuesUsed: 1, escape: { round: 1, roll: 2, escaped: true } };
          other.dog.sniffs = [{ round: 1, targets: ["a", "b"], hasGhost: true }];
          for (const round of other.rounds) {
            round.submissions = round.submissions.filter((s) => s.playerId === viewer);
            round.rescue = "secret";
            round.sniff = ["a", "b"];
            round.whisperDelivered = !round.whisperDelivered;
          }
          expectSameView(other, state, viewer);
        }
      });
    }
  });

  test("view ไม่มี seed หรือชื่อ field ภายใน", () => {
    playRandomGame(8, "fields", (state) => {
      for (const { id } of state.players) {
        const json = JSON.stringify(toPlayerView(state, id));
        for (const word of ["seed", "rngCursor", "submissions", "reserves", "whisperDelivered"]) {
          expect(json).not.toContain(`"${word}"`);
        }
      }
    });
  });
});
