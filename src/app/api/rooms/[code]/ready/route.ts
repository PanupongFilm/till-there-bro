import { readBody, readCode, readToken, readySchema, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Says that this player is done talking, or takes it back. */
export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/ready">) {
  return respond(async () => {
    const code = await readCode(ctx.params);
    const { phaseId, isReady } = await readBody(request, readySchema);
    return getRoomService().setReady(code, readToken(request), phaseId, isReady);
  });
}
