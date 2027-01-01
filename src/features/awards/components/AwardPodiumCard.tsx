import { useState } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { placeLabel } from "@/features/awards/yearlyAwards";
import type { YearlyAwardPlace } from "@/types/yearlyAward";

const placeStyles = [
  {
    ribbon:
      "bg-[linear-gradient(180deg,#fde68a_0%,#f59e0b_55%,#b45309_100%)] text-stone-950 shadow-[0_6px_16px_rgba(245,158,11,0.45)]",
    frame: "border-[#f5c451] shadow-[0_0_24px_rgba(245,158,11,0.28)]",
    name: "bg-[linear-gradient(180deg,#fde68a_0%,#f59e0b_100%)] text-stone-950",
  },
  {
    ribbon:
      "bg-[linear-gradient(180deg,#f8fafc_0%,#cbd5e1_55%,#64748b_100%)] text-stone-950 shadow-[0_6px_16px_rgba(148,163,184,0.4)]",
    frame: "border-[#d6dde6] shadow-[0_0_20px_rgba(226,232,240,0.22)]",
    name: "bg-[linear-gradient(180deg,#f8fafc_0%,#cbd5e1_100%)] text-stone-950",
  },
  {
    ribbon:
      "bg-[linear-gradient(180deg,#fdba74_0%,#ea580c_55%,#9a3412_100%)] text-stone-950 shadow-[0_6px_16px_rgba(234,88,12,0.38)]",
    frame: "border-[#e8a15a] shadow-[0_0_20px_rgba(234,88,12,0.24)]",
    name: "bg-[linear-gradient(180deg,#fdba74_0%,#ea580c_100%)] text-stone-950",
  },
] as const;

export function AwardPodiumCard({
  place,
  index,
  rankLabel,
}: {
  place: YearlyAwardPlace | undefined;
  index: number;
  rankLabel?: string | null;
}) {
  const style = placeStyles[Math.min(index, 2)] ?? placeStyles[2];
  const label = rankLabel === undefined ? placeLabel(index) : rankLabel;
  const [broken, setBroken] = useState(false);

  const ribbon = label ? (
    <span
      className={cn(
        "absolute top-0 left-1/2 z-10 flex h-8 min-w-[5.5rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1 px-4 text-[11px] font-black tracking-[0.14em] uppercase sm:h-9 sm:min-w-[6.5rem] sm:text-sm",
        style.ribbon,
      )}
      style={{
        clipPath: "polygon(8% 0, 92% 0, 100% 50%, 92% 100%, 8% 100%, 0 50%)",
      }}
    >
      <span aria-hidden="true">★</span>
      {label}
      <span aria-hidden="true">★</span>
    </span>
  ) : null;

  const body = (
    <>
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-t-[14px] bg-[#111827]">
        {place?.photoURL && !broken ? (
          <img
            src={place.photoURL}
            alt={place.playerName}
            className="size-full object-cover object-top"
            onError={() => setBroken(true)}
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-[radial-gradient(circle_at_top,#1f2937,#0b1220)] text-4xl font-semibold text-amber-100">
            {place ? place.playerName.charAt(0).toUpperCase() : "?"}
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/70 to-transparent" />
      </div>

      <p
        className={cn(
          "truncate rounded-b-[14px] px-2 py-2 text-center text-xs font-bold sm:text-sm",
          place ? style.name : "bg-white/10 text-amber-100/60",
        )}
      >
        {place ? place.playerName : "To be named"}
      </p>
    </>
  );

  const frameClassName = cn(
    "flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 bg-black/50",
    place ? style.frame : "border-white/15",
  );

  return (
    <div className="relative mt-4 min-w-0">
      {ribbon}
      {place ? (
        <Link
          to={`/player/${place.playerId}`}
          className={cn(
            frameClassName,
            "no-underline transition hover:-translate-y-0.5",
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={frameClassName}>{body}</div>
      )}
    </div>
  );
}
