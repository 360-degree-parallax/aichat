import postgres from "postgres";
const e = process.env;
function check(name, ok) {
  console.log(ok ? "PASS" : "FAIL", name);
  if (!ok) process.exitCode = 1;
}
function valid(value, protocol) {
  try {
    const u = new URL(value);
    return (
      protocol.includes(u.protocol) &&
      !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) &&
      (u.protocol === "https:"
        ? !u.username && !u.password
        : u.searchParams.get("sslmode") === "verify-full")
    );
  } catch {
    return false;
  }
}
check("Supabase HTTPS", valid(e.NEXT_PUBLIC_SUPABASE_URL, ["https:"]));
check(
  "server and public auth keys",
  e.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    e.SUPABASE_SERVICE_ROLE_KEY &&
    e.NEXT_PUBLIC_SUPABASE_ANON_KEY !== e.SUPABASE_SERVICE_ROLE_KEY,
);
check(
  "public environment",
  !Object.keys(e).some(
    (k) =>
      k.startsWith("NEXT_PUBLIC_") &&
      (/SECRET|SERVICE_ROLE|DATABASE|PASSWORD|ANTHROPIC|GOOGLE_APPLICATION_CREDENTIALS|PRIVATE_KEY|VERTEX_API_KEY/.test(
        k,
      ) ||
        [
          "SUPABASE_SERVICE_ROLE_KEY",
          "DATABASE_URL",
          "TOSS_SECRET_KEY",
          "ANTHROPIC_API_KEY",
          "IP_HASH_SECRET",
        ].some((n) => e[n] && e[k]?.includes(e[n]))),
  ),
);
check("admin MFA", e.ADMIN_MFA === "required");
check(
  "trusted ingress",
  /^[a-z0-9-]+$/i.test(e.TRUSTED_IP_HEADER || "") &&
    e.IP_HASH_SECRET?.length >= 32,
);
for (const k of [
  "API_IP_RPM",
  "API_USER_RPM",
  "AI_IP_RPM",
  "AI_USER_RPM",
  "AI_DAILY_KRW",
  "AI_MONTHLY_KRW",
  "PRIVACY_EVENT_DAYS",
  "PRIVACY_REPORT_DAYS",
]) {
  const n = Number(e[k]);
  check(
    k,
    Number.isSafeInteger(n) &&
      n >= (k === "PRIVACY_EVENT_DAYS" ? 2 : 1) &&
      n <= (k.startsWith("PRIVACY") ? 3650 : k.startsWith("API") ? 1e6 : 1e9),
  );
}
check("privacy enabled", e.PRIVACY_ENABLED === "true");
check(
  "legal notices",
  ["OPERATOR", "CONTACT", "EFFECTIVE_DATE", "TRANSFERS", "RETENTION"].every(
    (k) => e["LEGAL_" + k]?.trim(),
  ),
);
check("AI mode", e.CHAT_MODE === "claude" && e.ANTHROPIC_API_KEY);
check(
  "payment mode",
  e.TOSS_MODE === "live" &&
    e.TOSS_SECRET_KEY?.startsWith("live_sk_") &&
    e.TOSS_CLIENT_KEY?.startsWith("live_ck_"),
);
const tls = valid(e.DATABASE_URL, ["postgres:", "postgresql:"]);
check("database TLS", tls);
if (tls) {
  let db;
  try {
    db = postgres(e.DATABASE_URL, {
      max: 1,
      prepare: false,
      connect_timeout: 5,
      onnotice: () => {},
    });
    const [row] =
      await db`select not exists(select from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and not relrowsecurity) rls,
 not exists(select from pg_roles where rolname=current_user and rolsuper) restricted,
 not exists(select from (values('api_windows'),('payment_evidence'),('closing_history'),('admin_access'),('reports')) t(name)
 cross join (values('anon'),('authenticated')) r(role_name)
 where has_table_privilege(role_name::name,('public.'||name)::text,'SELECT,INSERT,UPDATE,DELETE')) private`;
    for (const [key, val] of Object.entries(row)) check(key, val);
    const [admins] =
      await db`select not exists(select from (select id from admin_access union select id from moderators) a where not exists(select from auth.mfa_factors f where f.user_id=a.id and f.status='verified' and f.factor_type='totp')) enrolled`;
    check("admin enrollment", admins.enrolled);
  } catch {
    check("database inspection", false);
  } finally {
    await db?.end();
  }
}
if (e.VERTEX_PRICES && e.VERTEX_PRICES.trim() !== "{}") {
  try {
    const prices = JSON.parse(e.VERTEX_PRICES);
    const rates = JSON.parse(e.MODEL_RATES_USD);
    const ids = Object.keys(prices);
    check(
      "Vertex configuration",
      e.GOOGLE_VERTEX_PROJECT &&
        !e.GOOGLE_VERTEX_API_KEY &&
        ["global", "us", "eu"].includes(e.GOOGLE_VERTEX_LOCATION || "global") &&
        ids.length > 0 &&
        ids.every(
          (id) =>
            /^gemini-(3\.(8-flash|5-flash(-lite)?|1-flash-lite)|4-(neon|argon|carbon|hydrogen))$/.test(
              id,
            ) &&
            Number.isInteger(prices[id].base) &&
            prices[id].base > 0 &&
            Number.isInteger(prices[id].step) &&
            prices[id].step >= 0 &&
            ["input", "output", "read", "write"].every(
              (k) =>
                Number.isFinite(rates[id][k]) &&
                rates[id][k] >= (k === "write" ? 0 : 0.001),
            ),
        ),
    );
  } catch {
    check("Vertex configuration", false);
  }
}
