import { RULES } from "./config";
import { type RandomSource, pick, randomInt, shuffle } from "./random";
import { forbiddenNameCheck } from "./rules";
import { foldText } from "./text";
import type { ActionBody, LegalAction, PlayerView } from "./types";
import { getLegalActions } from "./view";

/** More than the 18 questions a full game can use. */
export const BOT_QUESTIONS = [
  "รอบตัวเธอตอนนี้มีเสียงอะไร",
  "กลิ่นที่ชัดที่สุดตรงนั้นคือกลิ่นอะไร",
  "พื้นที่เธอยืนอยู่ให้ความรู้สึกอย่างไร",
  "แสงตรงนั้นเป็นอย่างไร",
  "ของชิ้นใหญ่ที่สุดใกล้เธอใช้ทำอะไร",
  "ปกติคนไปที่นั่นเพื่อทำอะไร",
  "ช่วงเวลาไหนที่มีคนไปที่นั่นมากที่สุด",
  "ผนังตรงนั้นมีลักษณะอย่างไร",
  "ถ้าเอื้อมมือไปข้างหน้าเธอจะจับโดนอะไร",
  "อากาศตรงนั้นเป็นอย่างไร",
  "คนที่ไปที่นั่นมักทำสีหน้าแบบไหน",
  "ของที่มีหลายชิ้นที่สุดตรงนั้นคืออะไร",
  "วิญญาณร้ายพูดจาแบบไหน",
  "วันนี้วิญญาณร้ายทำตัวอย่างไร",
  "จุดเด่นของวิญญาณร้ายตอนเป็นคนคืออะไร",
  "วิญญาณร้ายหัวเราะแบบไหน",
  "ถ้าเปรียบวิญญาณร้ายเป็นสัตว์จะเป็นตัวอะไร",
  "นิสัยที่เห็นชัดที่สุดของวิญญาณร้ายคืออะไร",
  "วิญญาณร้ายทำอะไรตอนคนอื่นคุยกัน",
  "ถ้าเปรียบวิญญาณร้ายเป็นสีจะเป็นสีอะไร",
  "ห้องหลอกต่างจากที่ที่เธออยู่อย่างไร",
  "ในห้องหลอกมีของแบบไหน",
  "ห้องหลอกให้ความรู้สึกอย่างไร",
  "เสียงที่ได้ยินในห้องหลอกเป็นแบบไหน",
  "ครั้งสุดท้ายที่เธอไปที่นั่นเธอทำอะไร",
  "ถ้าต้องอยู่ที่นั่นทั้งคืนจะลำบากเรื่องอะไร",
  "ของที่ไม่ควรเอาเข้าไปที่นั่นคืออะไร",
  "สีที่เห็นมากที่สุดตรงนั้นคือสีอะไร",
  "ครูพูดอะไรบ่อยที่สุดเวลาอยู่ที่นั่น",
  "เธออยากให้พวกเราสังเกตอะไรมากที่สุด",
];

export const BOT_WORDS = [
  "เงียบ", "เย็น", "มืด", "สว่าง", "กว้าง", "แคบ", "ชื้น", "แห้ง", "ฝุ่น", "กระจก",
  "ไม้", "โลหะ", "ผ้า", "กระดาษ", "ขวด", "เก้าอี้", "ตู้", "ม่าน", "ลูกบอล", "ตัวอักษร",
  "เสียงก้อง", "กลิ่นแรง", "สะอาด", "เหงื่อ", "ยิ้ม", "ใจร้อน", "ขี้เล่น", "พูดน้อย", "เสียงดัง", "หลบตา",
  "แถวยาว", "วางซ้อน", "สีขาว", "สีเขียว", "ล้างมือ", "นอนพัก", "อ่าน", "วิ่ง", "เรียงกัน", "ลื่น",
];

/** Rejecting too often would leave every round without questions. */
const REJECT_ONE_IN = 6;

/**
 * Picks one action for the current phase, or null to pass. It sees only the
 * bot's own view. The same seed and phase always give the same answer.
 */
