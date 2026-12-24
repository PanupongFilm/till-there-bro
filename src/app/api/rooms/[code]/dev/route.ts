import { devToolsEnabled } from "@/server/env";
import { RoomError } from "@/server/errors";
import { devSchema, readBody, readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Shortcuts for testing alone. Only answers when dev tools are on. */
export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/dev">) {
  return respond(async () => {
    if (!devToolsEnabled()) throw new RoomError("ROOM_NOT_FOUND");
    const code = await readCode(ctx.params);
    const command = await readBody(request, devSchema);
    const token = readToken(request);
    if (command.type === "STATE") return { state: await getRoomService().devState(code, token) };
    return getRoomService().dev(code, token, command);
  });
}
