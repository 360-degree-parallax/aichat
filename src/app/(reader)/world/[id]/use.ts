"use client";
import { useLoad } from "../../../session";
import type { World } from "../../../../lib/realm";
// A talk's world, with the day its story has reached.
export function useWorld(id: string) {
  const world = useLoad<World>("realms?chatId=" + encodeURIComponent(id));
  const open = !!world.data?.pages.length;
  const now = useLoad<{ progress?: { world?: { day?: number } } }>(
    open ? "chat?quote=1&chatId=" + encodeURIComponent(id) : null,
  );
  const wait = open && !now.data && !now.error;
  return {
    world:
      world.data && !wait
        ? {
            ...world.data,
            story: {
              ...world.data.story,
              day: now.data?.progress?.world?.day ?? null,
            },
          }
        : undefined,
    error: world.error,
    reload: world.reload,
  };
}
