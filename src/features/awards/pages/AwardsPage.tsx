import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/features/auth/auth.store";
import { AwardCategoryEditorDialog } from "@/features/awards/components/AwardCategoryEditorDialog";
import { YearlyAwardsActionsMenu } from "@/features/awards/components/YearlyAwardsActionsMenu";
import { YearlyAwardsBoard } from "@/features/awards/components/YearlyAwardsBoard";
import { useYearlyAwards } from "@/features/awards/awards.hooks";
import {
  countOfficialMatches,
  defaultAwardsYear,
  resetYearlyAwardCategory,
  suggestYearlyAwards,
} from "@/features/awards/yearlyAwards";
import { saveYearlyAwards } from "@/features/awards/yearlyAwards.service";
import { useGames } from "@/features/games/game.hooks";
import { useSquad } from "@/features/players/player.hooks";
import { bangladeshYear } from "@/lib/timezone";
import type {
  YearlyAwardCategory,
  YearlyAwardCategoryId,
} from "@/types/yearlyAward";

const allPlayers = {
  search: "",
  position: "all",
  status: "all",
} as const;

export function AwardsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const profile = useAuthStore((state) => state.profile);
  const isAdmin = profile?.role === "admin";
  const currentYear = bangladeshYear();
  const defaultYear = defaultAwardsYear(currentYear);
  const yearParam = searchParams.get("year");
  const parsedYear = Number(yearParam);
  const year =
    yearParam && Number.isInteger(parsedYear) ? parsedYear : defaultYear;
  const { allUsers, loading: usersLoading } = useSquad(allPlayers);
  const { games, loading: gamesLoading } = useGames();
  const { awards, loading: awardsLoading, errorMessage } = useYearlyAwards(year);
  const [draft, setDraft] = useState<YearlyAwardCategory[]>([]);
  const [hydratedYear, setHydratedYear] = useState<number | null>(null);
  const [editingCategoryId, setEditingCategoryId] =
    useState<YearlyAwardCategoryId | null>(null);
  const [saving, setSaving] = useState(false);

  const officialMatches = useMemo(
    () => countOfficialMatches(games, year, bangladeshYear),
    [games, year],
  );
  const suggested = useMemo(
    () => suggestYearlyAwards(allUsers, year, officialMatches),
    [allUsers, year, officialMatches],
  );

  useEffect(() => {
    setHydratedYear(null);
  }, [year]);

  useEffect(() => {
    if (usersLoading || gamesLoading || awardsLoading) {
      return;
    }

    if (hydratedYear === year) {
      return;
    }

    if (awards && awards.year !== year) {
      return;
    }

    if (!awards?.categories.length) {
      setDraft(suggested);
    } else {
      setDraft(
        suggested.map(
          (category) =>
            awards.categories.find((item) => item.id === category.id) ??
            category,
        ),
      );
    }

    setHydratedYear(year);
  }, [
    awards,
    awardsLoading,
    gamesLoading,
    hydratedYear,
    suggested,
    usersLoading,
    year,
  ]);

  const published = awards?.status === "published" ? awards : null;
  const loading = usersLoading || gamesLoading || awardsLoading;
  const boardCategories = isAdmin ? draft : (published?.categories ?? []);
  const editingCategory = draft.find(
    (category) => category.id === editingCategoryId,
  );
  const years = useMemo(() => {
    const listed = new Set<number>([defaultYear, currentYear, year]);

    for (const user of allUsers) {
      for (const key of Object.keys(user.statsByYear ?? {})) {
        const parsed = Number(key);
        if (Number.isInteger(parsed)) {
          listed.add(parsed);
        }
      }
    }

    return [...listed].sort((left, right) => right - left);
  }, [allUsers, currentYear, defaultYear, year]);

  async function persist(publish: boolean) {
    if (!profile) {
      return;
    }

    setSaving(true);

    try {
      await saveYearlyAwards({
        year,
        categories: draft,
        adminId: profile.id,
        publish,
      });
      toast.success(publish ? "Awards published." : "Draft saved.");
      if (publish) {
        setEditingCategoryId(null);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save awards.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Awards</h1>
          <p className="text-muted-foreground">
            Yearly OllyOFC awards, ranked 1st, 2nd, and 3rd.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={String(year)}
            onValueChange={(value) => {
              if (!value) {
                return;
              }

              const next = new URLSearchParams(searchParams);
              if (Number(value) === defaultYear) {
                next.delete("year");
              } else {
                next.set("year", value);
              }
              setSearchParams(next);
              setEditingCategoryId(null);
            }}
          >
            <SelectTrigger className="w-32" aria-label="Award year">
              <SelectValue>{year}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {years.map((item) => (
                <SelectItem key={item} value={String(item)}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isAdmin ? (
            <YearlyAwardsActionsMenu
              disabled={saving || loading}
              saving={saving}
              onSaveDraft={() => persist(false)}
              onPublish={() => persist(true)}
            />
          ) : null}
        </div>
      </div>

      {errorMessage ? <p className="error-text">{errorMessage}</p> : null}

      {loading ? (
        <div className="rounded-xl border bg-background p-8 text-center text-sm text-muted-foreground shadow-sm">
          Loading awards...
        </div>
      ) : boardCategories.length ? (
        <YearlyAwardsBoard
          year={year}
          categories={boardCategories}
          onEditCategory={isAdmin ? setEditingCategoryId : undefined}
          onResetCategory={
            isAdmin
              ? (categoryId) => {
                  setDraft((current) =>
                    resetYearlyAwardCategory(current, suggested, categoryId),
                  );
                  if (editingCategoryId === categoryId) {
                    setEditingCategoryId(null);
                  }
                  toast.success("Award reset to default.");
                }
              : undefined
          }
        />
      ) : (
        <div className="rounded-xl border bg-background p-8 text-center text-sm text-muted-foreground shadow-sm">
          {`No awards published for ${year} yet.`}
        </div>
      )}

      {isAdmin && editingCategory ? (
        <AwardCategoryEditorDialog
          category={editingCategory}
          users={allUsers}
          onChange={(next) => {
            setDraft((current) =>
              current.map((category) =>
                category.id === next.id ? next : category,
              ),
            );
          }}
          onClose={() => setEditingCategoryId(null)}
        />
      ) : null}
    </div>
  );
}
