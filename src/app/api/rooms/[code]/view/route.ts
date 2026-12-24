import { readCode, readToken, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

/** Pass `?hash=` from the last reply to get `view: null` when nothing changed. */
export function GET(request: Request, ctx: RouteContext<"/api/rooms/[code]/view">) {
  return respond(async () => {
    const known = new URL(request.url).searchParams.get("hash") ?? undefined;
    return getRoomService().view(await readCode(ctx.params), readToken(request), known);
  });
}
