import { RULES, type TimerPreset } from "@/game/config";
import type {
  JamMode,
  Phase,
  PlayerView,
  Role,
  RoomId,
  RoomKind,
  Side,
  Timers,
} from "@/game/types";

export const GAME_TITLE = "เพื่อนที่หายไป";
export const GAME_TAGLINE = "มีเพื่อนหายไปในอาคารเรียน และหนึ่งในกลุ่มที่ออกตามหาไม่ใช่คน";

export const ROLES: Record<Role, { name: string; ability: string; win: string; art: string }> = {
  LOST_CHILD: {
    name: "วิญญาณเด็กที่หายไป",
    ability: "คุณรู้ทุกอย่าง แต่พูดได้ผ่านคำใบ้เท่านั้น ห้ามพูดหรือทำท่าใบ้ และไม่มีสิทธิ์โหวต",
    win: "เพื่อนหาคุณเจอและจับวิญญาณร้ายลงไหได้",
    art: "roles/lost-child.webp",
  },
  GHOST: {
    name: "วิญญาณร้าย",
    ability: `ลักพาตัวได้ ${RULES.ghost.kidnapUses} ครั้ง ป่วนสัญญาณได้ ${RULES.ghost.jams} ครั้ง และป่วนคำใบ้ห้องร่องรอยได้ ${RULES.ghost.traceJams} ครั้ง`,
    win: "เพื่อนหาเด็กไม่เจอ หรือจับคุณไม่ได้",
    art: "roles/evil-spirit.webp",
  },
  GIFTED: {
    name: "เด็กมีของ",
    ability: "ปักหมุดคำถามให้ถูกเลือกแน่นอนได้รอบละ 1 ข้อ และได้ยินคำกระซิบเต็มคำรอบละ 1 คำ",
    win: "หาเด็กเจอและจับวิญญาณร้ายลงไห",
    art: "roles/gifted.webp",
  },
  ATHLETE: {
    name: "นักกีฬา",
    ability: "ช่วยเพื่อนที่ถูกลักได้ 1 คนต่อเกม ถ้าถูกลักเองมีโอกาสหนีรอดครึ่งหนึ่ง",
    win: "หาเด็กเจอและจับวิญญาณร้ายลงไห",
    art: "roles/athlete.webp",
  },
  STUDENT: {
    name: "นักเรียน",
    ability: "ไม่มีพลังพิเศษ มีแค่ไฟฉายกับความกล้า",
    win: "หาเด็กเจอและจับวิญญาณร้ายลงไห",
    art: "roles/student.webp",
  },
  TROUBLEMAKER: {
    name: "เด็กมีปัญหา",
    ability: "ไม่มีพลังพิเศษ แต่อยากลงไปอยู่ในไห ทำตัวให้น่าสงสัยเข้าไว้",
    win: "ถูกโหวตผนึกลงไห แล้วคุณชนะคนเดียว",
    art: "roles/troublemaker.webp",
  },
  DOG: {
    name: "หมาในโรงเรียน",
    ability: `ดมผู้เล่นครั้งละ 2 คน ได้ ${RULES.dog.maxSniffs} ครั้งต่อเกม ห้ามพูดหรือส่งคำถาม ใช้เห่า หอน หรือไปนั่งข้าง ๆ แทน`,
    win: "หาเด็กเจอและจับวิญญาณร้ายลงไห",
    art: "roles/dog.webp",
  },
};

export const ROOM_ART: Record<RoomId, string> = {
  CLASSROOM: "rooms/classroom.webp",
  RESTROOM: "rooms/restroom.webp",
  LIBRARY: "rooms/library.webp",
  INFIRMARY: "rooms/infirmary.webp",
  GYM: "rooms/gym.webp",
  MUSIC_ROOM: "rooms/music.webp",
  CANTEEN: "rooms/canteen.webp",
  SCIENCE_LAB: "rooms/science.webp",
  ROOFTOP: "rooms/rooftop.webp",
};

export const ROOM_KINDS: Record<RoomKind, string> = {
  REAL: "ห้องจริง",
  DECOY: "ห้องหลอก",
  TRACE: "ห้องร่องรอย",
};

export const JAMS: Record<JamMode, string> = {
  OPPOSITE: "กลับความหมาย",
  REPLACE: "เขียนแทน",
};

/** `fallback` is shown until the ending has its own picture. */
export const ENDINGS: Record<Side, { title: string; story: string; art: string; fallback?: string }> = {
  STUDENTS: {
    title: "ฝั่งนักเรียนชนะ",
    story: "ฟ้าสางแล้ว เพื่อนกลับมา และไหใบนั้นปิดสนิท",
    art: "endings/students.webp",
  },
  GHOST: {
    title: "วิญญาณร้ายชนะ",
    story: "ไฟฉายดับลงทีละดวง คืนนี้อาคารเรียนมีผีเพิ่มขึ้นอีก",
    art: "endings/spirit.webp",
    fallback: ROLES.GHOST.art,
  },
  TROUBLEMAKER: {
    title: "เด็กมีปัญหาชนะ",
    story: "เปิดฝาไหมาเจอแต่เสียงหัวเราะ พวกคุณโดนหลอกเข้าเต็ม ๆ",
    art: "endings/troublemaker.webp",
    fallback: ROLES.TROUBLEMAKER.art,
  },
};

