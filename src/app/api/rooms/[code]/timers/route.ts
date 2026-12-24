import { readBody, readCode, readToken, respond, timersSchema } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Sets how long each phase lasts, before the game starts. */
export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/timers">) {
  return respond(async () => {
    const code = await readCode(ctx.params);
    const timers = await readBody(request, timersSchema);
    return getRoomService().setTimers(code, readToken(request), timers);
  });
}
