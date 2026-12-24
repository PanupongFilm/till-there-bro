import { devToolsEnabled } from "@/server/env";
import { Home } from "@/ui/home";

export default function Page() {
  return <Home devTools={devToolsEnabled()} />;
}
