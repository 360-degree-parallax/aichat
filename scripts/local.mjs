import { createServer } from "node:net";
import { execFileSync, spawn } from "node:child_process";
const run = (cmd, args, stdio = "inherit") =>
  execFileSync(cmd, args, {
    stdio,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
process.env.NEXT_TELEMETRY_DISABLED = "1";
process.env.SUPABASE_TELEMETRY_DISABLED = "1";
const testing = process.argv.includes("--test");
const start = ["start"];
if (testing) {
  const probe = createServer();
  await new Promise((resolve, reject) =>
    probe.once("error", reject).listen(3000, "127.0.0.1", resolve),
  );
  probe.close();
  start.push(
    "--exclude",
    "realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor,storage-api",
  );
}
run("supabase", start, ["inherit", "ignore", "inherit"]);
const s = JSON.parse(
  run("supabase", ["status", "-o", "json"], ["ignore", "pipe", "inherit"]),
);
if (!s.DB_URL || !s.API_URL || !s.ANON_KEY)
  throw Error("Check supabase status");
Object.assign(process.env, {
  ...(s.SERVICE_ROLE_KEY
    ? { SUPABASE_SERVICE_ROLE_KEY: s.SERVICE_ROLE_KEY }
    : {}),
  DATABASE_URL: s.DB_URL,
  NEXT_PUBLIC_SUPABASE_URL: s.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: s.ANON_KEY,
});
if (!testing) {
  run("next", ["dev", "--hostname", "127.0.0.1"]);
} else {
  if (
    !s.SERVICE_ROLE_KEY ||
    ![s.DB_URL, s.API_URL].every((url) =>
      ["127.0.0.1", "localhost"].includes(new URL(url).hostname),
    )
  )
    throw Error("Tests require a local Supabase stack and service key");
  const health = await fetch(new URL("/auth/v1/health", s.API_URL), {
    headers: { apikey: s.ANON_KEY },
    signal: AbortSignal.timeout(10000),
  });
  if (!health.ok)
    throw Error("Local Supabase Auth unavailable: " + health.status);
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3000",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        CHAT_MODE: "mock",
        TOSS_MODE: "off",
        AD_CHAT_ENABLED: "false",
        NEXT_PUBLIC_AD_CHAT: "false",
      },
    },
  );
  try {
    const deadline = Date.now() + 120000;
    for (;;) {
      if (
        server.exitCode !== null ||
        server.signalCode ||
        Date.now() > deadline
      )
        throw Error("Local Next.js server did not start on port 3000");
      const response = await fetch("http://127.0.0.1:3000/api/chat", {
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (response?.status === 401 && server.exitCode === null) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    run(process.execPath, ["--test", "tests/*.mjs"]);
  } finally {
    server.kill("SIGTERM");
  }
}
