import { execFileSync } from "node:child_process";
const run = (cmd, args, stdio = "inherit") =>
  execFileSync(cmd, args, {
    stdio,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
process.env.NEXT_TELEMETRY_DISABLED = "1";
process.env.SUPABASE_TELEMETRY_DISABLED = "1";
run("supabase", ["start"], ["inherit", "ignore", "inherit"]);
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
run("next", ["dev", "--hostname", "127.0.0.1"]);