export function chooseBotAction(view: PlayerView, seed: string): ActionBody | null {
  const source = sourceFor(view, seed, "act");
  const legal = getLegalActions(view);
  if (legal.length === 0) return null;

  // Night powers and rejections are optional, so passing is one of the choices.
  if (view.phase === "NIGHT" || view.phase === "TRACE_NIGHT") {
    const choice = randomInt(source, legal.length + 1);
    return choice === legal.length ? null : toAction(source, legal[choice], view);
  }
  if (view.phase === "REVIEW" && randomInt(source, REJECT_ONE_IN) > 0) return null;
  return toAction(source, pick(source, legal), view);
}

/** How long a bot waits after a phase starts when it plays with people. */
export function botDelayMs(view: PlayerView, seed: string): number {
  const { minDelaySec, maxDelaySec } = RULES.bots;
  const range = (maxDelaySec - minDelaySec) * 1000;
  return minDelaySec * 1000 + randomInt(sourceFor(view, seed, "wait"), range + 1);
}

function sourceFor(view: PlayerView, seed: string, purpose: string): RandomSource {
  return { seed: `${seed}|bot|${purpose}|${view.me.id}|${view.phaseId}`, rngCursor: 0 };
}

function toAction(
  source: RandomSource,
  legal: LegalAction,
  view: PlayerView,
): ActionBody | null {
  switch (legal.type) {
    case "CHOOSE_HIDEOUT": {
      const [real, decoy] = shuffle(source, legal.rooms);
      return { type: "CHOOSE_HIDEOUT", real, decoy };
    }
    case "SUBMIT_QUESTION": {
      const used = new Set(
        view.history.flatMap((round) => round.questions.map((q) => foldText(q.text))),
      );
      const fresh = BOT_QUESTIONS.filter((text) => !used.has(foldText(text)));
      if (fresh.length === 0) return null;
      const pin = legal.canPin && randomInt(source, 2) === 0;
      return { type: "SUBMIT_QUESTION", text: pick(source, fresh), pin };
    }
    case "REJECT_QUESTION":
      return { type: "REJECT_QUESTION", questionId: pick(source, legal.questionIds) };
    case "KIDNAP": {
      const amount = 1 + randomInt(source, Math.min(legal.maxTargets, legal.targets.length));
      return { type: "KIDNAP", targets: shuffle(source, legal.targets).slice(0, amount) };
    }
    case "JAM": {
      const hints =
        pick(source, legal.modes) === "REPLACE"
          ? writeHints(source, legal.wordCounts, view)
          : null;
      return { type: "JAM", jam: hints ? { mode: "REPLACE", hints } : { mode: "OPPOSITE" } };
    }
    case "RESCUE":
      return { type: "RESCUE", target: pick(source, legal.targets) };
    case "SNIFF": {
      const [a, b] = shuffle(source, legal.targets);
      return { type: "SNIFF", targets: [a, b] };
    }
    case "SUBMIT_HINTS": {
      const hints = writeHints(source, legal.wordCounts, view);
      if (!hints) return null;
      if (!legal.canWhisper) return { type: "SUBMIT_HINTS", hints };
      const whisper = writeHints(source, [RULES.hints.whisperWords], view)?.[0][0];
      return { type: "SUBMIT_HINTS", hints, whisper };
    }
    case "DOG_SIGNAL": {
      const signal = pick(source, ["BARK", "HOWL", "SIT"] as const);
      return signal === "SIT"
        ? { type: "DOG_SIGNAL", signal, target: pick(source, legal.targets) }
        : { type: "DOG_SIGNAL", signal };
    }
    case "VOTE_ROOM":
      return { type: "VOTE_ROOM", room: pick(source, legal.rooms) };
    case "VOTE_JAR":
      return { type: "VOTE_JAR", target: pick(source, legal.targets) };
  }
}

/** Null when the nicknames in this room rule out every way to fill a hint. */
function writeHints(
  source: RandomSource,
  wordCounts: number[],
  view: PlayerView,
): string[][] | null {
  const isForbidden = forbiddenNameCheck(view.players);
  const allowed = BOT_WORDS.filter((word) => !isForbidden([word]));
  const hints: string[][] = [];
  for (const count of wordCounts) {
    const words = shuffle(source, allowed).slice(0, count);
    if (words.length < count || isForbidden(words)) return null;
    hints.push(words);
  }
  return hints;
}
