import { sql } from "drizzle-orm";
import { network, needsMfa, elevated, safeLog } from "./security";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
let client: ReturnType<typeof postgres> | undefined;
export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("Run npm run local");
  const max = Number(process.env.DB_POOL_MAX ?? 3);
  if (!Number.isInteger(max) || max < 1 || max > 20)
    throw Error("Invalid DB_POOL_MAX");
  client ??= postgres(url, {
    max,
    prepare: false,
    idle_timeout: 10,
    // The pooler can stall for good when queries overlap on one connection.
    max_pipeline: 1,
    onnotice: () => {},
  });
  return drizzle(client);
}
export async function identity(request: Request, admin = false) {
  const denied = await throttle(request);
  if (denied) return denied;
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const auth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await auth.auth.getUser(token).catch(() => {
    safeLog("auth_failed");
    return { data: { user: null } };
  });
  if (data.user) {
    const limited = await throttle(request, data.user.id);
    if (limited) return limited;
    if (admin && needsMfa() && !elevated(token, data.user)) {
      return Response.json({ error: "mfa_required" }, { status: 403 });
    }
  }
  return data.user;
}
export async function owner(request: Request, admin = false) {
  const result = await identity(request, admin);
  return result instanceof Response ? result : result?.id;
}
export function verified(account: {
  is_anonymous?: boolean;
  email_confirmed_at?: string;
  phone_confirmed_at?: string;
}) {
  return (
    !account.is_anonymous &&
    !!(account.email_confirmed_at || account.phone_confirmed_at)
  );
}

export async function throttle(req: Request, user?: string, webhook = false) {
  try {
    const subject = user
      ? "user:" + user
      : (webhook ? "hook:" : "ip:") + network(req);
    const limit = Number(
      user
        ? (process.env.API_USER_RPM ?? 180)
        : (process.env.API_IP_RPM ?? 600),
    );
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000000)
      throw Error();
    const rows = await database().execute(sql`
    insert into api_windows as w(subject,expires,hits)
    values(${subject},clock_timestamp()+interval '60 seconds',1)
    on conflict(subject) do update set
      hits=case when w.expires<=statement_timestamp() then 1 else w.hits+1 end,
      expires=case when w.expires<=statement_timestamp() then clock_timestamp()+interval '60 seconds' else w.expires end
    where w.expires<=statement_timestamp() or w.hits<${limit} returning 1`);
    if (!rows.length)
      return Response.json(
        { error: "rate_limit" },
        { status: 429, headers: { "Retry-After": "60" } },
      );
  } catch (error) {
    safeLog("rate_store_failed", error);
    return Response.json({ error: "temporarily_unavailable" }, { status: 503 });
  }
}
