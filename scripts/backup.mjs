// Node 24. Only a disposable, network-isolated container receives restored SQL.
import postgres from "postgres";
import { spawn } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import { pipeline } from "node:stream/promises";
import { Writable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

process.umask(0o077);
const e = process.env,
  dir = e.BACKUP_DIR,
  key = Buffer.from(e.BACKUP_KEY || "", "hex");
const minutes = Number(e.BACKUP_INTERVAL_MINUTES || 360);
const image = e.BACKUP_VERIFY_IMAGE || "pgvector/pgvector:pg17";
const sql = await readFile(
  new URL("./release-check.sql", import.meta.url),
  "utf8",
);
const log = (event, data = {}) =>
  console.log(
    JSON.stringify({ event, time: new Date().toISOString(), ...data }),
  );
let phase = "configuration";
const warn = new Set([
  "needs_review",
  "in_flight",
  "orphan_reviews",
  "detached_orders",
  "stale_generations",
  "stale_turns",
  "exhausted",
  "unknown_costs",
  "recovery_due",
  "retry_exhausted",
  "blocked_closings",
]);
function check(rows) {
  const counts = Object.assign({}, ...rows);
  assert.ok("paid_charge_mismatch" in counts && "balance_mismatch" in counts);
  const issues = Object.entries(counts).filter(([, v]) => Number(v) !== 0);
  log("integrity", { counts });
  assert.ok(issues.every(([name]) => warn.has(name)));
  return issues.some(
    ([name]) => !["in_flight", "detached_orders"].includes(name),
  );
}
function run(bin, args, { input, output, env = {}, timeout = 1800000 } = {}) {
  const child = spawn(bin, args, {
    env: { PATH: e.PATH, HOME: e.HOME, ...env },
    timeout,
    stdio: ["pipe", "pipe", "ignore"],
  });
  let data = "";
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(Error("command failed")),
    );
  });
  const jobs = [done];
  if (input && typeof input !== "string")
    jobs.push(pipeline(...input, child.stdin));
  else {
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  }
  if (output) jobs.push(pipeline(child.stdout, ...output));
  else
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      data += chunk;
    });
  return Promise.all(jobs)
    .then(() => data.trim())
    .catch((err) => {
      child.kill();
      throw err;
    });
}
const docker = (args, opts) => run("docker", args, opts);
function connect() {
  assert.ok(e.DATABASE_URL);
  const url = new URL(e.DATABASE_URL);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    assert.equal(url.searchParams.get("sslmode"), "verify-full");
  return postgres(e.DATABASE_URL, {
    max: 1,
    prepare: false,
    onnotice: () => {},
    connect_timeout: 10,
  });
}
async function integrity() {
  const db = connect();
  try {
    phase = "source_integrity";
    return check((await db.unsafe(sql).simple()).flat());
  } finally {
    await db.end();
  }
}
const inventory = `select n.nspname||'.'||c.relname as name from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('auth','public') and c.relkind in ('r','p') and not c.relispartition order by name`;
const byName = (x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
function fingerprint(names) {
  assert.ok(
    [
      "auth.users",
      "public.ledger",
      "public.payment_orders",
      "public.chat_turns",
      "public.memory_segments",
      "public.assets",
    ].every((n) => names.includes(n)),
  );
  return names
    .map((name) => {
      assert.match(name, /^(public|auth)\.[a-z_][a-z0-9_]*$/);
      return `select '${name}' as name,count(*)::text as n,sum(('x'||substr(h,1,16))::bit(64)::bigint)::text as a,
    sum(('x'||substr(h,17,16))::bit(64)::bigint)::text as b from
    (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from ${name} t) d`;
    })
    .join(" union all ");
}
const settings =
  "set local timezone='UTC';set local row_security=off;set local bytea_output='hex';set local extra_float_digits=3;set local datestyle='ISO, YMD';";
async function sync(path) {
  const h = await open(path, "r");
  try {
    await h.sync();
  } finally {
    await h.close();
  }
}
async function dump() {
  phase = "snapshot";
  const db = connect();
  const id = new Date().toISOString().replaceAll(":", "-") + "-" + randomUUID();
  const tmp = join(dir, ".partial-" + id);
  try {
    await mkdir(tmp);
    await db.begin("isolation level repeatable read read only", async (tx) => {
      await tx.unsafe(settings).simple();
      const [{ snapshot }] = await tx`select pg_export_snapshot() snapshot`;
      const names = (await tx.unsafe(inventory)).map((x) => x.name).sort();
      const rows = await tx.unsafe(fingerprint(names));
      const iv = randomBytes(12);
      const meta = JSON.stringify({
        version: 1,
        id,
        iv: iv.toString("hex"),
        rows: [...rows].sort(byName),
      });
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(meta));
      const url = new URL(e.DATABASE_URL);
      const env = {
        PGPASSWORD: decodeURIComponent(url.password),
        PGHOST: url.hostname,
        PGPORT: url.port || "5432",
        PGUSER: decodeURIComponent(url.username),
        PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
        PGSSLMODE: url.searchParams.get("sslmode") || "prefer",
        PGCONNECT_TIMEOUT: "10",
      };
      const args = [
        "pg_dump",
        "--no-password",
        "--format=custom",
        "--lock-wait-timeout=30s",
        "--snapshot=" + snapshot,
      ];

      if (e.BACKUP_PG_CONTAINER) {
        assert.match(e.BACKUP_PG_CONTAINER, /^[a-zA-Z0-9][\w.-]*$/);
        assert.ok(["127.0.0.1", "localhost"].includes(url.hostname));
        env.PGHOST = "127.0.0.1";
        env.PGPORT = "5432";
        args.unshift(
          "docker",
          "exec",
          ...Object.keys(env).flatMap((k) => ["-e", k]),
          e.BACKUP_PG_CONTAINER,
        );
      }
      phase = "dump";
      await run(args.shift(), args, {
        env,
        output: [
          cipher,
          createWriteStream(join(tmp, "data.enc"), { flags: "wx" }),
        ],
      });
      await writeFile(
        join(tmp, "manifest.json"),
        JSON.stringify({ meta, tag: cipher.getAuthTag().toString("hex") }),
      );
      for (const path of ["data.enc", "manifest.json"])
        await sync(join(tmp, path));
      await sync(tmp);
    });
    await rename(tmp, join(dir, id));
    await sync(dir);
    log("encrypted", { id });
    return id;
  } finally {
    await db.end();
  }
}
const validId = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z-[a-f0-9-]{36}$/;
async function archive(id) {
  phase = "authenticate";
  assert.match(id, validId);
  const path = join(dir, id);
  const { meta, tag } = JSON.parse(
    await readFile(join(path, "manifest.json"), "utf8"),
  );
  const manifest = JSON.parse(meta);
  assert.equal(manifest.id, id);
  assert.equal(manifest.version, 1);
  const stream = () => {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(manifest.iv, "hex"),
      { authTagLength: 16 },
    );
    decipher.setAAD(Buffer.from(meta));
    decipher.setAuthTag(Buffer.from(tag, "hex"));
    return [createReadStream(join(path, "data.enc")), decipher];
  };
  await pipeline(
    ...stream(),
    new Writable({
      write(c, enc, cb) {
        cb();
      },
    }),
  );
  return { stream, rows: manifest.rows };
}
async function verify(id) {
  const start = Date.now();
  const { rows, stream } = await archive(id);
  phase = "sandbox";
  assert.match(image, /^[a-zA-Z0-9][a-zA-Z0-9.@_:/-]+$/);
  const cid = await docker([
    "run",
    "--pull=never",
    "-d",
    "--rm",
    "--log-driver=none",
    "--network=none",
    "--label",
    "lucid.recovery=verification",
    "--tmpfs",
    "/var/lib/postgresql/data:rw,nosuid,nodev",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    image,
  ]);
  assert.match(cid, /^[0-9a-f]{64}$/);
  const psql = (input, format = "-At") =>
    docker(
      [
        "exec",
        "-i",
        cid,
        "psql",
        "-Xq",
        format,
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "postgres",
      ],
      { input },
    );
  let warning;
  try {
    for (let n = 0; ; n++) {
      try {
        await docker([
          "exec",
          cid,
          "pg_isready",
          "-h",
          "127.0.0.1",
          "-U",
          "postgres",
        ]);
        break;
      } catch {
        if (n >= 60) throw Error();
        await sleep(500);
      }
    }
    phase = "restore";
    await psql(
      "create role anon;create role authenticated;create role service_role;",
    );
    await docker(
      [
        "exec",
        "-i",
        cid,
        "pg_restore",
        "--single-transaction",
        "--exit-on-error",
        "-U",
        "postgres",
        "-d",
        "postgres",
      ],
      { input: stream() },
    );
    phase = "compare";
    const names = (await psql(inventory)).split("\n").sort();
    assert.deepEqual(
      names,
      rows.map((r) => r.name),
    );
    const restored = await psql(
      "begin read only;" +
        settings +
        "select json_agg(x) from (" +
        fingerprint(names) +
        ") x;rollback;",
    );
    assert.deepEqual(JSON.parse(restored).sort(byName), rows);
    phase = "restored_integrity";
    const lines = (await psql(sql, "--csv")).split("\n");
    assert.equal(lines.length % 2, 0);
    const checks = [];
    for (let i = 0; i < lines.length; i += 2) {
      const values = lines[i + 1].split(",");
      checks.push(
        Object.fromEntries(lines[i].split(",").map((k, j) => [k, values[j]])),
      );
    }
    warning = check(checks);
  } finally {
    await docker(["rm", "-f", cid]);
  }
  const result = {
    id,
    tables: rows.length,
    elapsedMs: Date.now() - start,
    warning,
  };
  phase = "receipt";
  const temporary = join(dir, id, "verified-" + randomUUID() + ".tmp");
  await writeFile(temporary, JSON.stringify(result));
  await sync(temporary);
  await rename(temporary, join(dir, id, "verified.json"));
  await sync(join(dir, id));
  log("verified", result);
  return warning;
}
async function main() {
  const [, , mode, requested] = process.argv;
  if (mode === "check") return integrity();
  assert.ok(
    dir && isAbsolute(dir) && /^[a-fA-F0-9]{64}$/.test(e.BACKUP_KEY || ""),
  );
  if (["once", "worker"].includes(mode))
    await mkdir(dir, { recursive: true, mode: 0o700 });
  assert.equal((await stat(dir)).mode & 0o077, 0);
  assert.ok(Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440);
  if (mode === "health") {
    phase = "freshness";
    const id = (await readdir(dir))
      .filter((s) => validId.test(s))
      .sort()
      .at(-1);
    assert.ok(id);
    const report = JSON.parse(
      await readFile(join(dir, id, "verified.json"), "utf8"),
    );
    assert.equal(report.id, id);
    const started = Date.parse(
      id.slice(0, 13) + ":" + id.slice(14, 16) + ":" + id.slice(17, 24),
    );
    const ageMinutes = (Date.now() - started) / 60000;
    assert.ok(ageMinutes >= 0 && ageMinutes <= minutes + 30);
    await archive(id);
    log("recent", { id, ageMinutes, warning: report.warning });
    return report.warning;
  }
  if (mode === "verify" || mode === "export") {
    const id =
      requested ||
      (await readdir(dir))
        .filter((s) => validId.test(s))
        .sort()
        .at(-1);
    if (mode === "verify") return verify(id);
    assert.ok(requested && !process.stdout.isTTY);
    const { stream } = await archive(id);
    await pipeline(...stream(), process.stdout);
    return false;
  }
  assert.ok(["once", "worker"].includes(mode));
  do {
    const start = Date.now();
    const warning = await verify(await dump());
    if (mode === "once") return warning;
    await sleep(Math.max(60000, minutes * 60000 - (Date.now() - start)));
  } while (true);
}
try {
  if (await main()) process.exitCode = 2;
} catch {
  console.error(JSON.stringify({ event: "backup_failed", phase }));
  process.exitCode = 1;
}
