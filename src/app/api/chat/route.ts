import { owner, history, database } from "../../../lib/history";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { streamText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";

export const runtime = "nodejs";
const live = () => process.env.CHAT_MODE === "claude";
const input = z.object({
  requestId: z.string().uuid(),
  text: z.string().trim().min(1).max(1500),
});
const system =
  "너는 심야 기차역의 역무원 윤슬이다. 한국어 존댓말로 짧고 따뜻하게 답한다. 승객의 행동을 대신 결정하지 않는다.";
export async function GET(req: Request) {
  const id = await owner(req);
  if (!id) return new Response(null, { status: 401 });
  return Response.json(
    { messages: await history(id), mode: live() ? "Claude" : "로컬 모의 응답" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
async function* mock(text: string) {
  for (const chunk of [
    "“" + text.slice(0, 40) + "” … ",
    "잘 들었어요. ",
    "막차가 오기 전까지 조금 더 이야기할까요?",
  ]) {
    await new Promise((r) => setTimeout(r, 100));
    yield chunk;
  }
}
export async function POST(req: Request) {
  const id = await owner(req);
  if (!id) return new Response(null, { status: 401 });
  const data = input.safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  const { text, requestId } = data.data;
  const model = process.env.ANTHROPIC_MODEL;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (live() && (!model || !apiKey)) return new Response(null, { status: 503 });
  const db = database();
  const rows = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    return tx.execute(sql`insert into demo_turns(owner_id,request_id,question)
 select ${id},${requestId},${text} where
 (select count(*) from demo_turns where owner_id=${id} and created_at>now()-interval '24 hours')<100
 and not exists(select 1 from demo_turns where owner_id=${id} and status='pending' and created_at>now()-interval '2 minutes')
 on conflict do nothing returning id`);
  });
  if (!rows.length) return new Response(null, { status: 429 });
  const abort = new AbortController();
  const signal = AbortSignal.any([
    req.signal,
    abort.signal,
    AbortSignal.timeout(90000),
  ]);
  const finish = (status: string, answer: string | null) =>
    db.execute(
      sql`update demo_turns set status=${status},answer=${answer} where owner_id=${id} and request_id=${requestId}`,
    );
  const body = new ReadableStream({
    async start(controller) {
      try {
        const chunks = live()
          ? streamText({
              model: createAnthropic({ apiKey })(model!),
              system,
              messages: [
                ...(await history(id)),
                { role: "user", content: text },
              ],
              maxOutputTokens: 512,
              maxRetries: 0,
              abortSignal: signal,
              onError: () => {},
            }).textStream
          : mock(text);
        let answer = "";
        for await (const chunk of chunks) {
          signal.throwIfAborted();
          answer += chunk;
          controller.enqueue(new TextEncoder().encode(chunk));
        }
        signal.throwIfAborted();
        if (!answer.trim()) throw Error();
        await finish("complete", answer);
        controller.close();
      } catch {
        await finish(signal.aborted ? "aborted" : "failed", null);
        controller.error(Error("Generation failed"));
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
