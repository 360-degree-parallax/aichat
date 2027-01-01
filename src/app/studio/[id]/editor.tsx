"use client";
import { createContext, useContext } from "react";
import type { Full } from "../../../lib/upgrade";
import type { Notice, Screen } from "../../../lib/review";
import type { Kind } from "../../../lib/browser";
export type Edition = { version: number; summary: string; created_at: string };
export type Work = {
  id: string;
  published: number | null;
  editions: Edition[];
  played: string[];
  prices: { id: string; name: string; price: number; listPrice: number }[];
};
// Start values and a first line handed over from the event screen.
export type Launch = { text: string; values: Record<string, number> };
export type Editor = {
  d: Full;
  work: Work;
  notices: Notice[];
  // Edits a copy. A label offers an undo, used when something is removed.
  change: (edit: (d: Full) => void, undo?: string) => void;
  go: (screen: Screen, item?: number) => void;
  item: number;
  select: (item: number) => void;
  // Saves everything typed so far and returns the saved version.
  flush: () => Promise<number>;
  reload: () => Promise<void>;
  act: (body: Record<string, unknown>) => Promise<void>;
  upload: (file: File, kind: Kind, name: string) => Promise<string | null>;
  cut: (ids: string[]) => Promise<void>;
  busy: string;
  launch: Launch | null;
  setLaunch: (launch: Launch | null) => void;
};
export const EditorContext = createContext<Editor | null>(null);
export const useEditor = () => useContext(EditorContext)!;
// Every place in a draft that can point at one image.
export function replaceImage(d: Full, from: string, to: string) {
  const swap = (id?: string) => (id === from ? to : id);
  d.cover = swap(d.cover);
  d.posters = d.posters?.map((id) => swap(id)!);
  for (const c of d.cast)
    if (c.visuals) {
      c.visuals.portrait = swap(c.visuals.portrait);
      for (const e of c.visuals.expressions) e.assetId = swap(e.assetId)!;
    }
  for (const b of d.backgrounds) b.assetId = swap(b.assetId);
  for (const m of d.media.items) m.assetId = swap(m.assetId)!;
  if (d.motions[from]) {
    d.motions[to] = d.motions[from];
    delete d.motions[from];
  }
}
