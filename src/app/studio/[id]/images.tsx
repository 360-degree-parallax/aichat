"use client";
import { useRef, useState } from "react";
import { rewrite } from "../../../lib/script";
import {
  Button,
  Chip,
  Dialog,
  Files,
  Grip,
  Head,
  Input,
  Label,
  moved,
  Pic,
  Select,
  useSort,
  Words,
} from "../ui";
import { useEditor } from "./editor";
import { FramingButton } from "./framing";
import { another, Main } from "./parts";
export function Images() {
  const { d, change } = useEditor();
  const [open, setOpen] = useState<number | null>(null);
  const sort = useSort((a, b) =>
    change((d) => void (d.backgrounds = moved(d.backgrounds, a, b))),
  );
  return (
    <Main>
      <Head
        title="배경"
        note="이야기하는 동안 글 뒤에 어둡게 깔려요. 하루 일정과 전투 화면에도 쓰이고, 배경마다 음악을 정할 수 있어요."
      />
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
      {open !== null && d.backgrounds[open] && (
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
      {b.assetId && (
        <div className="self-start">
          <FramingButton
            id={b.assetId}
            role="place"
            title={(b.name || "배경") + " 위치"}
          />
        </div>
      )}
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
