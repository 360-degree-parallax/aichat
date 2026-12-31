"use client";
import { createClient } from "@supabase/supabase-js";

export class ApiError extends Error {
  // 0 means the request never reached the server.
  constructor(public status: number) {
    super(String(status));
  }
}

let client: ReturnType<typeof createClient> | undefined;
let signing: Promise<string> | undefined;
async function token() {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const current = (await client.auth.getSession()).data.session;
  if (current) return current.access_token;
  // Several requests start together on a first visit; make one account.
  signing ??= client.auth
    .signInAnonymously()
    .then(({ data }) => {
      if (!data.session) throw new ApiError(401);
      return data.session.access_token;
    })
    .finally(() => (signing = undefined));
  return signing;
}

export async function api(path: string, method = "GET", body?: unknown) {
  let response: Response;
  const request = async () =>
    fetch("/api/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + (await token()),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  try {
    response = await request();
    // Renew once. Never sign out here: an anonymous account and its rooms
    // could not be recovered. A dead session is cleared by the refresh itself.
    if (response.status === 401) {
      await client?.auth.refreshSession();
      response = await request();
    }
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(0);
  }
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

export const statusOf = (error: unknown) =>
  error instanceof ApiError ? error.status : 0;

export function errorText(
  error: unknown,
  fallback = "잠시 후 다시 해 주세요.",
) {
  const status = statusOf(error);
  if (status === 0) return "연결이 안 돼요. 잠시 후 다시 해 주세요.";
  if (status === 401) return "로그인이 끊겼어요. 새로고침해 주세요.";
  return fallback;
}
