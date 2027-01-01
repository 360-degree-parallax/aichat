"use client";
import { useRef, useState } from "react";
import { rewrite } from "../../../lib/script";
import {
  Button,
  Chip,
  Dialog,
  Files,
  fileLook,
  fileLookDark,
  Grip,
  Head,
  Icon,
  Input,
  Label,
  moved,
  Pic,
  Select,
  useSort,
  Words,
} from "../ui";
import { AddMood, Cell, imageOf, setImage, useBulk } from "./cells";
import { useEditor } from "./editor";
import { Framing } from "./framing";
import { another, Main } from "./parts";
export function Images() {
  const { d, change, upload, cut, go } = useEditor();
  const [mood, setMood] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState<"mood" | number | null>(null);
  const bulk = useBulk();
  const columns = [null, ...d.emotions];
  const picked =
    mood !== undefined && columns.includes(mood) ? mood : undefined;
  const filled = d.cast.reduce(
    (n, c) => n + columns.filter((m) => imageOf(c, m)).length,
    0,
  );
  const sort = useSort((a, b) =>
    change((d) => void (d.backgrounds = moved(d.backgrounds, a, b))),
  );
  const empty =
    picked === undefined ? [] : d.cast.filter((c) => !imageOf(c, picked));
  const full =
    picked === undefined ? [] : d.cast.flatMap((c) => imageOf(c, picked) ?? []);
  return (
    <Main>
      <Head
        title="캐릭터 이미지"
        note="감정마다 쓸 이미지와, 장면마다 쓸 배경을 정해요."
      >
        <Files
          multiple
          label="이미지 일괄 업로드"
          className={fileLook}
          onFiles={bulk}
        >
          <Icon name="up" />
          일괄 업로드
        </Files>
      </Head>
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-bold">감정 이미지</h2>
            <Chip>
              {filled} / {d.cast.length * columns.length} 채움
            </Chip>
          </div>
          <Button
            icon="plus"
            small
            disabled={d.emotions.length >= 19}
            onClick={() => setOpen("mood")}
          >
            감정 추가
          </Button>
        </div>
        {d.cast.length ? (
          <div className="st-scroll overflow-x-auto rounded-[14px] border border-[#E4E4E7]">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#F8F8FA]">
                  <th className="h-9 w-[150px] min-w-[110px] text-[13px] font-semibold">
                    캐릭터
                  </th>
                  {columns.map((m) => (
                    <th
                      key={m ?? ""}
                      className={
                        "w-[154px] min-w-[154px] p-0 text-[13px] font-semibold " +
                        (m === picked ? "bg-[#FCE7F0] text-[#9D1F54]" : "")
                      }
                    >
                      <button
                        type="button"
                        aria-pressed={m === picked}
                        title="이 감정의 칸을 모두 고르기"
                        className="h-9 w-full hover:underline"
                        onClick={() => setMood(m === picked ? undefined : m)}
                      >
                        {m ?? "기본"}
                      </button>
                    </th>
                  ))}
                  <th aria-hidden />
                </tr>
              </thead>
              <tbody>
                {d.cast.map((c, i) => (
                  <tr key={c.id} className="border-t border-[#E4E4E7]">
                    <th className="px-3.5 text-left">
                      <button
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => go("cast", i)}
                      >
                        <span className="block font-bold">
                          {c.name || "이름 없음"}
                        </span>
                        <span className="block text-[12px] font-normal text-[#71717A]">
                          {i ? "서브 캐릭터" : "메인 캐릭터"}
                        </span>
                      </button>
                    </th>
                    {columns.map((m) => (
                      <td
                        key={m ?? ""}
                        className={
                          "p-1.5 " + (m === picked ? "bg-[#FCE7F0]" : "")
                        }
                      >
                        <Cell
                          cast={c}
                          mood={m}
                          className="aspect-[3/4] w-[142px]"
                        />
                      </td>
                    ))}
                    <td aria-hidden />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-[#A1A1AA] py-10">
            <p className="text-[#71717A]">캐릭터를 먼저 만들어 주세요.</p>
            <Button onClick={() => go("cast")}>캐릭터 만들기</Button>
          </div>
        )}
        {picked !== undefined && d.cast.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#18181B] py-2 pl-4 pr-2 text-white">
            <span className="min-w-[180px] flex-1">
              <b>{picked ?? "기본"}</b> {d.cast.length}칸을 골랐어요
              {picked !== null &&
                empty.length > 0 &&
                " · 비어 있으면 기본 이미지"}
            </span>
            {empty.length > 0 && (
              <Files
                multiple
                label={(picked ?? "기본") + " 빈칸 채우기"}
                className={fileLookDark}
                onFiles={async (files) => {
                  for (const [i, file] of files
                    .slice(0, empty.length)
                    .entries()) {
                    const c = empty[i];
                    const id = await upload(
                      file,
                      picked === null ? "portrait" : "expression",
                      c.name + " " + (picked ?? "기본"),
                    );
                    if (id) change((d) => setImage(d, c.id, picked, id));
                  }
                }}
              >
                <Icon name="up" />
                빈칸 채우기
              </Files>
            )}
            {full.length > 0 && (
              <Button look="dark" icon="cut" onClick={() => cut(full)}>
                배경 제거
              </Button>
            )}
            {picked !== null && (
              <Button
                look="dark"
                icon="trash"
                onClick={() => {
                  change((d) => {
                    d.emotions = d.emotions.filter((m) => m !== picked);
                    for (const c of d.cast)
                      if (c.visuals)
                        c.visuals.expressions = c.visuals.expressions.filter(
                          (e) => e.mood !== picked,
                        );
                  }, picked + " 감정을 삭제했어요.");
                  setMood(undefined);
                }}
              >
                감정 삭제
              </Button>
            )}
          </div>
        )}
      </section>
      <section className="flex flex-col gap-2.5">
        <Label text="배경" note={d.backgrounds.length + " / 30"}>
          <Button
            icon="plus"
            small
            disabled={d.backgrounds.length >= 30}
            onClick={() => {
              change((d) => {
                const names = d.backgrounds.map((b) => b.name);
                d.backgrounds.push({
                  name: names.includes("새 배경")
                    ? another("새 배경", names)
                    : "새 배경",
                  keywords: [],
                });
              });
              setOpen(d.backgrounds.length);
            }}
          >
            새 배경
          </Button>
        </Label>
        {d.backgrounds.length ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
            {d.backgrounds.map((b, i) => (
              <li
                key={i}
                {...sort.row(i)}
                className={
                  "flex flex-col gap-2 rounded-xl " +
                  (sort.over === i ? "ring-2 ring-[#DC397D]" : "")
                }
              >
                <button
                  type="button"
                  aria-label={b.name + " 배경 고치기"}
                  onClick={() => setOpen(i)}
                >
                  <Pic
                    id={b.assetId}
                    alt=""
                    position="50% 50%"
                    className="h-[140px] w-full rounded-xl"
                  />
                </button>
                <div className="flex items-center justify-between">
                  <span className="truncate font-semibold">{b.name}</span>
                  <Grip {...sort.handle(i, d.backgrounds.length, b.name)} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {b.keywords.length ? (
                    b.keywords.map((k) => <Chip key={k}>{k}</Chip>)
                  ) : (
                    <span className="text-[13px] text-[#71717A]">
                      {d.backgrounds.findIndex((x) => !x.keywords.length) === i
                        ? "기본 배경"
                        : "연출 씬에서만"}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-[#F8F8FA] px-4 py-6 text-center text-[#71717A]">
            배경을 넣으면 대화에 나온 키워드에 맞춰 바뀌어요.
          </p>
        )}
      </section>
      {open === "mood" && <AddMood onClose={() => setOpen(null)} />}
      {typeof open === "number" && d.backgrounds[open] && (
        <EditPlace i={open} onClose={() => setOpen(null)} />
      )}
    </Main>
  );
}
function EditPlace({ i, onClose }: { i: number; onClose: () => void }) {
  const { d, change, upload } = useEditor();
  const b = d.backgrounds[i];
  const before = useRef(b.name);
  const [name, setName] = useState(b.name);
  const taken = d.backgrounds.some((x, n) => n !== i && x.name === name.trim());
  const close = () => {
    const to = name.trim();
    if (to && !taken && to !== before.current)
      change((d) => {
        d.backgrounds[i].name = to;
        for (const s of d.starts)
          s.prologue = rewrite(s.prologue ?? "", (b) =>
            b.kind === "background" && b.text === before.current
              ? { ...b, text: to }
              : b,
          );
      });
    onClose();
  };
  return (
    <Dialog title="배경" onClose={close}>
      <Files
        label="배경 이미지 넣기"
        className="block h-[200px] overflow-hidden rounded-xl"
        onFiles={async ([file]) => {
          const id = await upload(file, "background", name || "배경");
          if (id) change((d) => void (d.backgrounds[i].assetId = id));
        }}
      >
        <Pic
          id={b.assetId}
          alt=""
          position="50% 50%"
          className="h-full w-full"
        />
        <span className="absolute bottom-2 right-2 rounded-lg bg-[#18181B]/80 px-2.5 py-1 text-[13px] font-semibold text-white">
          {b.assetId ? "이미지 바꾸기" : "이미지 넣기"}
        </span>
      </Files>
      <Input
        label="이름"
        required
        max={40}
        value={name}
        onChange={(v) => setName(v.replace(/[|\[\]]/g, ""))}
        hint={taken ? "다른 배경이 쓰는 이름이에요." : undefined}
      />
      <Words
        label="바뀌는 키워드"
        values={b.keywords}
        onChange={(v) => change((d) => void (d.backgrounds[i].keywords = v))}
      />
      <p className="text-[13px] text-[#71717A]">
        대화에 키워드가 나오면 이 배경으로 바뀌어요. 키워드가 없는 첫 배경이
        기본 배경이에요.
      </p>
      {d.sounds.items.some((s) => s.kind === "music") && (
        <Select
          label="이 배경의 음악"
          value={b.music ?? ""}
          onChange={(v) =>
            change((d) => void (d.backgrounds[i].music = v || undefined))
          }
          options={[
            ["", "나오던 음악 그대로"],
            ...d.sounds.items
              .filter((s) => s.kind === "music")
              .map((s): [string, string] => [s.assetId, s.name]),
          ]}
        />
      )}
      {b.assetId && <Framing key={b.assetId} id={b.assetId} />}
      <div className="flex justify-between">
        <Button
          icon="trash"
          onClick={() => {
            onClose();
            change(
              (d) => void d.backgrounds.splice(i, 1),
              "배경을 삭제했어요.",
            );
          }}
        >
          삭제
        </Button>
        <Button look="main" onClick={close}>
          완료
        </Button>
      </div>
    </Dialog>
  );
}
