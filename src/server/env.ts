/** Dev tools can show secrets, so a production server refuses to run with them. */
export function devToolsEnabled(): boolean {
  if (process.env.DEV_TOOLS !== "1") return false;
  if (process.env.NODE_ENV === "production") {
    throw new Error("DEV_TOOLS=1 is not allowed when NODE_ENV=production");
  }
  return true;
}
