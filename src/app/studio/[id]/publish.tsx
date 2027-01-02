"use client";
import { keywords } from "../../../lib/logo";
import { toneNames, tones } from "../../../lib/tone";
import { Counts, Only, Thumb, type Work } from "../../(reader)/cards";
import { useLoad } from "../../session";
import { aimed, aims } from "../../../lib/taste";
import { useState } from "react";
import { explain, Failure } from "../../../lib/browser";
import {
  Area,
  Button,
  Grip,
  moved,
  useSort,
  Chip,
  Dialog,
  Files,
  Head,
  Icon,
  Input,
  Label,
  Pic,
  Shown,
  Switch,
  useToast,
  Words,
  Count,
} from "../ui";
import { useEditor, type Edition } from "./editor";
import { Logo } from "./logo";
import { Main } from "./parts";
const genres = ["현대", "로맨스", "판타지", "스릴러", "오피스", "학원"];
function Preview() {
  const { d, work } = useEditor();
  // Counts come from the open version. A new work starts from nothing.
  const live = useLoad<{ works: Work[] }>(
    work.published ? "works?scope=public&id=" + work.id : null,
  ).data?.works[0];
  const words = keywords(d.tags, d.genre);
  const title = d.title || "제목";
  return (
    <aside
      aria-label="배치 예시"
      className="st-scroll shrink-0 overflow-y-auto border-l border-[#E4E4E7] bg-[#FAFAFB] max-lg:hidden lg:w-[320px] xl:w-[380px]"
    >
      <div className="flex h-12 items-center border-b border-[#E4E4E7] bg-white px-4 text-[15px] font-bold">
        배치 예시
      </div>
      <div className="mx-auto flex max-w-[330px] flex-col gap-1.5 px-5 py-5">
        <div className="relative">
          <Thumb work={{ ...d, id: work.id, title }} />
          {d.exclusive && <Only corner />}
        </div>
        <b className="mt-2 text-[17px] leading-[1.35]">{title}</b>
        <span className="text-[14px] text-[#71717A]">
          {words.join(" · ") || "키워드를 넣으면 여기에 보여요"}
        </span>
        <Counts likes={live?.likes ?? 0} plays={live?.plays ?? 0} />
      </div>
    </aside>
  );
}
const most = 10;
// Finished thumbnails, title and all. Readers see them as they are.
function Posters() {
  const { d, change, upload } = useEditor();
  const list = d.posters ?? [];
  const put = (next: string[], undo?: string) =>
    change((d) => void (d.posters = next.length ? next : undefined), undo);
  const sort = useSort((a, b) => put(moved(list, a, b)));
  const add = async (files: File[]) => {
    for (const file of files.slice(0, most - list.length)) {
      const id = await upload(file, "cover", (d.title || "작품") + " 통썸네일");
      if (id)
        change(
          (d) => void (d.posters = [...(d.posters ?? []), id].slice(0, most)),
        );
    }
  };
  return (
    <div className="flex flex-col gap-2.5">
      <Label text="통썸네일 4:5" note={list.length + " / " + most} />
      <p className="-mt-1 text-[13px] text-[#71717A]">
        제목까지 그려 넣은 완성 이미지예요. 올리면 로고와 글자를 얹지 않고
        그대로 보여요. 맨 앞이 대표이고, 홈에서는 차례로 바뀌어요. GIF와
        움직이는 WebP는 4MB까지 움직이는 그대로 올라가요.
      </p>
      <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
        {list.map((id, i) => (
          <li
            key={id}
            {...sort.row(i)}
            className={
              "relative flex flex-col gap-1 rounded-xl " +
              (sort.over === i ? "ring-2 ring-[#C42C6B]" : "")
            }
          >
            <Pic
              id={id}
              alt={"통썸네일 " + (i + 1)}
              className="aspect-[4/5] w-full rounded-xl"
            />
            {!i && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-[#C42C6B] px-2 py-0.5 text-[12px] font-bold text-white">
                대표
              </span>
            )}
            <span className="flex justify-between">
              <Grip {...sort.handle(i, list.length, "통썸네일 " + (i + 1))} />
              <button
                type="button"
                aria-label={"통썸네일 " + (i + 1) + " 삭제"}
                className="flex h-7 w-7 items-center justify-center text-[#71717A] hover:text-[#18181B]"
                onClick={() =>
                  put(
                    list.filter((x) => x !== id),
                    "통썸네일을 지웠어요.",
                  )
                }
              >
                <Icon name="trash" size={16} />
              </button>
            </span>
          </li>
        ))}
        {list.length < most && (
          <li>
            <Files
              multiple
              gif
              label="통썸네일 올리기"
              className="flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#A1A1AA] text-[13px] font-semibold"
              onFiles={add}
            >
              <Icon name="plus" size={18} />
              여러 장 올리기
            </Files>
          </li>
        )}
      </ol>
    </div>
  );
}
export function Publish() {
  const { d, change, upload } = useEditor();
  const [own, setOwn] = useState(!!d.genre && !genres.includes(d.genre));
  return (
    <>
      <Main>
        <Head title="발행 설정" note="홈과 상세 페이지에 보이는 내용이에요." />
        <div className="flex gap-5 max-sm:flex-col">
          <div className="flex flex-col gap-2">
            <Label text="썸네일 3:4" required={!d.posters?.length} />
            <Files
              gif
              label={d.cover ? "썸네일 바꾸기" : "썸네일 넣기"}
              className="aspect-[3/4] w-[182px] overflow-hidden rounded-[14px]"
              onFiles={async ([file]) => {
                const id = await upload(file, "cover", d.title || "썸네일");
                if (id) change((d) => void (d.cover = id));
              }}
            >
              <Pic id={d.cover} alt="썸네일" className="h-full w-full" />
              <span className="absolute bottom-2 right-2 rounded-lg bg-[#18181B]/80 px-2.5 py-1 text-[12px] font-semibold text-white">
                {d.cover ? "바꾸기" : "이미지 넣기"}
              </span>
            </Files>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <Input
              label="제목"
              required
              max={80}
              value={d.title}
              onChange={(v) => change((d) => void (d.title = v))}
            />
            <Area
              label="소개글"
              max={400}
              rows={3}
              value={d.intro}
              onChange={(v) => change((d) => void (d.intro = v))}
            />
            <Area
              rows={2}
              label="MD 추천 문구"
              hint="홈에서 그림 아래에 나와요. 줄을 바꾸면 그대로 보이고, 비우면 소개글 첫 문장이 나와요."
              max={60}
              value={d.pitch ?? ""}
              onChange={(v) => change((d) => void (d.pitch = v || undefined))}
            />
          </div>
        </div>
        <Posters />
        {!d.posters?.length && <Logo />}
        <div className="flex flex-col gap-2">
          <Label text="장르" />
          <div className="flex flex-wrap gap-2">
            {[...genres, "직접 쓰기"].map((g) => {
              const on = g === "직접 쓰기" ? own : !own && d.genre === g;
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setOwn(g === "직접 쓰기");
                    change(
                      (d) => void (d.genre = g === "직접 쓰기" || on ? "" : g),
                    );
                  }}
                  className={
                    "h-9 rounded-full px-4 font-semibold " +
                    (on
                      ? "bg-[#18181B] text-white"
                      : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
                  }
                >
                  {g}
                </button>
              );
            })}
          </div>
          {own && (
            <Input
              label="장르 이름"
              max={30}
              value={d.genre}
              onChange={(v) => change((d) => void (d.genre = v))}
            />
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label text="대상" />
          <div className="flex flex-wrap gap-2">
            {[...aims, "모두"].map((a) => {
              const aim = aims.find((x) => d.tags.includes(x)) ?? "모두";
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={a === aim}
                  onClick={() =>
                    change(
                      (d) =>
                        void (d.tags = aimed(
                          d.tags,
                          a === "모두" ? "" : a,
                        ).slice(0, 10)),
                    )
                  }
                  className={
                    "h-9 rounded-full px-4 font-semibold " +
                    (a === aim
                      ? "bg-[#18181B] text-white"
                      : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
                  }
                >
                  {a}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label text="작품 색" />
          <div className="flex flex-wrap gap-2">
            {toneNames.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={d.tone === t}
                onClick={() =>
                  change((d) => void (d.tone = d.tone === t ? undefined : t))
                }
                className={
                  "flex h-9 items-center gap-2 rounded-full px-4 font-semibold " +
                  (d.tone === t
                    ? "bg-[#18181B] text-white"
                    : "border border-[#E4E4E7] hover:bg-[#F8F8FA]")
                }
              >
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ background: tones[t].key }}
                />
                {tones[t].name}
              </button>
            ))}
          </div>
        </div>
        <Words
          label="키워드 (앞의 3개가 표지에 보여요)"
          length={30}
          values={d.tags}
          onChange={(v) => change((d) => void (d.tags = v))}
        />
        <Switch
          label="FEVER에서만 공개해요"
          note="켜면 표지에 독점 표시가 붙어요. 다른 곳에도 올린 작품이면 꺼 주세요."
          on={!!d.exclusive}
          onChange={(on) => change((d) => void (d.exclusive = on))}
        />
      </Main>
      <Preview />
    </>
  );
}
const date = (s: string) =>
  new Date(s).toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
