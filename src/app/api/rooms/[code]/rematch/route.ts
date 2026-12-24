import { readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/rematch">) {
  return respond(async () =>
    getRoomService().rematch(await readCode(ctx.params), readToken(request)),
  );
}
