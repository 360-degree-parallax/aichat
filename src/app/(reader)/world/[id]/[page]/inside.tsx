"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "../../../../../lib/browser";
import { ink } from "../../../../../lib/realm";
import { Realm } from "../../../../realm";
import { Icon, useToast } from "../../../../studio/ui";
import { State } from "../../../cards";
import { see } from "../seen";
import { useWorld } from "../use";

// One save at a time. While one is on its way only the newest waits.
function useKeep(chatId: string, id: string) {
  const toast = useToast();
  const wait = useRef<{ data: unknown } | null>(null);
  const busy = useRef(false);
  return useCallback(
    async (data: unknown) => {
      wait.current = { data };
      if (busy.current) return;
      busy.current = true;
      try {
        while (wait.current) {
          const next: { data: unknown } = wait.current;
          wait.current = null;
          await call("realms", "PUT", { chatId, id, data: next.data });
          // A page that saves without stopping must not flood the server.
          await new Promise((r) => setTimeout(r, 400));
        }
      } catch {
        wait.current = null;
        toast("방금 한 일을 저장하지 못했어요.");
      } finally {
        busy.current = false;
      }
    },
    [chatId, id, toast],
  );
}
export function Inside({ id, page }: { id: string; page: string }) {
  const router = useRouter();
  const { world, error, reload } = useWorld(id);
  const keep = useKeep(id, page);
  const [broken, setBroken] = useState(false);
  const home = "/world/" + id + "#" + page;
  const open = !!world?.pages.some((p) => p.id === page);
  useEffect(() => {
    if (open) see(id, page);
  }, [id, page, open]);
  if (!world) return <State error={error} retry={reload} />;
  const p = world.pages.find((p) => p.id === page);
  if (!p) return <State>지금은 들어갈 수 없는 곳이에요.</State>;
  return (
    <div className="absolute inset-0 flex h-(--tall) flex-col overflow-hidden">
      <header
        className="flex h-14 shrink-0 items-center px-2"
        style={{ background: p.color, color: ink(p.color) }}
      >
        <button
          type="button"
          aria-label="월드로 돌아가기"
          className="flex h-11 w-11 items-center justify-center"
          onClick={() => router.push(home)}
        >
          <Icon name="left" size={24} />
        </button>
        <h1 className="min-w-0 flex-1 truncate pr-11 text-center text-[17px] font-bold">
          {p.name}
        </h1>
      </header>
      <div className="relative min-h-0 flex-1" style={{ background: p.color }}>
        {broken ? (
          <div className="absolute inset-0 bg-[#0a080e]">
            <State>이 화면을 열지 못했어요. 잠시 뒤에 다시 와 주세요.</State>
          </div>
        ) : (
          <Realm
            title={p.name}
            code={p.code}
            data={p.data}
            story={world.story}
            images={world.images}
            onSave={(data) => void keep(data)}
            onBack={() => router.push(home)}
            onError={(_, fatal) => fatal && setBroken(true)}
          />
        )}
      </div>
    </div>
  );
}
