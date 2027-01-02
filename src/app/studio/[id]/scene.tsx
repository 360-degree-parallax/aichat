"use client";
import { useEffect, useEffectEvent, useRef } from "react";
import {
  autocompletion,
  completionKeymap,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState, StateEffect, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  placeholder,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { assetUrl } from "../../../lib/browser";
import { builtin, command, effect, moments, silence } from "../../../lib/cue";
import { feeling, line, lookOf, tag, keeping, kept } from "../../../lib/script";
import type { Full } from "../../../lib/upgrade";
import { effectNames, fresh } from "./framing";

type Mark = { image?: string; unknown?: boolean; effect?: boolean };
// What a tag or a name in the script points at in this work.
function find(d: Full, kind: string, name: string, mood?: string): Mark {
  const look = lookOf(d);
  const has = (x: { name: string }) => x.name === name;
  const sound = d.sounds.items.some(has);
  if (kind === "bg") {
    const place = look.places?.find(has);
    return { image: place?.assetId, unknown: !place };
  }
  if (kind === "media") {
    const item = look.media?.find(has);
    return {
      image: item?.assetId,
      unknown: !item && !sound && !builtin[name],
    };
  }
  if (kind === "music") return { unknown: name !== silence && !sound };
  if (kind === "fx") return { effect: true, unknown: !effect(name) };
  const who = look.cast?.find(has);
  const face = feeling(who?.expressions ?? [], mood)?.assetId;
  return {
    image: face ?? who?.portrait,
    unknown: !!who && !!mood && mood !== "기본" && !face,
  };
}
class Token extends WidgetType {
  constructor(
    readonly text: string,
    readonly person: boolean,
    readonly mark: Mark,
  ) {
    super();
  }
  eq(o: Token) {
    return (
      o.text === this.text &&
      o.mark.image === this.mark.image &&
      o.mark.unknown === this.mark.unknown
    );
  }
  toDOM() {
    const box = document.createElement("span");
    box.className =
      "sc-token" +
      (this.person ? " sc-person" : "") +
      (this.mark.unknown ? " sc-unknown" : "");
    if (this.mark.unknown)
      box.title = this.person
        ? "이 표정 그림이 없어서 기본 그림으로 나와요"
        : "등록되지 않은 이름이에요";
    else if (this.mark.effect) box.title = "눌러서 세기와 시간을 바꿔요";
    if (this.mark.image) {
      const img = document.createElement("img");
      img.alt = "";
      void assetUrl(this.mark.image).then(
        (url) => (img.src = url),
        () => img.remove(),
      );
      box.append(img);
    }
    box.append(this.text);
    return box;
  }
  ignoreEvent() {
    return false;
  }
}
// The part of a line that is shown as one piece.
function token(text: string) {
  const from = /^[\s`]*/.exec(text)![0].length;
  const rest = text.slice(from);
  const own = tag.exec(rest);
  if (own)
    return { from, to: from + own[0].length, kind: own[1], name: own[2] };
  const said = line.exec(rest);
  if (!said) return null;
  return {
    from,
    to: from + rest.indexOf("::") + 2,
    kind: "",
    name: said[1].trim(),
    mood: said[2]?.trim(),
  };
}
const redraw = StateEffect.define<null>();
function decorate(view: EditorView, d: Full): DecorationSet {
  const out = new RangeSetBuilder<Decoration>();
  let n = 0;
  for (let i = 1; i <= view.state.doc.lines; i++) {
    const row = view.state.doc.line(i);
    const blank = !row.text.replace(/`/g, "").trim();
    if (!blank) n++;
    out.add(
      row.from,
      row.from,
      Decoration.line({
        class: blank ? "sc-blank" : "sc-frame",
        attributes: blank ? {} : { "data-n": String(n) },
      }),
    );
    const t = token(row.text);
    if (t)
      out.add(
        row.from + t.from,
        row.from + t.to,
        Decoration.replace({
          widget: new Token(
            row.text.slice(t.from, t.to),
            !t.kind,
            find(d, t.kind, t.name, t.mood),
          ),
        }),
      );
  }
  return out.finish();
}
const plain = (s: string) => s.normalize("NFD").toLowerCase();
// Puts a finished tag on a line of its own.
const whole =
  (text: string) =>
  (view: EditorView, _: Completion, from: number, to: number) => {
    const row = view.state.doc.lineAt(from);
    const before = view.state.sliceDoc(row.from, from).trim() ? "\n" : "";
    const insert = before + text + "\n";
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      userEvent: "input.complete",
    });
  };
