import { PencilIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  AwardFootball,
  AwardLaurel,
  AwardTrophy,
} from "@/features/awards/components/AwardGraphics";
import { AwardPodiumCard } from "@/features/awards/components/AwardPodiumCard";
import { cn } from "@/lib/utils";
import type {
  YearlyAwardCategory,
  YearlyAwardCategoryId,
  YearlyAwardPlace,
  YearlyAwardSlot,
} from "@/types/yearlyAward";

function podiumSlots(places: YearlyAwardSlot[]) {
  return [places[0] ?? null, places[1] ?? null, places[2] ?? null];
}

function namedPlaces(places: YearlyAwardSlot[]): YearlyAwardPlace[] {
  return places.filter((place): place is YearlyAwardPlace => place !== null);
}

function CategoryBanner({
  title,
  withEdit = false,
}: {
  title: string;
  withEdit?: boolean;
}) {
  return (
    <div
      className={cn(
        "mb-6 flex items-center justify-center gap-2 sm:gap-3",
        withEdit && "px-16 sm:px-24",
      )}
    >
      <AwardLaurel className="hidden h-10 w-7 text-amber-300 sm:block" />
      <div className="rounded-full border border-amber-300/80 bg-black/70 px-4 py-2 shadow-[0_0_18px_rgba(251,191,36,0.18)] sm:px-6">
        <h2 className="text-center text-xs font-black tracking-[0.18em] text-amber-200 uppercase sm:text-base sm:tracking-[0.22em]">
          {title}
        </h2>
      </div>
      <AwardLaurel className="hidden h-10 w-7 text-amber-300 sm:block" flip />
    </div>
  );
}

function CategoryAdminActions({
  title,
  onEdit,
  onReset,
}: {
  title: string;
  onEdit: () => void;
  onReset?: () => void;
}) {
  const actionClass =
    "border-amber-300/70 bg-black/70 text-amber-100 hover:bg-black hover:text-amber-50";

  return (
    <div className="absolute top-3 right-3 z-10 flex items-center gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={actionClass}
        onClick={onEdit}
      >
        <PencilIcon />
        <span className="hidden sm:inline">Edit</span>
        <span className="sr-only">Edit {title}</span>
      </Button>
      {onReset ? (
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          className={actionClass}
          onClick={onReset}
        >
          <RotateCcwIcon />
          <span className="sr-only">Reset {title} to default</span>
        </Button>
      ) : null}
    </div>
  );
}

export function YearlyAwardsBoard({
  year,
  categories,
  className,
  onEditCategory,
  onResetCategory,
}: {
  year: number;
  categories: YearlyAwardCategory[];
  className?: string;
  onEditCategory?: (categoryId: YearlyAwardCategoryId) => void;
  onResetCategory?: (categoryId: YearlyAwardCategoryId) => void;
}) {
  const podium = categories.filter((category) => category.id !== "bestVii");
  const bestVii = categories.find((category) => category.id === "bestVii");

  return (
    <section
      className={cn(
        "flex items-center justify-center relative overflow-hidden rounded-[28px] border border-amber-300/45 text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.5)]",
        className,
      )}
    >
      <div className="absolute inset-0 bg-[#05080f]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(15,35,68,0.7),transparent_52%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_0%,rgba(255,255,255,0.2),transparent_18%),radial-gradient(ellipse_at_100%_0%,rgba(255,255,255,0.2),transparent_18%),radial-gradient(ellipse_at_50%_6%,rgba(251,191,36,0.16),transparent_34%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-[linear-gradient(180deg,transparent,rgba(8,48,22,0.92))]" />
      <div className="pointer-events-none absolute inset-x-10 top-28 h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
      <div className="pointer-events-none absolute bottom-16 left-1/2 size-40 -translate-x-1/2 rounded-full border border-white/10 opacity-30" />

      <div className="relative px-3 py-8 sm:px-8 sm:py-10 max-w-[700px]">
        <header className="flex flex-col items-center text-center">
          <div className="flex items-end justify-center gap-2 text-amber-300 sm:gap-4">
            <AwardLaurel className="h-16 w-10 sm:h-20 sm:w-12" />
            <AwardTrophy className="h-20 w-16 sm:h-24 sm:w-20" />
            <AwardLaurel className="h-16 w-10 sm:h-20 sm:w-12" flip />
          </div>
          <p className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
            OllyOFC
          </p>
          <h1 className="mt-1 text-lg font-black tracking-[0.18em] text-amber-300 uppercase sm:text-2xl">
            Annual Awards
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <span className="h-px w-10 bg-amber-300/80 sm:w-16" />
            <p className="text-lg font-semibold tracking-[0.34em] text-amber-100">
              {year}
            </p>
            <span className="h-px w-10 bg-amber-300/80 sm:w-16" />
          </div>
        </header>

        <div className="mt-8 flex flex-col gap-6">
          {podium.map((category) => (
            <article
              key={category.id}
              className="relative rounded-[28px] border-2 border-amber-300/70 bg-black/45 px-3 pt-5 pb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:px-5 sm:pt-6 sm:pb-5"
            >
              {onEditCategory ? (
                <CategoryAdminActions
                  title={category.title}
                  onEdit={() => onEditCategory(category.id)}
                  onReset={
                    onResetCategory
                      ? () => onResetCategory(category.id)
                      : undefined
                  }
                />
              ) : null}
              <CategoryBanner
                title={category.title}
                withEdit={Boolean(onEditCategory)}
              />
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {podiumSlots(category.places).map((place, index) =>
                  place ? (
                    <AwardPodiumCard
                      key={`${category.id}-${index}`}
                      place={place}
                      index={index}
                    />
                  ) : (
                    <div key={`${category.id}-${index}`} aria-hidden="true" />
                  ),
                )}
              </div>
            </article>
          ))}

          {bestVii ? (
            <article className="relative rounded-[28px] border-2 border-amber-300/70 bg-black/45 px-3 pt-5 pb-4 sm:px-5 sm:pt-6 sm:pb-5">
              {onEditCategory ? (
                <CategoryAdminActions
                  title={`${bestVii.title} · Best VII`}
                  onEdit={() => onEditCategory(bestVii.id)}
                  onReset={
                    onResetCategory
                      ? () => onResetCategory(bestVii.id)
                      : undefined
                  }
                />
              ) : null}
              <CategoryBanner
                title={`${bestVii.title} · Best VII`}
                withEdit={Boolean(onEditCategory)}
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-7">
                {namedPlaces(bestVii.places).map((place) => (
                  <AwardPodiumCard
                    key={place.playerId}
                    place={place}
                    index={0}
                    rankLabel={null}
                  />
                ))}
              </div>
            </article>
          ) : null}
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          <div className="flex items-center gap-3">
            <span className="h-px w-12 bg-amber-300/70 sm:w-20" />
            <p className="text-[11px] font-semibold tracking-[0.34em] text-amber-100 uppercase sm:text-xs">
              Play · Compete · Inspire
            </p>
            <span className="h-px w-12 bg-amber-300/70 sm:w-20" />
          </div>
          <AwardFootball className="size-7" />
        </div>
      </div>
    </section>
  );
}
