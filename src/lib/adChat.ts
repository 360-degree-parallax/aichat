// Server only. Monetary budgets are in thousandths of a won.
export const adChat = {
  model: "qwen/qwen3-30b-a3b-instruct-2507",
  input: 800,
  output: 150,
  reserve: 300,
  dailyAds: 10,
  dailyTurns: 53,
} as const;

// Available funds must already exclude fixed costs and outstanding grants.
// Quote only. Atomically reserve the full quote before showing an ad.
export function rewardTurns(
  ecpmUsd: number,
  wonPerUsd: number,
  available: number,
  adsToday: number,
  grantedToday: number,
) {
  if (
    ![ecpmUsd, wonPerUsd].every((n) => Number.isFinite(n) && n > 0) ||
    ![available, adsToday, grantedToday].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    adsToday >= adChat.dailyAds
  )
    return 0;
  const revenue = ecpmUsd * wonPerUsd;
  if (!Number.isFinite(revenue)) return 0;
  return Math.max(
    0,
    Math.min(
      5,
      adChat.dailyTurns - grantedToday,
      Math.floor(Math.min(revenue / 2, available) / adChat.reserve),
    ),
  );
}

type Message = { role: "system" | "user" | "assistant"; content: string };

// Budget the complete prompt, including message framing.
export async function requestAdChat(
  messages: readonly Message[],
  count: (prompt: readonly Message[]) => number,
) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key || !messages.length) throw new Error("Ad chat unavailable");
  const tokens = count(messages);
  if (!Number.isSafeInteger(tokens) || tokens <= 0 || tokens > adChat.input)
    throw new Error("Invalid prompt budget");
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: adChat.model,
      messages,
      max_tokens: adChat.output,
      temperature: 0.7,
      provider: {
        allow_fallbacks: false,
        data_collection: "deny",
        require_parameters: true,
        max_price: { prompt: 0.09, completion: 0.3, request: 0 },
      },
    }),
  });
  if (!res.ok) throw new Error("Ad chat provider unavailable");
  const { choices, usage } = await res.json();
  const answer = choices?.[0]?.message?.content;
  if (
    typeof answer !== "string" ||
    !answer.trim() ||
    choices[0].finish_reason !== "stop"
  )
    throw new Error("Incomplete ad chat response");
  return { answer, usage };
}

export const adSize = (messages: readonly { content: string }[]) =>
  messages.reduce((n, m) => n + 16 + Buffer.byteLength(m.content), 32);
export function adPrompt(chatBoundary: string, text: string, cue: string) {
  const rule =
    chatBoundary +
    " 작품 속 인물로 한국어 한두 문장만 답한다. 이야기를 진행하지 않는다.";
  const messages = [
    { role: "system" as const, content: rule },
    { role: "user" as const, content: text },
  ];
  const context = { role: "assistant" as const, content: "" };
  for (const c of Array.from(cue).reverse()) {
    if (
      adSize(messages) + 16 + Buffer.byteLength(c + context.content) >
      adChat.input
    )
      break;
    context.content = c + context.content;
  }
  const prompt = context.content
    ? [messages[0], context, messages[1]]
    : messages;
  return { prompt, rule };
}
