import { leaveSchema, readBody, readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/leave">) {
  return respond(async () => {
    const code = await readCode(ctx.params);
    const { playerId } = await readBody(request, leaveSchema);
    return getRoomService().leave(code, readToken(request), playerId);
  });
}
