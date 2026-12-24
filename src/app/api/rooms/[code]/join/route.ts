import { nameSchema, readBody, readCode, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request, ctx: RouteContext<"/api/rooms/[code]/join">) {
  return respond(async () => {
    const code = await readCode(ctx.params);
    const { name } = await readBody(request, nameSchema);
    return getRoomService().join(code, name);
  });
}
