import { readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Adds one bot to the lobby. The host removes bots the same way as people. */
export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/bots">) {
  return respond(async () =>
    getRoomService().addBot(await readCode(ctx.params), readToken(request)),
  );
}
