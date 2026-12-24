import { readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/start">) {
  return respond(async () =>
    getRoomService().start(await readCode(ctx.params), readToken(request)),
  );
}
