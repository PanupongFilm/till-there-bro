import { readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/cancel">) {
  return respond(async () =>
    getRoomService().cancel(await readCode(ctx.params), readToken(request)),
  );
}