export function Versions() {
  const { d, work, notices, act, reload, flush, go } = useEditor();
  const toast = useToast();
  const [summary, setSummary] = useState("");
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Edition | "withdraw" | null>(null);
  const next = "v" + (work.editions.length + 1);
  const blocked = notices.some((n) => n.blocking);
  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await job();
      toast(done);
      setAsk(null);
    } catch (e) {
      toast(
        e instanceof Failure && e.status === 422
          ? "아직 채울 곳이 있어요. 위의 목록을 확인해 주세요."
          : e instanceof Failure && e.status === 403
            ? "운영 정책으로 멈춘 에피소드라 발행할 수 없어요."
            : explain(e),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Main>
        <Head
          title="버전 관리"
          note="수정할 곳을 보고 발행해요. 발행한 버전도 여기에 모여요."
        >
          <Button
            icon="undo"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await flush();
                await reload();
              }, "다시 확인했어요.")
            }
          >
            다시 검사
          </Button>
          <Button
            look="main"
            disabled={busy || blocked || !summary.trim() || !rights}
            onClick={() =>
              run(async () => {
                await act({
                  action: "publish",
                  summary: summary.trim(),
                  rightsConfirmed: true,
                });
                setSummary("");
                setRights(false);
              }, next + "를 발행했어요.")
            }
          >
            {next} 발행하기
          </Button>
        </Head>
        <section className="flex flex-col gap-3 rounded-[14px] border border-[#E4E4E7] p-4">
          <h2 className="text-[16px] font-bold">
            {blocked
              ? "발행 전 필수 항목을 입력해 주세요."
              : "지금 발행할 수 있어요"}
          </h2>
          {!blocked && (
            <div className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-white">
                <Icon name="check" size={14} />
              </span>
              <div>
                <div className="font-semibold">발행에 필요한 항목</div>
                <div className="text-[13px] text-[#71717A]">
                  발행 설정 · 세계관 · 캐릭터 {d.cast.length}명 · 프롤로그{" "}
                  {d.starts.length}개
                </div>
              </div>
            </div>
          )}
          {notices.map((n) => (
            <div key={n.title} className="flex items-center gap-3">
              <span
                className={
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full " +
                  (n.blocking
                    ? "bg-[#C42C6B] text-white"
                    : "bg-[#FCE7F0] text-[#9D1F54]")
                }
              >
                <Icon name="info" size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {n.title}
                  {n.blocking && (
                    <span className="ml-2 text-[12px] text-[#C42C6B]">
                      꼭 필요해요
                    </span>
                  )}
                </div>
                <div className="text-[13px] text-[#71717A]">{n.hint}</div>
              </div>
              <Button small onClick={() => go(n.screen)}>
                고치러 가기
              </Button>
            </div>
          ))}
        </section>
        <div className="flex flex-col gap-2">
          <Label text={next + " 업데이트 노트"} required>
            <Count n={summary.length} max={300} />
          </Label>
          <textarea
            aria-label={next + " 업데이트 노트"}
            rows={2}
            maxLength={300}
            className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-3 leading-[1.65]"
            placeholder="예: 지하 주차장 프롤로그를 더했어요."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <div className="self-start">
            <Shown />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 self-start">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[#C42C6B]"
            checked={rights}
            onChange={(e) => setRights(e.target.checked)}
          />
          올린 글과 그림을 쓸 권리가 있어요.
        </label>
        <section className="flex flex-col">
          <div className="flex flex-wrap justify-between gap-2 border-b border-[#E4E4E7] pb-2">
            <h2 className="font-bold">버전 목록</h2>
            <span className="text-[13px] text-[#71717A]">
              플레이 중인 주인공은 시작한 버전으로 이어서 해요
            </span>
          </div>
          {!work.editions.length && (
            <p className="py-8 text-center text-[#71717A]">
              아직 발행한 버전이 없어요.
            </p>
          )}
          {work.editions.map((e, i) => {
            const open = e.version === work.published;
            return (
              <div
                key={e.version}
                className="flex items-center gap-3 border-b border-[#E4E4E7] py-3"
              >
                <span className="w-9 shrink-0 font-bold">
                  v{work.editions.length - i}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{e.summary}</div>
                  <div className="text-[12px] text-[#71717A]">
                    {date(e.created_at)}
                  </div>
                </div>
                {open ? (
                  <>
                    <Chip tone="pink">전체 공개</Chip>
                    <Button small onClick={() => setAsk("withdraw")}>
                      나만 보기로 전환
                    </Button>
                  </>
                ) : (
                  <Button small icon="undo" onClick={() => setAsk(e)}>
                    이 버전으로
                  </Button>
                )}
              </div>
            );
          })}
        </section>
      </Main>
      <Preview />
      {ask && (
        <Dialog
          title={
            ask === "withdraw"
              ? "나만 보기로 전환할까요?"
              : "이 버전을 공개할까요?"
          }
          onClose={() => setAsk(null)}
        >
          <p>
            {ask === "withdraw"
              ? "새로 플레이를 시작할 수 없게 돼요. 이미 플레이 중인 주인공은 이어서 할 수 있어요."
              : "새로 시작하는 주인공은 ‘" +
                ask.summary +
                "’ 버전으로 플레이해요. 지금 쓰고 있는 내용은 그대로 남아요."}
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAsk(null)}>취소</Button>
            <Button
              look="main"
              disabled={busy}
              onClick={() =>
                ask === "withdraw"
                  ? run(
                      () => act({ action: "withdraw" }),
                      "나만 보기로 바꿨어요.",
                    )
                  : run(
                      () => act({ action: "rollback", edition: ask.version }),
                      "공개 버전을 바꿨어요.",
                    )
              }
            >
              {ask === "withdraw" ? "전환" : "공개"}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
