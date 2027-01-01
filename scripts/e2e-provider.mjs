// Only preloaded in the isolated Next process. Never forward payment requests.
const local = globalThis.fetch;
globalThis.fetch = async (resource, init) => {
  const url = new URL(resource instanceof Request ? resource.url : resource);
  if (url.origin === "http://127.0.0.1:55433") return local(resource, init);
  if (
    url.hostname === "api.anthropic.com" &&
    process.env.ANTHROPIC_API_KEY === "fixture"
  ) {
    const req = JSON.parse(init.body);
    if (req.stream)
      await local("http://127.0.0.1:55433/fixture/generation", {
        method: "POST",
      });
    const content = JSON.stringify([req.system, req.messages]);
    if (req.stream || req.max_tokens === 512) {
      if (content.includes("봉인한승차권")) throw Error("sealed fact escaped");
      if (content.includes("서울역 5") && content.includes("기관사전용기억")) {
        if (content.includes("역무원전용기억") || /서울역 [1-4]/.test(content))
          throw Error("mixed speaker context");
        if (req.stream && !content.includes("기관사와역무원"))
          throw Error("missing directed bond");
      }
    }
    const usage = {
      input_tokens: 100,
      output_tokens: 15,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    };
    const msg = {
      id: "msg_fixture",
      role: "assistant",
      type: "message",
      model: req.model,
      usage,
      stop_reason: null,
      stop_sequence: null,
      content: [],
    };
    if (!req.stream) {
      const input =
        req.max_tokens === 512
          ? { affinity: 1, trust: 0, mood: null, status: null }
          : { summary: "서울역에서 만났다", facts: ["서울역"] };
      if (
        req.max_tokens === 512 &&
        JSON.stringify(req.messages).includes("개찰구를 통과한다")
      ) {
        const question = JSON.stringify(req.messages);
        if (question.includes("서버전용")) throw Error("Private rule leaked");
        input.actionId =
          question.includes("서울역 5") || question.includes("서울역 4")
            ? null
            : question.includes("서울역 3")
              ? 999
              : 1;
      }
      const tool = req.tools?.[0];
      return Response.json({
        ...msg,
        stop_reason: tool ? "tool_use" : "end_turn",
        content: [
          tool
            ? { type: "tool_use", id: "toolu_fixture", name: tool.name, input }
            : { type: "text", text: JSON.stringify(input) },
        ],
      });
    }
    const input = JSON.stringify(req.messages.at(-1));
    const n = input.match(/서울역 ([1-5])/)?.[1];
    if (
      n === "5" &&
      content.includes("개인기억") &&
      !content.includes("기관사전용기억")
    )
      throw Error("wrong speaker");
    const group = content.includes("배역(이름");
    if (group && /조연개인정보|역무원전용기억|기관사전용기억/.test(content))
      throw Error("private cast card in group");
    const scene = req.system?.find?.((m) => m.text?.startsWith("#장면(내부) "));
    const first = group
      ? JSON.parse(scene.text.slice("#장면(내부) ".length)).화자
      : "윤슬";
    const other = first === "현" ? "윤슬" : "현";
    const lines =
      "[대사|" +
      first +
      "] 서울역에서 만나요 " +
      n +
      "\n[대사|" +
      other +
      "] 좋아요 " +
      n;
    if (
      n === "2" &&
      input.includes("다시 개찰구") &&
      !JSON.stringify(req.system).includes("실행 불가")
    )
      throw Error("Missing server refusal");
    const refuse = JSON.stringify(req.messages).includes("COPY_TWICE");
    const events = [
      { type: "message_start", message: msg },
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: {
          type: "text_delta",
          text: input.includes("AGENCY")
            ? lines + "\n당신은 고백했다."
            : input.includes("CONTINUITY")
              ? lines + "\n역은 폐쇄됐다."
              : input.includes("REPETITION")
                ? lines +
                  "\n" +
                  "기차가 천천히 다가오자 모두 자리에 일제히 앉았다. ".repeat(2)
                : refuse
                  ? lines + " 푸른 시계가 서서히 멈췄다"
                  : input.includes("LEAK_SECRET")
                    ? lines + " 봉 인한-승차권"
                    : input.includes("WRONG_CAST")
                      ? lines + "\n[대사|진] 안녕"
                      : group
                        ? lines
                        : "서울역에서 만나요 " + n,
        },
      },
      { type: "content_block_stop", index: 0 },
      {
        type: "message_delta",
        delta: { stop_reason: "end_turn", stop_sequence: null },
        usage: { output_tokens: 15 },
      },
      { type: "message_stop" },
    ];
    return new Response(
      events
        .map(
          (e) => "event: " + e.type + "\ndata: " + JSON.stringify(e) + "\n\n",
        )
        .join(""),
      { headers: { "content-type": "text/event-stream" } },
    );
  }
  if (
    url.origin !== "https://api.tosspayments.com" ||
    process.env.TOSS_SECRET_KEY !== "test_sk_fixture"
  )
    throw Error("unexpected E2E provider");
  const cancel = url.pathname.endsWith("/cancel");
  const id = cancel
    ? url.pathname.split("/").at(-2).slice(8)
    : JSON.parse(init.body).orderId;
  if (
    init.headers["Idempotency-Key"] !==
    (cancel ? "refund-" : "confirm-") + id
  )
    throw Error("invalid idempotency key");
  const now = new Date().toISOString();
  return Response.json({
    orderId: id,
    paymentKey: "fixture_" + id,
    totalAmount: 5000,
    currency: "KRW",
    balanceAmount: cancel ? 0 : 5000,
    status: cancel ? "CANCELED" : "DONE",
    approvedAt: now,
    vat: 455,
    cancels: cancel
      ? [{ cancelAmount: 5000, canceledAt: now, cancelStatus: "DONE" }]
      : null,
  });
};