// Leaves the cursor between the quotes.
const says =
  (who: string) =>
  (view: EditorView, _: Completion, from: number, to: number) => {
    const row = view.state.doc.lineAt(from);
    const head =
      (view.state.sliceDoc(row.from, from).trim() ? "\n" : "") + who + "::";
    const rest = view.state.sliceDoc(to, row.to).trim();
    view.dispatch({
      changes: { from, to, insert: head + (rest ? "" : '""') },
      selection: { anchor: from + head.length + (rest ? 0 : 1) },
      userEvent: "input.complete",
    });
  };
function suggest(d: Full) {
  const look = lookOf(d);
  return (context: CompletionContext): CompletionResult | null => {
    const at = context.matchBefore(/@[^@\n]*$/);
    if (!at) return null;
    const word = at.text.slice(1);
    const match = (s: string) => plain(s).includes(plain(word.trim()));
    const options: (Completion & { image?: string })[] = [];
    const add = (
      section: string,
      rank: number,
      label: string,
      apply: Completion["apply"],
      image?: string,
      detail?: string,
    ) =>
      options.push({
        label,
        apply,
        image,
        detail,
        section: { name: section, rank },
      });
    // Once a character is chosen, their feelings are offered.
    const who = look.cast?.find((c) => c.name && word.startsWith(c.name + "_"));
    // Then how long the picture stays.
    const shot = look.media?.find(
      (m) => m.name && word.startsWith(m.name + "|"),
    );
    if (shot) {
      const own = plain(word.slice(shot.name.length + 1)).trim();
      const typed = kept(keeping(own.normalize("NFC")));
      const times = ["", "1턴", "3턴", "5턴", "3줄", "5줄"];
      if (typed && !times.includes(typed)) times.unshift(typed);
      for (const t of times)
        if (plain(t || "다음 대사까지").includes(own))
          add(
            shot.name + " 유지",
            0,
            t || "다음 대사까지",
            whole("{media::" + shot.name + (t ? "|" + t : "") + "}"),
            shot.assetId,
          );
    } else if (who) {
      const mood = plain(word.slice(who.name.length + 1));
      for (const m of ["", ...d.emotions])
        if (plain(m || "기본").includes(mood))
          add(
            who.name,
            0,
            m || "기본",
            says(who.name + (m ? "_" + m : "")),
            feeling(who.expressions, m)?.assetId ?? who.portrait,
            m && !feeling(who.expressions, m) ? "이미지 없음" : undefined,
          );
    } else {
      if (match("주인공{user}"))
        add("주인공", 0, "{user}", says("{user}"), undefined, "주인공의 대사");
      for (const c of look.cast ?? [])
        if (c.name && match(c.name))
          add(
            "캐릭터",
            1,
            c.name,
            d.emotions.length
              ? (view, _, from, to) => {
                  const insert = "@" + c.name + "_";
                  view.dispatch({
                    changes: { from, to, insert },
                    selection: { anchor: from + insert.length },
                  });
                  setTimeout(() => startCompletion(view));
                }
              : says(c.name),
            c.portrait,
          );
      for (const p of look.places ?? [])
        if (match("배경" + p.name))
          add("배경", 2, p.name, whole("{bg::" + p.name + "}"), p.assetId);
      for (const m of look.media ?? [])
        if (match("상황" + m.name))
          add(
            "상황",
            3,
            m.name,
            (view, _, from, to) => {
              const insert = "@" + m.name + "|";
              view.dispatch({
                changes: { from, to, insert },
                selection: { anchor: from + insert.length },
              });
              setTimeout(() => startCompletion(view));
            },
            m.assetId,
          );
      const noises = d.sounds.items
        .filter((s) => s.kind === "effect")
        .map((s) => s.name);
      for (const s of new Set([...noises, ...Object.keys(builtin)]))
        if (match("효과음" + s))
          add("효과음", 4, s, whole("{media::" + s + "}"));
      const songs = d.sounds.items.filter((s) => s.kind === "music");
      if (songs.length)
        for (const s of [...songs.map((s) => s.name), silence])
          if (match("음악" + s))
            add(
              "음악",
              5,
              s === silence ? "음악 끄기" : s,
              whole("{music::" + s + "}"),
            );
      for (const name of Object.keys(moments))
        if (match("연출 장면 세트" + name))
          add("장면 세트", 6, name, whole("{fx::세트 " + name + " 보통}"));
      for (const [k, name] of Object.entries(effectNames))
        if (k !== "set" && match("연출" + name))
          add(
            "연출",
            7,
            name,
            whole("{fx::" + command(fresh[k as keyof typeof fresh]) + "}"),
          );
    }
    return options.length
      ? {
          from: at.from,
          options,
          filter: false,
          update: (_r, _f, _t, next) => suggest(d)(next),
        }
      : null;
  };
}
// A line that ends with a closing quote is left behind, not split.
function enter(view: EditorView) {
  const { main } = view.state.selection;
  const row = view.state.doc.lineAt(main.head);
  if (!main.empty || !/^["'”’]$/.test(view.state.sliceDoc(main.head, row.to)))
    return false;
  view.dispatch({
    changes: { from: row.to, insert: "\n" },
    selection: { anchor: row.to + 1 },
    userEvent: "input",
    scrollIntoView: true,
  });
  return true;
}
export type Spot = { from: number; to: number; text: string; upto: string };
export function Scene({
  value,
  d,
  onChange,
  onLine,
  onEffect,
}: {
  value: string;
  d: Full;
  onChange: (text: string) => void;
  // Everything up to the end of the line the cursor is on.
  onLine: (upto: string) => void;
  onEffect: (spot: Spot) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const latest = useRef(d);
  const changed = useEffectEvent(onChange);
  const moved = useEffectEvent(onLine);
  const opened = useEffectEvent(onEffect);
  const first = useEffectEvent(() => value);
  useEffect(() => {
    let last = 0;
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: first(),
        extensions: [
          history(),
          autocompletion({
            override: [(context) => suggest(latest.current)(context)],
            icons: false,
            maxRenderedOptions: 200,
            addToOptions: [
              {
                position: 10,
                render: (o) => {
                  const id = (o as { image?: string }).image;
                  const box = document.createElement("span");
                  box.className = "sc-thumb";
                  if (id) {
                    const img = document.createElement("img");
                    img.alt = "";
                    void assetUrl(id).then(
                      (url) => (img.src = url),
                      () => {},
                    );
                    box.append(img);
                  }
                  return box;
                },
              },
            ],
          }),
          keymap.of([
            ...completionKeymap,
            { key: "Enter", run: enter },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ "aria-label": "연출 씬" }),
          placeholder(
            "장면을 적어요. @를 치면 캐릭터와 배경을 넣을 수 있어요.",
          ),
          ViewPlugin.fromClass(
            class {
              marks: DecorationSet;
              constructor(view: EditorView) {
                this.marks = decorate(view, latest.current);
              }
              update(u: {
                docChanged: boolean;
                view: EditorView;
                transactions: readonly {
                  effects: readonly StateEffect<unknown>[];
                }[];
              }) {
                if (
                  u.docChanged ||
                  u.transactions.some((t) =>
                    t.effects.some((e) => e.is(redraw)),
                  )
                )
                  this.marks = decorate(u.view, latest.current);
              }
            },
            {
              decorations: (p) => p.marks,
              provide: (p) =>
                EditorView.atomicRanges.of(
                  (view) => view.plugin(p)?.marks ?? Decoration.none,
                ),
            },
          ),
          EditorView.updateListener.of((u) => {
            const outside = u.transactions.some((t) => t.isUserEvent("sync"));
            if (u.docChanged && !outside) changed(u.state.doc.toString());
            if (!u.selectionSet && !u.docChanged) return;
            const row = u.state.doc.lineAt(u.state.selection.main.head);
            if (outside || (row.number === last && !u.docChanged)) return;
            last = row.number;
            moved(u.state.sliceDoc(0, row.to));
          }),
          EditorView.domEventHandlers({
            click(e, view) {
              const el = (e.target as Element).closest?.(".sc-token");
              if (!el) return;
              const row = view.state.doc.lineAt(view.posAtDOM(el));
              const t = token(row.text);
              if (t?.kind !== "fx") return;
              opened({
                from: row.from + t.from,
                to: row.from + t.to,
                text: t.name,
                upto: view.state.sliceDoc(0, row.from),
              });
            },
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []);
  // An undo, a rename or a dialog changed the draft from outside.
  useEffect(() => {
    const v = view.current!;
    const now = v.state.doc.toString();
    if (now !== value)
      v.dispatch({
        changes: { from: 0, to: now.length, insert: value },
        userEvent: "sync",
      });
  }, [value]);
  useEffect(() => {
    latest.current = d;
    view.current!.dispatch({ effects: redraw.of(null) });
  }, [d]);
  return <div ref={host} className="sc" />;
}
