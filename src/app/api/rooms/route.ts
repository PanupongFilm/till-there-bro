import { nameSchema, readBody, respond } from "@/server/http";
import { getRoomService } from "@/server/service";

export function POST(request: Request) {
  return respond(async () => {
    const { name } = await readBody(request, nameSchema);
    return getRoomService().create(name);
  });
}
