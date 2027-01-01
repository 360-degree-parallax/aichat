"use client";
import { useState } from "react";
import type { Full } from "../../../lib/upgrade";
import {
  Button,
  Chip,
  Dialog,
  Files,
  fileLook,
  Head,
  Icon,
  Input,
  Pic,
  Select,
} from "../ui";
import { useEditor } from "./editor";
import { another, Main } from "./parts";
type Item = Full["media"]["items"][number];
const uses = { ai: "AI 사용", scene: "연출 씬에서만" };
export function Media() {
  const { d, change, upload, cut } = useEditor();
  const [at, setAt] = useState<string | null>(null);
  const [use, setUse] = useState<"all" | Item["use"]>("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<"folder" | "move" | Item | null>(null);
  const { folders, items } = d.media;
  const here =
    at !== null && folders.some((f) => f.id === at)
      ? at
      : at === ""
        ? ""
        : (folders[0]?.id ?? "");
  const folder = folders.find((f) => f.id === here);
  const inside = (id: string) =>
    items.filter((m) =>
      id ? m.folder === id : !folders.some((f) => f.id === m.folder),
    );
  const all = inside(here);
  const list = all.filter((m) => use === "all" || m.use === use);
  const chosen = list.filter((m) => picked.includes(m.assetId));
  const ids = chosen.map((m) => m.assetId);
  const editItems = (edit: (m: Item) => void) =>
    change((d) =>
      d.media.items.filter((m) => ids.includes(m.assetId)).forEach(edit),
    );
  return (
    <Main>
      <Head
        title="미디어"
        note="캐릭터와 배경별로 폴더를 만들고, 언제 나올지 한 번만 적어요."
      >
        <Files
          multiple
          label="이미지 추가"
          className={fileLook}
          disabled={items.length >= 150}
          onFiles={async (files) => {
            for (const file of files.slice(0, 150 - items.length)) {
              const name =
                file.name
                  .normalize("NFC")
                  .replace(/\.[^.]+$/, "")
                  .replace(/[|\[\]]/g, "")
                  .trim()
                  .slice(0, 50) || "이미지";
              const assetId = await upload(file, "media", name);
              if (assetId)
                change((d) => {
                  const names = d.media.items.map((m) => m.name);
                  d.media.items.push({
                    assetId,
                    name: names.includes(name)
                      ? another(name, names, 60)
                      : name,
                    folder: here,
                    use: "scene",
                    public: false,
                  });
                });
            }
          }}
        >
          <Icon name="plus" />
          이미지 추가
        </Files>
      </Head>
      <div className="flex flex-wrap gap-2">
        {[...folders, { id: "", name: "미분류" }].map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === here}
            onClick={() => {
              setAt(f.id);
              setPicked([]);
            }}
            className={
              "h-9 rounded-full px-4 font-semibold " +
              (f.id === here
                ? "bg-[#18181B] text-white"
                : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
            }
          >
            {f.name || "이름 없음"} {inside(f.id).length}
          </button>
        ))}
        {folders.length < 40 && (
          <button
            type="button"
            className="flex h-9 items-center gap-1.5 rounded-full border border-dashed border-[#A1A1AA] px-4 font-semibold hover:bg-[#F8F8FA]"
            onClick={() => setOpen("folder")}
          >
            <Icon name="plus" />
            폴더 추가
          </button>
        )}
      </div>
      {folder && (
        <div className="flex flex-col gap-2.5 rounded-[14px] border border-[#E4E4E7] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="폴더 이름"
              className="h-8 w-40 rounded-lg px-1 text-[16px] font-bold hover:bg-[#F8F8FA]"
              maxLength={40}
              value={folder.name}
              onChange={(e) =>
                change(
                  (d) =>
                    void (d.media.folders.find((f) => f.id === here)!.name =
                      e.target.value),
                )
              }
            />
            {folder.castId && <Chip tone="pink">캐릭터</Chip>}
            <span className="flex-1" />
            <Button
              icon="trash"
              small
              onClick={() =>
                change((d) => {
                  d.media.folders = d.media.folders.filter(
                    (f) => f.id !== here,
                  );
                  for (const m of d.media.items)
                    if (m.folder === here) m.folder = "";
                }, "폴더를 삭제했어요. 이미지는 미분류로 옮겼어요.")
              }
            >
              폴더 삭제
            </Button>
          </div>
          <Input
            label="언제 나오는 이미지인가요?"
            hidden
            max={200}
            placeholder="예: 도윤이 화면에 있고 감정이나 행동이 묘사될 때"
            value={folder.when}
            onChange={(v) =>
              change(
                (d) =>
                  void (d.media.folders.find((f) => f.id === here)!.when = v),
              )
            }
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-[10px] bg-[#F4F4F5] p-[3px]">
          {(["all", "ai", "scene"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={u === use}
              onClick={() => setUse(u)}
              className={
                "h-8 rounded-lg px-3 text-[13px] " +
                (u === use ? "bg-white font-bold shadow-sm" : "text-[#52525B]")
              }
            >
              {u === "all" ? "전체" : uses[u]}{" "}
              {all.filter((m) => u === "all" || m.use === u).length}
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-[18px] w-[18px] accent-[#C42C6B]"
              checked={chosen.length === list.length}
              onChange={(e) =>
                setPicked(e.target.checked ? list.map((m) => m.assetId) : [])
              }
            />
            전체 선택
          </label>
        )}
      </div>
      {list.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {list.map((m) => {
            const on = ids.includes(m.assetId);
            return (
              <li key={m.assetId} className="relative flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-label={m.name + " 고치기"}
                  onClick={() => setOpen(m)}
                  className={
                    "rounded-xl " + (on ? "ring-2 ring-[#DC397D]" : "")
                  }
                >
                  <Pic
                    id={m.assetId}
                    alt=""
                    className="h-[190px] w-full rounded-xl"
                  />
                </button>
                <input
                  type="checkbox"
                  aria-label={m.name + " 선택"}
                  className="absolute left-2 top-2 h-[22px] w-[22px] cursor-pointer accent-[#C42C6B]"
                  checked={on}
                  onChange={() =>
                    setPicked(
                      on
                        ? ids.filter((x) => x !== m.assetId)
                        : [...ids, m.assetId],
                    )
                  }
                />
                <span className="pointer-events-none absolute right-2 top-2">
                  <Chip tone="dark">{m.public ? "공개" : "비공개"}</Chip>
                </span>
                <span className="truncate font-semibold">{m.name}</span>
                <span className="text-[12px] text-[#71717A]">
                  {uses[m.use]}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl bg-[#F8F8FA] px-4 py-12 text-center text-[#71717A]">
          {all.length
            ? "여기에 맞는 이미지가 없어요."
            : "이야기 중간에 보여 줄 이미지를 넣어 주세요."}
        </p>
      )}
      {chosen.length > 0 && (
        <div className="sticky bottom-4 flex flex-wrap items-center gap-2 rounded-xl bg-[#18181B] py-2 pl-4 pr-2 text-white">
          <b className="flex-1">{chosen.length}장 선택</b>
          <Button
            look="dark"
            icon="cut"
            onClick={() => cut(ids).then(() => setPicked([]))}
          >
            배경 제거
          </Button>
          <Button
            look="dark"
            icon="bolt"
            onClick={() => {
              const next = chosen.every((m) => m.use === "ai") ? "scene" : "ai";
              editItems((m) => void (m.use = next));
            }}
          >
            {chosen.every((m) => m.use === "ai")
              ? "연출 씬에서만 쓰기"
              : "AI 사용으로 바꾸기"}
          </Button>
          <Button look="dark" icon="right" onClick={() => setOpen("move")}>
            폴더 옮기기
          </Button>
          <Button
            look="dark"
            icon="trash"
            onClick={() => {
              change(
                (d) =>
                  void (d.media.items = d.media.items.filter(
                    (m) => !ids.includes(m.assetId),
                  )),
                chosen.length + "장을 삭제했어요.",
              );
              setPicked([]);
            }}
          >
            삭제
          </Button>
        </div>
      )}
      {open === "folder" && (
        <NewFolder
          onClose={() => setOpen(null)}
          onMade={(id) => {
            setAt(id);
            setPicked([]);
          }}
        />
      )}
      {open === "move" && (
        <Dialog title="어느 폴더로 옮길까요?" onClose={() => setOpen(null)}>
          <div className="flex flex-wrap gap-2">
            {[...folders, { id: "", name: "미분류" }]
              .filter((f) => f.id !== here)
              .map((f) => (
                <Button
                  key={f.id}
                  onClick={() => {
                    editItems((m) => void (m.folder = f.id));
                    setPicked([]);
                    setOpen(null);
                  }}
                >
                  {f.name || "이름 없음"}
                </Button>
              ))}
          </div>
          {!folders.length && (
            <p className="text-[#71717A]">폴더를 먼저 만들어 주세요.</p>
          )}
        </Dialog>
      )}
      {open && typeof open === "object" && (
        <EditItem id={open.assetId} onClose={() => setOpen(null)} />
      )}
    </Main>
  );
}
function NewFolder({
  onClose,
  onMade,
}: {
  onClose: () => void;
  onMade: (id: string) => void;
}) {
  const { d, change } = useEditor();
  const [name, setName] = useState("");
  const add = (name: string, castId?: string) => {
    const id = crypto.randomUUID();
    change(
      (d) =>
        void d.media.folders.push({
          id,
          name,
          castId,
          when: castId ? name + " 캐릭터가 화면에 있을 때" : "",
        }),
    );
    onMade(id);
    onClose();
  };
  const free = d.cast.filter(
    (c) => c.name && !d.media.folders.some((f) => f.castId === c.id),
  );
  return (
    <Dialog title="폴더 추가" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add(name.trim());
        }}
      >
        <Input label="폴더 이름" max={40} value={name} onChange={setName} />
        {free.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {free.map((c) => (
              <Button
                key={c.id}
                small
                icon="user"
                onClick={() => add(c.name, c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>
        )}
        <Button look="main" type="submit" disabled={!name.trim()}>
          만들기
        </Button>
      </form>
    </Dialog>
  );
}
function EditItem({ id, onClose }: { id: string; onClose: () => void }) {
  const { d, change } = useEditor();
  const m = d.media.items.find((m) => m.assetId === id);
  const [name, setName] = useState(m?.name ?? "");
  if (!m) return null;
  const taken = d.media.items.some(
    (x) => x.assetId !== id && x.name === name.trim(),
  );
  const set = (patch: Partial<Item>) =>
    change(
      (d) =>
        void Object.assign(
          d.media.items.find((m) => m.assetId === id)!,
          patch,
        ),
    );
  const close = () => {
    const to = name.trim();
    if (to && !taken && to !== m.name)
      change((d) => {
        d.media.items.find((x) => x.assetId === id)!.name = to;
        for (const s of d.starts)
          s.prologue = (s.prologue ?? "")
            .split("\n")
            .map((line) =>
              line.trim() === "[상황|" + m.name + "]"
                ? "[상황|" + to + "]"
                : line,
            )
            .join("\n");
      });
    onClose();
  };
  return (
    <Dialog title="이미지" onClose={close}>
      <Pic
        id={id}
        alt={m.name}
        className="h-[280px] w-full rounded-xl [&_img]:object-contain"
      />
      <Input
        label="이름"
        required
        max={60}
        value={name}
        onChange={(v) => setName(v.replace(/[|\[\]]/g, ""))}
        hint={
          taken
            ? "다른 이미지가 쓰는 이름이에요."
            : "AI가 이 이름을 보고 골라요."
        }
      />
      <div className="flex gap-3">
        <Select
          label="사용 설정"
          value={m.use}
          onChange={(v) => set({ use: v as Item["use"] })}
          options={[
            ["scene", "연출 씬에서만"],
            ["ai", "AI 사용"],
          ]}
        />
        <Select
          label="상세 페이지에"
          value={m.public ? "1" : ""}
          onChange={(v) => set({ public: !!v })}
          options={[
            ["", "비공개"],
            ["1", "공개"],
          ]}
        />
      </div>
      <Button look="main" onClick={close}>
        완료
      </Button>
    </Dialog>
  );
}
