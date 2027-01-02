import { sql } from "drizzle-orm";
import { z } from "zod";
import { database, identity, verified } from "../../../../lib/history";
import { lock, room } from "../../../../lib/rooms";
import { gate, network, limits } from "../../../../lib/guard";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import {
  chatBoundary,
  forbiddenRequest,
  unsafeResponse,
} from "../../../../lib/chatGuard";
import { adChat, rewardTurns, requestAdChat } from "../../../../lib/adChat";

const input = z.object({
  chatId: z.string().uuid(),
  action: z.enum(["status", "offer", "send"]),
  text: z.string().trim().min(1).max(240).optional(),
  expected: z.number().int().optional(),
  id: z.string().uuid().optional(),
});
const reject = (status: number) =>
  Response.json({ error: "unavailable" }, { status });
const size = (messages: readonly { content: string }[]) =>
  messages.reduce((n, m) => n + 16 + Buffer.byteLength(m.content), 32);
const cost = adChat.reserve;
export const POST = protectedRoute(async (req) => {
  if (process.env.AD_CHAT_ENABLED !== "true" || !process.env.OPENROUTER_API_KEY)
    return reject(404);
  const profile = await identity(req);
  if (profile instanceof Response) return profile;
  if (!profile || !verified(profile)) return reject(403);
  const user = profile.id,
    policy = await gatePolicy(user);
  if (policy) return policy;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reject(400);
  const { chatId, action, text, id, expected } = parsed.data;
  const db = database();
  const job = await db.transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, chatId);
    if (!r || r.opening?.preview) return reject(404);
    if (
      r.opening &&
      (
        await tx.execute(
          sql`select 1 from works where id=${r.opening.workId} and (suspended or blocked(owner_id,${user}) or work_hidden(${user},id))`,
        )
      ).length
    )
      return reject(403);
    const history = await tx.execute<{ question: string; answer: string }>(
      sql`select question,answer from ad_messages where chat_id=${chatId} order by created_at desc limit 30`,
    );
    const [grants] = await tx.execute(
      sql`select coalesce(sum(turns) filter(where tid is not null),0) total,count(*) filter(where created_at>now()-interval '24 hours') ads,coalesce(sum(turns) filter(where created_at>now()-interval '24 hours'),0) today from ad_offers where owner_id=${user}`,
    );
    const [used] = await tx.execute(
      sql`select count(*) filter(where state='complete') total,count(*) filter(where created_at>now()-interval '24 hours') today from ad_attempts where owner_id=${user}`,
    );
    const balance = Number(grants.total) - Number(used.total);
    if (action === "send") {
      if (!text || !id || forbiddenRequest(text)) return reject(422);
      if (balance <= 0 || Number(used.today) >= adChat.dailyTurns)
        return reject(402);
      const [last] = await tx.execute(
        sql`select right(answer,120) as scene from chat_turns where chat_id=${chatId} and request_id=${r.head} and status='complete'`,
      );
      const rule =
        chatBoundary +
        " 작품 속 인물로 한국어 한두 문장만 답한다. 이야기를 진행하지 않는다.";
      const messages = [
        { role: "system" as const, content: rule },
        { role: "user" as const, content: text },
      ];
      const cue = String(
        history[0]?.answer ||
          last?.scene ||
          r.opening?.prologue ||
          r.character_card ||
          "",
      );
      const context = { role: "assistant" as const, content: "" };
      for (const c of Array.from(cue).reverse()) {
        if (
          size(messages) + 16 + Buffer.byteLength(c + context.content) >
          adChat.input
        )
          break;
        context.content = c + context.content;
      }
      const prompt = context.content
        ? [messages[0], context, messages[1]]
        : messages;
      if (size(prompt) > adChat.input) return reject(413);
      const denied = await gate(tx, user, network(req));
      if (denied) return denied;
      await tx.execute(
        sql`update ad_attempts set state='failed' where owner_id=${user} and state='pending' and created_at<now()-interval '2 minutes'`,
      );
      if (
        (
          await tx.execute(
            sql`select 1 from ad_attempts where id=${id} or (owner_id=${user} and state='pending')`,
          )
        ).length
      )
        return reject(409);
      // Charge the full conservative cost even on timeout. Outstanding rights remain funded.
      if (
        !(
          await tx.execute(
            sql`update ad_pool set spent=spent+${cost} where funded-reserved-spent>=${cost} returning spent`,
          )
        ).length
      )
        return reject(503);
      await tx.execute(
        sql`insert into ad_attempts(id,owner_id) values(${id},${user})`,
      );
      return { prompt, rule };
    }
    const key = process.env.APPLIXIR_KEY;
    if (
      (
        await tx.execute(
          sql`select 1 from ad_offers where tid is null and not expired and created_at<now()-interval '24 hours' limit 1`,
        )
      ).length
    ) {
      await tx.execute(
        sql`with stale as (update ad_offers set expired=true where tid is null and not expired and created_at<now()-interval '24 hours' returning turns) update ad_pool set reserved=reserved-(select coalesce(sum(turns),0) from stale)*${cost}`,
      );
    }
    const [pool] = await tx.execute(
      sql`select funded-reserved-spent free from ad_pool ${action === "offer" ? sql`for update` : sql``}`,
    );
    const turns =
      key && process.env.APPLIXIR_SECRET && process.env.APPLIXIR_GAME_ID
        ? rewardTurns(
            Number(process.env.AD_ECPM_USD),
            limits().fx,
            Number(pool.free) - cost,
            Number(grants.ads),
            Number(grants.today),
          )
        : 0;
    if (action === "status")
      return Response.json({ balance, turns, history: [...history].reverse() });
    if (!turns || expected !== turns) return reject(409);
    await tx.execute(sql`update ad_pool set reserved=reserved+${turns * cost}`);
    const [offer] = await tx.execute(
      sql`insert into ad_offers(owner_id,turns) values(${user},${turns}) returning id`,
    );
    return Response.json({ key, offer: offer.id });
  });
  if (job instanceof Response) return job;
  let answer = "",
    metering: unknown = null;
  try {
    const result = await requestAdChat(job.prompt, size);
    metering = result.usage ?? null;
    if (!unsafeResponse(result.answer, [job.rule])) answer = result.answer;
  } catch {
    /* Never retry or charge a wallet. */
  }
  const saved = await db.transaction(async (tx) => {
    await lock(tx, user);
    const done = await tx.execute(
      sql`update ad_attempts set state=${answer ? "complete" : "failed"},metering=${JSON.stringify(metering)}::jsonb where id=${id} and owner_id=${user} and state='pending' returning id`,
    );
    if (!done.length || !answer) return false;
    await tx.execute(
      sql`insert into ad_messages(id,chat_id,question,answer) values(${id},${chatId},${text},${answer})`,
    );
    await tx.execute(sql`update ad_pool set reserved=reserved-${cost}`);
    return true;
  });
  return saved ? Response.json({ answer }) : reject(503);
});
