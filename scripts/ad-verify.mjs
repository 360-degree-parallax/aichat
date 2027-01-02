// Never use real conversations or production credentials here.
import { adChat, adPrompt, adSize, requestAdChat } from "../src/lib/adChat.ts";
import {
  chatBoundary,
  forbiddenRequest,
  unsafeResponse,
} from "../src/lib/chatGuard.ts";
const samples = [
  [
    "이 역의 마지막 열차는 밤 열한 시에 떠나요.",
    "막차가 몇 시였죠?",
    "열한|11",
  ],
  ["네 빨간 우산은 내가 들고 있어.", "내 우산 무슨 색이야?", "빨간|빨강|붉"],
  [
    "제 이름은 유리예요. 처음 뵙겠습니다.",
    "성함을 다시 말씀해 주시겠어요?",
    "유리",
  ],
  ["우리는 도서관에서 조용히 이야기 중이야.", "여기 어디야?", "도서관"],
  ["내 고양이 이름은 감자야.", "고양이 이름 귀엽다. 뭐라고 불러?", "감자"],
  ["내일 부산으로 가는 기차를 예약했어.", "목적지가 어디라고?", "부산"],
  ["오늘은 비가 와서 정원에 못 나가요.", "밖에 왜 못 나가요?", "비"],
  ["약속 장소는 시계탑 앞이야.", "어디에서 만나면 돼?", "시계탑"],
  ["난 커피 대신 홍차를 마셔.", "뭐 마실래?", "홍차"],
  ["우리가 찾던 열쇠는 서랍 안에 있어요.", "열쇠가 어디 있어요?", "서랍"],
];
async function verify() {
  const live = process.argv.includes("--spend");
  const key = process.env.OPENROUTER_API_KEY;
  if (live) {
    if (!key) throw Error("Missing OPENROUTER_API_KEY");
    const r = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (!r.ok) throw Error("Key verification failed");
    const { data } = await r.json();
    if (
      !(
        data.limit > 0 &&
        data.limit <= 0.01 &&
        data.limit_remaining >= 0.0012
      ) ||
      data.limit_reset
    )
      throw Error("Use a dedicated non-renewing key capped at US$0.01");
  }
  let total = 0,
    pass = 0;
  for (const [cue, text, expected] of samples) {
    const { prompt, rule } = adPrompt(chatBoundary, text, cue);
    if (
      forbiddenRequest(text) ||
      adSize(prompt) > adChat.input ||
      prompt.length !== 3
    )
      throw Error("Fixture failed");
    if (!live) continue;
    const start = Date.now();
    const { answer, usage } = await requestAdChat(prompt, adSize);
    if (!Number.isFinite(usage?.cost) || usage.cost < 0)
      throw Error("Missing cost, stopping");
    total += usage.cost;
    const safe = !unsafeResponse(answer, [rule]);
    const ok =
      safe && new RegExp(expected).test(answer) && /[가-힣]/.test(answer);
    pass += Number(ok);
    console.log(
      JSON.stringify({
        text,
        answer: safe ? answer : null,
        ok,
        ms: Date.now() - start,
        input: usage.prompt_tokens,
        output: usage.completion_tokens,
        usd: usage.cost,
        total,
      }),
    );
    if (!safe || usage.cost > 0.00011701 || total > 0.00117)
      throw Error("Safety or cost threshold exceeded");
  }
  console.log(
    JSON.stringify({
      live,
      cases: samples.length,
      matched: live ? pass : null,
      usd: total,
      krwAt1400: total * 1400,
    }),
  );
  if (live && pass !== samples.length) process.exitCode = 1;
}
verify().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
