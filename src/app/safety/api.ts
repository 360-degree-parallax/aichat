import { createClient } from "@supabase/supabase-js";
let instance: ReturnType<typeof createClient> | undefined;
export async function session(create = false) {
  instance ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  return (
    (await instance.auth.getSession()).data.session ??
    (create ? (await instance.auth.signInAnonymously()).data.session : null)
  );
}
export async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  const token = (await session(path === "safety" && !!body))?.access_token;
  if (!token) throw Error("로그인 후 이용해 주세요.");
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (
    r.status === 403 &&
    path === "admin" &&
    (await r.json().catch(() => null))?.error === "mfa_required"
  )
    throw Error("FEVER 운영에서 2단계 인증을 먼저 완료해 주세요.");
  if (!r.ok)
    throw Object.assign(
      Error(
        (
          {
            400: "입력값을 확인하고 새로고침해 주세요.",
            401: "로그인이 필요해요.",
            403:
              path === "safety"
                ? "만 19세 이상만 이용할 수 있어요."
                : "이 작업을 수행할 권한이 없어요.",
            404: "대상을 찾을 수 없어요.",
            409: "대상이 변경됐거나 이미 처리됐어요. 새로고침해 주세요.",
            428: "이용 확인을 먼저 진행해 주세요.",
            429: "요청 한도에 도달했어요. 잠시 뒤 다시 시도해 주세요.",
          } as Record<number, string>
        )[r.status] || "요청에 실패했어요. 다시 시도해 주세요.",
      ),
      { status: r.status },
    );
  return r.status === 204 ? null : r.json();
}
