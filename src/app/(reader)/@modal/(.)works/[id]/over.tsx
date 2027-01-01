"use client";
import { usePathname } from "next/navigation";
import { Detail } from "../../../detail";
// This slot keeps its last page while other pages open, so it hides itself.
export function Over({ id }: { id: string }) {
  return usePathname() === "/works/" + id ? <Detail id={id} /> : null;
}
