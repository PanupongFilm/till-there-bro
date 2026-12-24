"use client";

import { type ReactNode, useState } from "react";
import { ROLES as ROLE_IDS, ROOM_IDS, RULES } from "@/game/config";
import { ROLES, ROOM_ART } from "./copy";
import { ROOM_ICONS } from "./icons";
import { Art, RolePortrait, roomName } from "./parts";
import { Sheet } from "./sheet";

export function RulesButton({ className, children = "กฎย่อ" }: { className: string; children?: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {isOpen && (
        <Sheet title="กฎย่อ" onClose={() => setOpen(false)}>
          <Rules />
        </Sheet>
      )}
    </>
  );
}

function Rules() {
  const { rounds, questions, hints } = RULES;
  return (
    <div className="grid gap-6">
      <section>
        <h3 className="font-semibold text-lamp">เป้าหมาย</h3>
        <p>
          หาห้องที่เพื่อนถูกซ่อน และโหวตวิญญาณร้ายลงไห ทำได้ทั้งสองอย่างฝั่งนักเรียนชนะ
          ถ้าได้แค่อย่างเดียว มีโอกาสแก้ตัว 1 ครั้ง
        </p>
      </section>
      <section>
        <h3 className="font-semibold text-lamp">ช่วงสืบ {rounds} รอบ</h3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>ส่งคำถามคนละ {questions.perPlayer} ข้อ ใช้จริงไม่เกิน {questions.maxPerRound} ข้อ</li>
          <li>กลางคืน แต่ละบทแอบใช้ความสามารถ</li>
          <li>วิญญาณเด็กใบ้ข้อละ {hints.minWords}–{hints.maxWords} คำ ตัวอักษรบางส่วนจะหายไป</li>
          <li>คุยกันว่าหมายถึงอะไร วิญญาณร้ายอาจป่วนคำใบ้ได้</li>
        </ol>
      </section>
      <section>
        <h3 className="font-semibold text-lamp">คำถามที่ห้ามถาม</h3>
        <p>คำถามใช่หรือไม่ คำถามที่มีตัวเลือกให้ คำถามที่ซ้ำรอบก่อน และการถามชื่อ นามสกุล หรือที่นั่ง</p>
      </section>
      <section>
        <h3 className="font-semibold text-lamp">ช่วงตัดสิน</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>โหวตห้องที่จะไป ห้องจริงคือเจอเพื่อน</li>
          <li>ห้องหลอกอาจทำให้ 1 คนหลุดออกจากเกม แล้วเลือกใหม่ได้อีกครั้ง</li>
          <li>ห้องร่องรอยได้คำใบ้เพิ่ม 1 คำ เลือกใหม่ได้ครั้งเดียว</li>
          <li>จากนั้นโหวต 1 คนลงไห ถ้าเสมอให้โหวตใหม่ ถ้ายังเสมอระบบสุ่มให้</li>
        </ul>
      </section>
      <section>
        <h3 className="font-semibold text-lamp">ห้องทั้งหมด {ROOM_IDS.length} ห้อง</h3>
        <p>วิญญาณร้ายเลือกห้องจริง 1 ห้องและห้องหลอก 1 ห้อง ที่เหลือเป็นห้องร่องรอย</p>
        <ul className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
          {ROOM_IDS.map((id) => (
            <li key={id} className="text-center text-sm leading-snug">
              <Art file={ROOM_ART[id]} alt="" icon={ROOM_ICONS[id]} className="mb-1 aspect-[3/2] rounded-md" />
              {roomName(id)}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-1 font-semibold text-lamp">บทบาท</h3>
        <dl className="divide-y divide-seam/60">
          {ROLE_IDS.map((id) => (
            <div key={id} className="flex gap-3 py-2.5">
              <RolePortrait role={id} className="size-16" />
              <div>
                <dt className="font-semibold">{ROLES[id].name}</dt>
                <dd className="text-mist">{ROLES[id].ability}</dd>
              </div>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-mist">เด็กมีปัญหามีเมื่อเล่น 7 คนขึ้นไป หมามีเมื่อเล่นครบ 8 คน</p>
      </section>
    </div>
  );
}
