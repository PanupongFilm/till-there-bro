import { actionSchema, readBody, readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/action">) {
  return respond(async () => {
    const code = await readCode(ctx.params);
    const { phaseId, action } = await readBody(request, actionSchema);
    return getRoomService().act(code, readToken(request), phaseId, action);
  });
}
