import type { Metadata } from "next";
import { devToolsEnabled } from "@/server/env";
import { GAME_TITLE } from "@/ui/copy";
import { RoomGate } from "@/ui/room-gate";

export async function generateMetadata({ params }: PageProps<"/r/[code]">): Promise<Metadata> {
  const title = `ห้อง ${(await params).code.toUpperCase()} | ${GAME_TITLE}`;
  return { title, openGraph: { title, description: "แตะเพื่อเข้าห้อง ตั้งชื่อเล่นแล้วเล่นได้เลย" } };
}

export default async function Page({ params }: PageProps<"/r/[code]">) {
  const code = (await params).code.toUpperCase();
  return <RoomGate key={code} code={code} devTools={devToolsEnabled()} />;
}
