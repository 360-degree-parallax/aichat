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
  busy: string;
  launch: Launch | null;
  setLaunch: (launch: Launch | null) => void;
};
export const EditorContext = createContext<Editor | null>(null);
export const useEditor = () => useContext(EditorContext)!;
