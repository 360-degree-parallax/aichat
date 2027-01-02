"use client";
import { useRef, useState } from "react";
import { lengthOf, leadText } from "../../../lib/budget";
import { rewrite } from "../../../lib/script";
import { castLimit } from "../../../lib/stats";
import type { Full } from "../../../lib/upgrade";
import {
  Area,
  Button,
  Chip,
  Count,
  fileLook,
  Files,
  Grip,
  Head,
  Icon,
  Input,
  Label,
  moved,
  Pic,
  Square,
  Switch,
  useSort,
  Words,
} from "../ui";
import { AddMood, Cell, useBulk } from "./cells";
import { useEditor } from "./editor";
import { another, Column, Empty, Main } from "./parts";
import { Budget } from "./world";

const person = (name = ""): Full["cast"][number] => ({
  id: crypto.randomUUID(),
  name,
  description: "",
  examples: [],
});
// Script lines name their speaker, so a new name is carried into them.
export function rename(d: Full, from: string, to: string) {
  if (!from || !to || from === to) return;
  for (const s of d.starts)
    s.prologue = rewrite(s.prologue ?? "", (b) =>
      b.speaker === from ? { ...b, speaker: to } : b,
    );
}
export function Cast() {
  const { d, change, item, select, upload, cut } = useEditor();
  const [adding, setAdding] = useState(false);
  const before = useRef("");
  const bulk = useBulk();
  const i = Math.min(item, d.cast.length - 1);
  const c = d.cast[i];
  const main = !i || !!c?.main;
  const set = (patch: Partial<Full["cast"][number]>) =>
    change((d) => void Object.assign(d.cast[i], patch));
  const sort = useSort((a, b) =>
    change((d) => void (d.cast[i].examples = moved(d.cast[i].examples, a, b))),
  );
  const add = () => {
    change((d) => void d.cast.push(person()));
    select(d.cast.length);
  };
  if (!c)
    return (
      <Empty
        title="캐릭터를 만들어 주세요"
        note={
          "처음 만든 캐릭터는 메인 캐릭터가 돼요. 메인은 몇 명이든 정할 수 있고, 모두 " +
          castLimit +
          "명까지 만들 수 있어요."
        }
        action="캐릭터 추가"
        onAdd={add}
      />
    );
  const images = [
    c.visuals?.portrait,
    ...(c.visuals?.expressions ?? []).map((e) => e.assetId),
  ].filter((x): x is string => !!x);
  return (
    <>
      <Column
        title="캐릭터"
        total={d.cast.length}
        max={castLimit}
        selected={i}
        onSelect={select}
        onAdd={add}
        addLabel="캐릭터 추가"
        onMove={(a, b) => {
          change((d) => {
            // Whoever was first stays a main character further down the list.
            if (d.cast[0]) d.cast[0].main = true;
            d.cast = moved(d.cast, a, b);
          });
          select(b);
        }}
        items={d.cast.map((c, index) => ({
          key: c.id,
          index,
          title: c.name || "이름 없음",
          note: index && !c.main ? "서브 캐릭터" : "메인 캐릭터",
          pic: (
            <Pic
              id={c.visuals?.portrait}
              alt=""
              className="h-10 w-10 rounded-[10px]"
            />
          ),
        }))}
      />
      <Main key={c.id}>
        <Head
          title={c.name || "새 캐릭터"}
          note="주인공에게는 이름, 이미지, 소개만 보여요."
        >
          <Button
            disabled={d.cast.length >= castLimit}
            onClick={() => {
              change(
                (d) =>
                  void d.cast.splice(i + 1, 0, {
                    ...structuredClone(d.cast[i]),
                    id: crypto.randomUUID(),
                    name: another(
                      c.name || "캐릭터",
                      d.cast.map((c) => c.name),
                    ),
                  }),
              );
              select(i + 1);
            }}
          >
            복제
          </Button>
          <Button
            icon="trash"
            onClick={() => {
              change(
                (d) => {
                  d.cast.splice(i, 1);
                  for (const s of d.stats.cast)
                    s.members = s.members.filter((m) => m.id !== c.id);
                  const gone = (x: { stat: string }) =>
                    !x.stat.endsWith(":" + c.id);
                  for (const e of [...d.events, ...d.lorebook])
                    e.conditions = e.conditions.filter(gone);
                  for (const e of d.events) e.effects = e.effects.filter(gone);
                  for (const f of d.media.folders)
                    if (f.castId === c.id) delete f.castId;
                },
                (c.name || "캐릭터") + " 캐릭터를 삭제했어요.",
              );
              select(Math.max(0, i - 1));
            }}
          >
            삭제
          </Button>
        </Head>
        <Switch
          label="메인 캐릭터"
          note={
            i
              ? "몇 명이든 켤 수 있어요. 3,000자 제한이 없어지고, 장면에 없을 때도 AI가 설정을 기억해요."
              : "맨 위 캐릭터는 항상 메인이에요. 아래 캐릭터도 몇 명이든 메인으로 켤 수 있어요."
          }
          on={main}
          locked={!i}
          onChange={(on) => set({ main: on || undefined })}
        />
        {main && <Budget />}
        <div className="flex items-end gap-3.5">
          <Files
            label={(c.name || "캐릭터") + " 기본 이미지 넣기"}
            className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-xl"
            onFiles={async ([file]) => {
              const id = await upload(file, "portrait", c.name || "캐릭터");
              if (id)
                change((d) => {
                  const v = (d.cast[i].visuals ??= { expressions: [] });
                  v.portrait = id;
                });
            }}
          >
            <Pic id={c.visuals?.portrait} alt="" className="h-full w-full" />
          </Files>
          <Input
            className="flex-1"
            label="이름"
            required
            max={40}
            value={c.name}
            onFocus={() => (before.current = c.name)}
            onBlur={() => {
              const from = before.current;
              const to = c.name.trim();
              if (to !== from) change((d) => rename(d, from, to));
            }}
            onChange={(name) => set({ name: name.replace(/[|\[\]]/g, "") })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="한 줄 소개"
            max={80}
            placeholder="묻는 말에만 답한다"
            hint="상세 페이지의 캐릭터 카드에 보여요."
            value={c.line ?? ""}
            onChange={(line) => set({ line })}
          />
          <Words
            label="특징"
            max={2}
            length={12}
            values={c.traits ?? []}
            onChange={(traits) => set({ traits })}
          />
        </div>
        <Area
          label="프로필"
          required
          hidden
          rows={6}
          max={main ? undefined : 3000}
          error={
            !main && lengthOf(leadText(c)) > 3000
              ? "서브 캐릭터는 프로필과 말투 예시를 합쳐 3,000자까지 쓸 수 있어요."
              : undefined
          }
          placeholder="성격, 말투, 습관을 적어요. 주인공은 {user}로 써요."
          value={c.description}
          onChange={(description) => set({ description })}
        />
        <div className="flex flex-col gap-2">
          <Label text="말투 예시" hidden>
            <Count n={c.examples.length} max={10} />
          </Label>
          {c.examples.length > 0 && (
            <ul className="overflow-hidden rounded-xl border border-[#E4E4E7]">
              {c.examples.map((line, n) => (
                <li
                  key={n}
                  {...sort.row(n)}
                  className={
                    "flex items-center gap-2 border-[#F4F4F5] pl-3.5 pr-2 not-first:border-t " +
                    (sort.over === n ? "bg-[#FCE7F0]" : "")
                  }
                >
                  <span className="max-w-[120px] shrink-0 truncate font-bold text-[#C42C6B]">
                    {c.name || "캐릭터"}
                  </span>
                  <input
                    aria-label={n + 1 + "번째 말투 예시"}
                    className="h-10 min-w-0 flex-1 px-1"
                    maxLength={300}
                    value={line}
                    onChange={(e) =>
                      change(
                        (d) => void (d.cast[i].examples[n] = e.target.value),
                      )
                    }
                  />
                  <Square
                    icon="x"
                    bare
                    size={28}
                    label={n + 1 + "번째 예시 빼기"}
                    onClick={() =>
                      change((d) => void d.cast[i].examples.splice(n, 1))
                    }
                  />
                  <Grip
                    {...sort.handle(n, c.examples.length, n + 1 + "번째 예시")}
                  />
                </li>
              ))}
            </ul>
          )}
          {c.examples.length < 10 && (
            <Button
              icon="plus"
              small
              className="self-start"
              onClick={() => change((d) => void d.cast[i].examples.push(""))}
            >
              예시 추가
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label
            text="스탠딩과 표정"
            note={images.length + " / 20 · 씬으로 보기에서 말할 때 나와요"}
          >
            <Button
              icon="cut"
              small
              disabled={!images.length}
              onClick={() => cut([...new Set(images)])}
            >
              배경 제거
            </Button>
            <Files
              multiple
              label="이미지 일괄 업로드"
              className={fileLook + " h-8! px-2.5! text-[13px]!"}
              onFiles={bulk}
            >
              <Icon name="up" />
              일괄 업로드
            </Files>
          </Label>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
            {[null, ...d.emotions].map((mood) => (
              <div key={mood ?? ""} className="flex flex-col gap-1.5">
                <Cell cast={c} mood={mood} className="h-[150px]" />
                <span
                  className={
                    "text-center text-[13px] " +
                    (mood === null ? "font-bold" : "text-[#52525B]")
                  }
                >
                  {mood ?? "기본"}
                </span>
              </div>
            ))}
            {d.emotions.length < 19 && (
              <button
                type="button"
                className="flex h-[150px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#A1A1AA] text-[13px] font-semibold hover:bg-[#F8F8FA]"
                onClick={() => setAdding(true)}
              >
                <Icon name="plus" />
                표정 추가
              </button>
            )}
          </div>
        </div>
        {adding && <AddMood onClose={() => setAdding(false)} />}
      </Main>
    </>
  );
}
