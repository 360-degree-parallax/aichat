"use client";
import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { api } from "../lib/client";

// Images need the login header, so they load through fetch. One object URL per
// id lasts until the page is left; /login is a full page load.
const cache = new Map<string, Promise<string>>();
const ready = new Map<string, string>();
function load(id: string) {
  let found = cache.get(id);
  if (!found) {
    found = api("assets?id=" + id)
      .then((r) => r.blob())
      .then((b) => {
        const url = URL.createObjectURL(b);
        ready.set(id, url);
        return url;
      });
    found.catch(() => cache.delete(id));
    cache.set(id, found);
  }
  return found;
}

export function useImages(ids: (string | null | undefined)[]) {
  const [, setLoaded] = useState(0);
  const wanted = ids.filter(Boolean).join();
  useEffect(() => {
    for (const id of wanted.split(",").filter(Boolean))
      if (!ready.has(id))
        load(id).then(
          () => setLoaded((n) => n + 1),
          () => {},
        );
  }, [wanted]);
  return Object.fromEntries(
    wanted
      .split(",")
      .filter((id) => ready.has(id))
      .map((id) => [id, ready.get(id)!]),
  );
}

export function Picture({
  id,
  alt = "",
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { id: string }) {
  const url = useImages([id])[id];
  // Until it arrives the frame keeps its place.
  return <img {...props} src={url} alt={alt} data-image={id} />;
}
