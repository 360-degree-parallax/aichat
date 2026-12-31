import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
let client: ReturnType<typeof postgres> | undefined;
export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("Run npm run local");
  client ??= postgres(url, { max: 3, prepare: false, idle_timeout: 10 });
  return drizzle(client);
}
export async function owner(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const auth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await auth.auth.getUser(token);
  return data.user?.id;
}
export async function history(id: string) {
  const rows = await database().execute<{ question: string; answer: string }>(
    sql`select question,answer from demo_turns where owner_id=${id} and status='complete' order by id desc limit 12`,
  );
  return rows.reverse().flatMap((t) => [
    { role: "user" as const, content: t.question },
    { role: "assistant" as const, content: t.answer },
  ]);
}
