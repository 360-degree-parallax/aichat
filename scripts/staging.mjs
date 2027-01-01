// Use an already consented, verified staging account. Never accept terms or initiate checkout.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const e = process.env;
let step = "configuration";
try {
  const origin = new URL(e.STAGING_ORIGIN);
  assert.ok(
    origin.protocol === "https:" &&
      origin.origin === e.STAGING_ORIGIN &&
      e.STAGING_ACCESS_TOKEN,
  );
  assert.equal(process.argv[2], "--spend");
  const cap = Number(e.STAGING_MAX_CREDITS);
  assert.ok(Number.isSafeInteger(cap) && cap > 0);
  const api = async (path, body) => {
    const response = await fetch(origin.origin + "/api/" + path, {
      redirect: "error",
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + e.STAGING_ACCESS_TOKEN,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(105000),
    });
    assert.ok(response.ok);
    return response;
  };
  step = "isolated staging account";
  const payments = await (await api("payments")).json();
  assert.equal(payments.mode, null);
  const before = await (await api("wallet")).json();
  assert.equal(before.held, 0);
  step = "create room";
  const { id } = await (
    await api("chats", {
      title: "LUCID QA",
      character: "테스트 안내자",
      summaryEvery: 5,
    })
  ).json();
  const room = "chat?chatId=" + encodeURIComponent(id);
  let spent = 0,
    head = null;
  for (let i = 0; i < 5; i++) {
    const model = i % 2 ? e.STAGING_VERTEX_MODEL : e.STAGING_CLAUDE_MODEL;
    step = i % 2 ? "Vertex stream" : "Claude stream";
    assert.ok(model?.startsWith(i % 2 ? "gemini-" : "claude-"));
    const query = room + "&model=" + encodeURIComponent(model);
    const quote = await (await api(query + "&quote=1")).json();
    assert.equal(quote.head, head);
    const price = quote.turnPrice;
    assert.ok(
      Number.isSafeInteger(price) &&
        price > 0 &&
        spent + price <= Math.min(cap, before.available),
    );
    const requestId = crypto.randomUUID();
    const response = await api("chat", {
      chatId: id,
      model,
      expectedHead: head,
      expectedPrice: price,
      requestId,
      text: "서울역에서 만나기로 했어. 한 문장으로 대답해 줘. " + (i + 1),
    });
    assert.equal(response.headers.get("x-turn-credits"), String(price));
    assert.ok((await response.text()).trim());
    spent += price;
    head = requestId;
    console.log("PASS", step, i + 1);
  }
  step = "memory and settlement";
  for (let i = 0; i < 30; i++) {
    const state = await (await api(room)).json();
    if (state.memory.some((m) => m.toTurn === 5)) {
      assert.equal(state.turns.length, 5);
      assert.equal(state.unsummarizedTurns, 0);
      break;
    }
    assert.ok(i < 29);
    await sleep(3000);
  }
  const after = await (await api("wallet")).json();
  assert.equal(after.held, 0);
  assert.equal(after.available, before.available - spent);
  console.log("PASS memory and settlement", spent);
} catch {
  console.error("FAIL", step);
  process.exitCode = 1;
}
