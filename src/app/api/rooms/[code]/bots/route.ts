import { devToolsEnabled } from "@/server/env";
import { RoomError } from "@/server/errors";
import { botsSchema, readBody, readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Fills the lobby with bots. Only answers when dev tools are on. */
export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/bots">) {
  return respond(async () => {
    if (!devToolsEnabled()) throw new RoomError("ROOM_NOT_FOUND");
    const code = await readCode(ctx.params);
    const { total } = await readBody(request, botsSchema);
    return getRoomService().addBots(code, readToken(request), total);
  });
}
