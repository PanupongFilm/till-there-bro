// Checks a running server over real HTTP: node scripts/smoke.mjs <url>
// Opens one room with 8 players, starts it and reads every view. The room
// expires on its own after 6 hours.
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const times = [];

async function call(method, path, { token, body } = {}) {
  const startedAt = performance.now();
  const response = await fetch(`${base}/api/rooms${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const reply = await response.json().catch(() => ({ ok: false, code: "NOT_JSON" }));
  times.push(performance.now() - startedAt);
  if (!reply.ok) throw new Error(`${method} ${path}: ${response.status} ${reply.code}`);
  return reply;
}

function check(label, passed) {
  console.log(`${passed ? "ok  " : "FAIL"} ${label}`);
  if (!passed) process.exitCode = 1;
}

const host = await call("POST", "", { body: { name: "ทดสอบ 1" } });
const guests = await Promise.all(
  [2, 3, 4, 5, 6, 7, 8].map((n) =>
    call("POST", `/${host.code}/join`, { body: { name: `ทดสอบ ${n}` } }),
  ),
);
const tokens = [host, ...guests].map((player) => player.token);
const lobby = await call("GET", `/${host.code}/view`, { token: host.token });
check("เข้าห้องพร้อมกัน 7 คนแล้วอยู่ครบ 8 คน", lobby.view.members.length === 8);

await call("POST", `/${host.code}/start`, { token: host.token });
const views = await Promise.all(
  tokens.map((token) => call("GET", `/${host.code}/view`, { token })),
);
const roles = views.map((reply) => reply.view.game.me.private.role).sort();
check("แจกบทครบ 8 บท", roles.filter((role) => role === "STUDENT").length === 2);
check("ทุกคนอยู่ช่วงเดียวกัน", new Set(views.map((r) => r.view.game.phaseId)).size === 1);
check(
  "ผู้เล่นทั่วไปไม่เห็นว่าใครเป็นผี",
  views
    .filter((r) => !["GHOST", "LOST_CHILD"].includes(r.view.game.me.private.role))
    .every((r) => !JSON.stringify(r).includes("ghostId")),
);
const again = await call("GET", `/${host.code}/view?hash=${views[0].hash}`, {
  token: host.token,
});
check("ไม่ส่ง view ซ้ำเมื่อไม่มีอะไรเปลี่ยน", again.view === null);

times.sort((a, b) => a - b);
const at = (share) => Math.round(times[Math.floor((times.length - 1) * share)]);
console.log(`${times.length} requests, กลาง ${at(0.5)} ms, ช้าสุด ${at(1)} ms`);
