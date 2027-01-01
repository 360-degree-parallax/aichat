import { plot, type Plot } from "./plot";
import { inspector, heroName } from "./inspector";
import type { Full } from "./upgrade";
import { weave } from "./plan";
import { assemble, outline } from "./divide";

// The author's visible choice and the exact server command travel together.
export function applyDesign(d: Full, p: Plot) {
  if (!d.starts.length) throw Error("프롤로그를 먼저 등록하세요.");
  const choices = [...(d.starts[0].choices ?? [])];
  for (const r of p.world?.rules ?? [])
    if (r.openingChoice !== undefined)
      choices[r.openingChoice] = r.alias ?? r.command!;
  if (
    Array.from(choices).some((x) => !x?.trim()) ||
    new Set(choices).size !== choices.length
  )
    throw Error("첫 선택지의 순서와 중복을 확인하세요.");
  if (choices.length) d.starts[0].choices = choices;
  d.plot = p;
}
export function gamePlan(d: Full, raw: string) {
  const lines = raw.trim().split(/\r?\n/);
  if (!d.starts.length || !d.cast[0]?.name)
    throw Error("먼저 주인공과 프롤로그를 등록해 주세요.");
  if (raw.trim().startsWith("{")) {
    const file = JSON.parse(raw);
    const p = plot.parse(file.plot ?? file);
    return { plot: p, notes: [] as string[] };
  }
  const preset = lines.some((s) =>
    /^#*\s*(게임 설계|작품)\s*[:：]\s*폐급\s*용사\s*$/.test(s),
  );
  const body = lines.filter(
    (s) =>
      !/^\s*[-*#]*\s*(게임 설계|장소|행동|약속|일과|연락|변수|계약|선택|전투)\s*[:：]/.test(
        s,
      ),
  );
  const divided = assemble(body, outline(body));
  const generated = weave(structuredClone(d), divided.plan);
  const p = preset
    ? inspector(heroName(d.cast), d.starts.length)
    : generated.plot;
  if (!p?.world)
    throw Error("하루 일과, 사건 또는 스토리 설계 제목을 넣어 주세요.");
  const w = p.world;
  const notes = preset
    ? [
        "감시관 90일 기본 규칙과 첫 선택지 세 개를 불러왔어요. 적용 전에 확인하세요.",
      ]
    : generated.notes;
  for (const line of lines) {
    const m =
      /^\s*[-*#]*\s*(장소|행동|약속|일과|연락|변수|계약|선택|전투)\s*[:：]\s*(.+)$/.exec(
        line,
      );
    if (!m) continue;
    const [a, b, c, e, f, g, h, i] = m[2].split("|").map((x) => x.trim());
    const time = (v: string) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))
        throw Error("시각은 HH:MM으로 입력하세요. " + line);
      return +v.slice(0, 2) * 60 + +v.slice(3);
    };
    const slot = (name: string) => {
      const s = w.timetable?.slots.find((v) => v.title === name);
      if (!s) throw Error("시간대를 확인하세요. " + name);
      return s;
    };
    const actor = (id: string, place: string) => {
      if (!w.actors.some((x) => x.id === id))
        w.actors.push({ id, place, hidden: false });
    };
    switch (m[1]) {
      case "장소":
        if (!w.places.includes(a)) w.places.push(a);
        if (b === "시작") w.start = a;
        break;
      case "일과":
        slot(a).points = Number(b);
        break;
      case "변수":
        w.variables.push({
          id: a,
          initial: Number(b),
          min: 0,
          owner: "player",
          hidden: false,
        });
        break;
      case "행동": {
        const s = slot(a);
        w.rules.push({
          command: b,
          intent: w.rules.filter((r) => r.intent).length < 32 ? b : undefined,
          minutes: Number(c),
          when: [],
          moves: f ? [{ who: "player", to: f }] : [],
          changes: g ? [{ id: g, add: Number(h) }] : [],
        });
        s.choices.unshift({
          command: b,
          cost: Number(e),
          finish: false,
          gain: i || undefined,
        });
        break;
      }
      case "약속":
        actor(c, e);
        w.calendar!.appointments.push({
          id: a,
          title: a,
          day: Number(b),
          actor: c,
          place: e,
          minute: time(f),
          grace: Number(g ?? 30),
        });
        break;
      case "계약":
        w.dispatch = {
          visits: 1,
          letters: 2,
          gap: 2,
          contacts: [],
          ...w.dispatch,
          days: +a,
          score: b,
          funds: c,
          reviewEvery: +e,
          pass: +f,
          partial: +g,
        };
        break;
      case "연락":
        if (!w.dispatch) throw Error("계약을 먼저 등록해 주세요.");
        actor(b, w.start);
        w.dispatch.contacts.push({
          id: a,
          actor: b,
          channel: c as "방문" | "편지",
          day: +e,
          minute: time(f),
          message: g,
          trigger: h || undefined,
          delay: 0,
          personal: false,
          minimumFlags: [],
          priority: 0,
          minimum: [],
          rewards: [],
        });
        break;
      case "선택": {
        const r = w.rules.find((x) => x.command === b);
        if (!r) throw Error("선택에 연결할 행동을 먼저 등록하세요.");
        r.openingChoice = Number(a) - 1;
        const title = d.starts[0]?.choices?.[r.openingChoice]?.trim();
        r.alias = title && title !== b ? title : undefined;
        break;
      }
      case "전투": {
        const enc = w.combat?.encounters.find((x) => x.id === a);
        if (!enc) throw Error("전투 편집에서 먼저 적을 등록하세요.");
        const enemy = enc.enemies.find((x) => x.id === b);
        if (!enemy) throw Error("적 이름을 확인하세요.");
        enemy.hp = +c;
        enemy.attack = +e;
        break;
      }
    }
  }
  if (preset && divided.plan.length)
    notes.push(
      "기본 사건과 일과는 감시관 규칙을 사용해요. 변경할 내용은 아래 편집 화면에서 확인해 주세요.",
    );
  return { plot: plot.parse(p), notes };
}
