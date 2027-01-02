"use client";
import { useImage } from "../lib/browser";
import { Swaying } from "./motion";
import { Icon } from "./studio/ui";

// A picture that stands behind the head of a panel and sinks into the page.
export function Backdrop({
  id,
  who,
  dim,
  className = "",
}: {
  id?: string | null;
  // Someone standing in front of it, on the right.
  who?: string | null;
  // Small words stand on it.
  dim?: boolean;
  className?: string;
}) {
  const url = useImage(id);
  const person = useImage(who);
  return (
    <div
      aria-hidden
      className={"backdrop pointer-events-none absolute inset-x-0 " + className}
    >
      {url && (
        <Swaying key={id} id={id!}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt=""
            draggable={false}
            className={
              "st-fade absolute inset-0 h-full w-full object-cover object-[50%_30%] " +
              (person ? "brightness-[.55]" : dim ? "brightness-[.72]" : "")
            }
          />
        </Swaying>
      )}
      {person && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={person}
          alt=""
          draggable={false}
          className="backdrop-who mood-drift absolute right-0 top-0 h-[150%] w-[64%] object-cover object-top"
        />
      )}
    </div>
  );
}
// A small round face. Those without a picture get a plain sign.
export function Face({
  id,
  size = 44,
  className = "",
}: {
  id?: string | null;
  size?: number;
  className?: string;
}) {
  const url = useImage(id);
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2A2029] text-white/60 shadow-[inset_0_0_0_1px_rgb(255_255_255/.2)] " +
        className
      }
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full origin-[50%_12%] scale-[1.9] object-cover object-top"
        />
      ) : (
        <Icon name="face" size={size * 0.5} />
      )}
    </span>
  );
}