export const PHASE_NAMES: Record<Phase, string> = {
  LOBBY: "ห้องรอ",
  ROLE_REVEAL: "รับบท",
  GHOST_SETUP: "ไฟดับ",
  QUESTION: "ตั้งคำถาม",
  REVIEW: "คัดคำถาม",
  NIGHT: "กลางคืน",
  ANSWER: "รอสัญญาณ",
  DISCUSS: "อภิปราย",
  ROOM_VOTE: "เลือกห้อง",
  ROOM_RESULT: "เปิดประตู",
  TRACE_NIGHT: "กลางคืน",
  TRACE_HINT: "ร่องรอย",
  JAR_VOTE: "โหวตลงไห",
  JAR_RESULT: "ปิดฝาไห",
  GAME_OVER: "จบเกม",
};

export const TIMER_NAMES: Record<keyof Timers, string> = {
  roleReveal: "ดูบท",
  question: "ตั้งคำถาม",
  review: "คัดคำถาม",
  night: "กลางคืน",
  answer: "วิญญาณเด็กใบ้",
  discuss: "อภิปราย",
  vote: "โหวตแต่ละครั้ง",
};

export const TIMER_PRESET_NAMES: Record<TimerPreset, string> = {
  FAST: "เร็ว",
  NORMAL: "ปกติ",
  SLOW: "สบาย ๆ",
};

export function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** One line under the header: what this player should do now. */
export function taskFor(game: PlayerView): string {
  const { me } = game;
  const isChild = me.private.role === "LOST_CHILD";
  if (game.phase === "GAME_OVER") return "เปิดบทของทุกคนแล้ว";
  if (me.status === "KIDNAPPED") return "คุณถูกลักพาตัว ห้ามพูดจนกว่าจะมีคนมาช่วย";
  if (me.status === "ELIMINATED") return "คุณออกจากเกมแล้ว ดูเงียบ ๆ ห้ามบอกใบ้";
  switch (game.phase) {
    case "ROLE_REVEAL":
      return "กดค้างที่การ์ดเพื่อดูบท อย่าให้ใครเห็นจอ";
    case "GHOST_SETUP":
      return isChild ? "รอวิญญาณร้ายซ่อนตัวคุณ" : "ทุกคนแตะห้องบนจอ จะได้ไม่มีใครรู้ว่าใครเป็นผี";
    case "QUESTION":
      if (isChild) return "รอคำถามจากเพื่อน ๆ";
      if (me.private.role === "DOG") return "หมาพิมพ์คำถามไม่ได้ ทำหน้าน่าสงสัยไปก่อน";
      return "เขียนคำถามถึงวิญญาณเด็ก 1 ข้อ ไม่มีใครรู้ว่าใครถาม";
    case "REVIEW":
      return isChild ? "ปฏิเสธข้อที่ผิดกฎ ข้อที่เหลือจะใช้ต่อ" : "วิญญาณเด็กกำลังคัดคำถามที่ผิดกฎออก";
    case "NIGHT":
    case "TRACE_NIGHT":
      return isChild ? "ยังไม่ต้องพิมพ์ ช่วงถัดไปจะมีช่องให้ใบ้" : "เลือก 1 อย่างแล้วกดยืนยัน อย่าให้ใครเห็นจอ";
    case "ANSWER":
      return isChild ? "ใบ้ให้ครบจำนวนคำ ห้ามใช้ชื่อคนหรือชื่อห้อง" : "วิญญาณเด็กกำลังส่งสัญญาณมา";
    case "DISCUSS":
      if (isChild) return "ฟังเงียบ ๆ ห้ามพูดหรือทำท่าใบ้";
      if (me.private.role === "DOG") return "ห้ามพูด ใช้ปุ่มเห่า หอน หรือไปนั่งข้างใครแทน";
      return "คุยกันว่าคำใบ้หมายถึงอะไร และใครน่าสงสัย";
    case "ROOM_VOTE":
      if (!me.canVote) return "คุณไม่มีสิทธิ์โหวตรอบนี้";
      if (game.isLastChance) return "โอกาสสุดท้าย ต้องเลือกให้ถูกห้อง";
      return "แตะห้องที่คิดว่าเพื่อนอยู่ เปลี่ยนใจได้จนหมดเวลา";
    case "ROOM_RESULT":
      return "ดูว่าหลังประตูมีอะไร";
    case "TRACE_HINT":
      return isChild ? "ใบ้ 1 คำ เรื่องห้องจริงหรือห้องหลอก" : "วิญญาณเด็กกำลังทิ้งร่องรอย 1 คำ";
    case "JAR_VOTE":
      if (!me.canVote) return "คุณไม่มีสิทธิ์โหวตรอบนี้";
      if (game.isLastChance) return "โอกาสสุดท้าย จับวิญญาณร้ายให้ได้";
      return "แตะคนที่คิดว่าเป็นวิญญาณร้าย เปลี่ยนใจได้จนหมดเวลา";
    case "JAR_RESULT":
      return "ฝาไหปิดแล้ว";
    default:
      return "";
  }
}
