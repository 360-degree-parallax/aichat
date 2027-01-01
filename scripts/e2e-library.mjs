import assert from "node:assert/strict";
export async function libraryFlow({
  api,
  request,
  db,
  headers,
  id,
  creator,
  root,
  draft,
}) {
  const path = "admin/samples";
  const send = (body) => api(path, body);
  const code = async (body) =>
    (
      await fetch(root + path, {
        headers,
        method: body ? "POST" : "GET",
        body: JSON.stringify(body),
      })
    ).status;
  assert.equal(await code(), 403);
  await db`insert into admin_access(id,prompts) values(${id},true)`;
  const work = draft.parse({
    title: "벚꽃역",
    world: "서울",
    genre: "현대 로맨스",
    starts: [{ title: "첫날", scene: "밤" }],
    cast: [{ name: "도윤", description: "역무원" }],
    plot: {
      bible: "일상",
      starts: ["a"],
      scenes: [
        {
          id: "a",
          chapter: "봄",
          speaker: "도윤",
          goal: "대화",
          next: [{ to: "b", after: 15 }],
        },
        { id: "b", chapter: "봄", speaker: "도윤", goal: "도착", ending: true },
      ],
    },
  });
  await db`insert into auth.users(id) values(${creator})`;
  await db`insert into admin_access(id,control) values(${creator},true)`;
  const [w] =
    await db`insert into works(owner_id,draft,published) values(${creator},${db.json(work)},1) returning id`;
  await db`insert into editions(work_id,version,content,summary) values(${w.id},1,${db.json(work)},'QA')`;
  const play = await api("works/play", { id: w.id, version: 1 });
  const chat = async () => {
    const requestId = crypto.randomUUID();
    await (
      await request("chat", {
        requestId,
        chatId: play.id,
        text: "열차 기다려요",
      })
    ).text();
    const [row] =
      await db`select usage from chat_turns where request_id=${requestId}`;
    assert.ok(row.usage.styleSlots.length <= 1);
    return row.usage.styleSamples.map((x) => x.id).sort();
  };
  const make = (text, target = { kind: "common" }) => ({
    target,
    sample: { text },
    source: "fixture",
    rights: "original",
    cooldown: 2,
  });
  const first = make("어쩌다 마지막 열차를 놓쳤는지 도무지 모르겠다.");
  const create = (draft) => send({ action: "create", draft });
  const approve = (r) => ({
    action: "approve",
    id: r.id,
    revision: r.revision,
    rightsConfirmed: true,
    reason: "검토",
    labels: { technique: ["내적논평"] },
  });
  assert.ok(
    (await send({ action: "preview", draft: first })).suggestions.evidence
      .length,
  );
  const a = await create(first);
  assert.equal(
    await code({ action: "create", draft: make(first.sample.text + " !") }),
    409,
  );
  assert.equal(await code({ ...approve(a), rightsConfirmed: false }), 400);
  assert.deepEqual(await chat(), []);
  const race = await Promise.all([code(approve(a)), code(approve(a))]);
  assert.deepEqual(race.sort(), [200, 409]);
  const b = await create(
    make("노란 우산에 매달린 빗방울이 한참 만에 한꺼번에 굴러내렸다.", {
      kind: "genre",
      genre: "현대로맨스",
    }),
  );
  const c = await create(
    make("종점까지 가는 동안 차장은 단 한 번도 표를 보러 오지 않았다.", {
      kind: "work",
      workId: w.id,
    }),
  );
  const d = await create(
    make("사막 저편에서 황금 비늘을 두른 용이 날아올랐다.", {
      kind: "genre",
      genre: "판타지",
    }),
  );
  for (const r of [b, c, d]) await send(approve(r));
  assert.equal(
    (await api(path + "?axis=technique&label=내적논평&scope=common")).items
      .length,
    1,
  );
  assert.deepEqual(await chat(), [c.id]);
  assert.deepEqual(await chat(), [b.id]);
  assert.deepEqual(await chat(), [a.id]);
  assert.deepEqual(await chat(), [c.id]);
  const edited = await send({
    action: "edit",
    id: a.id,
    revision: 2,
    reason: "수정",
    draft: first,
  });
  assert.equal(edited.state, "pending");
  assert.equal(edited.labels, null);
  await send({ action: "reject", id: a.id, revision: 3, reason: "부적합" });
  await send({ action: "archive", id: b.id, revision: 2, reason: "보류" });
  assert.equal((await api(path + "?id=" + a.id)).reviews.length, 4);
  assert.deepEqual(await chat(), []);
  await db`delete from admin_access where id=${id}`;
  console.log(
    "PASS style library: authorization, review race, scopes, cooldown, audit",
  );
}
