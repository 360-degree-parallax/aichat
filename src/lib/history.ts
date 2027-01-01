import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
let client: ReturnType<typeof postgres> | undefined;
export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("Run npm run local");
  client ??= postgres(url, { max: 3, prepare: false, idle_timeout: 10 });
  return drizzle(client);
}
export async function identity(request: Request) {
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
  return data.user;
}
export async function owner(request: Request) {
  return (await identity(request))?.id;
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
