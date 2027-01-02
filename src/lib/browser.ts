"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
let client: ReturnType<typeof createClient> | undefined;
export function auth() {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  return client.auth;
}
export const codeWanted = "fever:code";
export class Failure extends Error {
  constructor(
    public status: number,
    public body: { error?: string; problems?: string[] } = {},
  ) {
    super("HTTP " + status);
  }
}
// With a place to go on to, turning back leads to where the reader was.
export function confirmPolicy(to?: string) {
  const next = to ?? location.pathname + location.search;
  const url = "/safety?next=" + encodeURIComponent(next);
  if (to) location.assign(url);
  else location.replace(url);
}
export async function request(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  const token = (await auth().getSession()).data.session?.access_token;
  // Anyone may look around. Doing something takes an account.
  if (!token && method !== "GET") {
    confirmPolicy();
    throw new Failure(401);
  }
  const file = body instanceof Blob;
  const response = await fetch("/api/" + path, {
    method,
    signal,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body === undefined
        ? {}
        : { "Content-Type": file ? body.type : "application/json" }),
    },
    body: body === undefined ? undefined : file ? body : JSON.stringify(body),
  }).catch((e) => {
    throw signal?.aborted ? e : new Failure(0);
  });
  // New terms need a confirmation first. Leaving the service does not.
  if (response.status === 428 && location.pathname !== "/me") confirmPolicy();
  if (!response.ok) {
    const why = await response.json().catch(() => undefined);
    // The studio asks for the code in place of the page.
    if (why?.error === "mfa_required") dispatchEvent(new Event(codeWanted));
    throw new Failure(response.status, why);
  }
  return response;
}
const patience = 15_000;
export async function call<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  // Reading never takes this long. Without an end the page would wait forever.
  // Writing may, since an answer is being made.
  const late = method === "GET" ? AbortSignal.timeout(patience) : undefined;
  try {
    const response = await request(path, method, body, late);
    return response.status === 204 ? (undefined as T) : await response.json();
  } catch (e) {
    throw late?.aborted && !(e instanceof Failure) ? new Failure(504) : e;
  }
}

// Images need the account token, so they are fetched once and kept as blobs.
const pictures = new Map<string, Promise<string>>();
// Also used for sounds.
export function assetUrl(id: string) {
  let load = pictures.get(id);
  if (!load) {
    load = request("assets?id=" + id)
      .then((r) => r.blob())
      .then((b) => URL.createObjectURL(b));
    pictures.set(id, load);
    load.catch(() => pictures.delete(id));
  }
  return load;
}
export function useImage(id?: string | null) {
  const [state, set] = useState<{ id?: string; url: string | null }>({
    url: null,
  });
  useEffect(() => {
    if (!id) return;
    let on = true;
    assetUrl(id).then(
      (url) => on && set({ id, url }),
      () => on && set({ id, url: null }),
    );
    return () => {
      on = false;
    };
  }, [id]);
  return state.id === id ? state.url : null;
}
export type Kind = "portrait" | "expression" | "background" | "cover" | "media";
export async function uploadAudio(file: File, name: string) {
  const q = new URLSearchParams({ kind: "audio", name, alt: name });
  const e = await request("assets?" + q, "POST", file).catch((e) => e);
  if (!(e instanceof Response))
    throw e instanceof Failure && (e.status === 413 || e.status === 415)
      ? Error(
          e.status === 413
            ? "4MB보다 커요. 4분 안쪽의 MP3로 줄여 주세요."
            : "MP3, M4A, OGG, WAV만 올릴 수 있어요.",
        )
      : e;
  return ((await e.json()) as { id: string }).id;
}
const gifLimit = 4 * 1024 * 1024;
export async function uploadImage(file: File, kind: Kind, name: string) {
  // The host turns a bigger one away before our own answer.
  if (file.type === "image/gif" && kind === "cover" && file.size > gifLimit)
    throw new Failure(413, { error: "gif_large" });
  const title = Array.from(name.trim() || "이미지")
    .slice(0, 60)
    .join("");
  const q = new URLSearchParams({ kind, name: title, alt: title });
  return (await (await request("assets?" + q, "POST", file)).json()) as {
    id: string;
    transparent: boolean;
  };
}
const reasons: Record<string, string> = {
  unsupported_request: "이 요청은 보낼 수 없어요. 재화는 차감되지 않았어요. 입력이나 메모를 수정해 주세요.",
  gif_large:
    "움직이는 그림이 너무 크거나 길어요. 4MB 이하로, 크기나 길이를 줄여 주세요.",
  busy: "앞선 대답이 아직 끝나지 않았어요.",
  blocked: "지금은 할 수 없는 행동이에요. 엠버는 쓰지 않았어요.",
  cooldown: "잠시 뒤에 다시 시도해 주세요.",
  trial_limit: "오늘 이 인터넷에서 쓸 수 있는 무료 대화를 모두 썼어요.",
  daily_rate: "오늘 쓸 수 있는 횟수를 모두 썼어요.",
  suspended: "이용이 제한된 계정이에요. 마이의 이용 안내에서 확인해 주세요.",
  mfa_required: "인증 앱의 코드를 먼저 넣어 주세요.",
  paused: "AI 대화를 잠시 멈췄어요. 나중에 다시 시도해 주세요.",
};
export function explain(e: unknown) {
  if (!(e instanceof Failure)) return "문제가 생겼어요. 다시 시도해 주세요.";
  if (e.body?.error && reasons[e.body.error]) return reasons[e.body.error];
  return (
    {
      0: "인터넷 연결을 확인해 주세요.",
      401: "로그인이 풀렸어요. 다시 로그인해 주세요.",
      402: "엠버와 플레어가 부족해요.",
      403: "이 계정으로는 열 수 없어요. 계정을 확인해 주세요.",
      409: "다른 곳에서 먼저 바뀌었어요. 새로고침해 주세요.",
      413: "내용이 너무 커요. 15MB 이하 이미지나 짧은 글로 줄여 주세요.",
      415: "PNG, JPG, WebP 이미지만 올릴 수 있어요. 움직이는 그림은 썸네일에만 돼요.",
      428: "이용 확인을 먼저 해 주세요.",
      429: "요청이 많아요. 잠시 뒤에 다시 시도해 주세요.",
      503: "지금은 답을 만들 수 없어요. 30초쯤 뒤에 다시 시도해 주세요.",
      504: "답이 늦어지고 있어요. 잠시 뒤에 다시 시도해 주세요.",
    }[e.status] ?? "문제가 생겼어요. 다시 시도해 주세요."
  );
}
