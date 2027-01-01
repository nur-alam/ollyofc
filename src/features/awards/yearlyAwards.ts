import { getAwardTotal } from "@/types/game";
import type { PlayerPosition } from "@/types/player";
import {
  statsForYear,
  type PlayerStatTotals,
  type UserProfile,
} from "@/types/user";
import {
  PODIUM_CATEGORY_IDS,
  YEARLY_AWARD_TITLES,
  type YearlyAwardCategory,
  type YearlyAwardCategoryId,
  type YearlyAwardPlace,
  type YearlyAwardSlot,
  type YearlyAwardsStatus,
} from "@/types/yearlyAward";

export function officialMatchMinimum(officialMatches: number) {
  if (officialMatches <= 0) {
    return 0;
  }

  return Math.ceil(officialMatches * 0.5);
}

export function countOfficialMatches(
  games: Array<{ status: string; date: { toDate: () => Date } }>,
  year: number,
  yearOf: (date: Date) => number,
) {
  return games.filter(
    (game) => game.status === "completed" && yearOf(game.date.toDate()) === year,
  ).length;
}

function yearStats(user: UserProfile, year: number): PlayerStatTotals {
  return statsForYear(user.statsByYear, year);
}

function winRate(stats: PlayerStatTotals) {
  return stats.games > 0 ? stats.wins / stats.games : 0;
}

function pointsPerGame(stats: PlayerStatTotals) {
  return stats.games > 0 ? stats.points / stats.games : 0;
}

function goalsPerGame(stats: PlayerStatTotals) {
  return stats.games > 0 ? stats.goals / stats.games : 0;
}

function mvpCount(stats: PlayerStatTotals) {
  return stats.awards.mvp ?? 0;
}

function toPlace(user: UserProfile): YearlyAwardPlace {
  const place: YearlyAwardPlace = {
    playerId: user.id,
    playerName: user.displayName,
  };

  if (user.photoURL) {
    place.photoURL = user.photoURL;
  }

  return place;
}

function byName(left: UserProfile, right: UserProfile) {
  return left.displayName.localeCompare(right.displayName);
}

function comparePoints(left: PlayerStatTotals, right: PlayerStatTotals) {
  return (
    Math.round(right.points * 10) - Math.round(left.points * 10) ||
    getAwardTotal(right.awards) - getAwardTotal(left.awards) ||
    winRate(right) - winRate(left)
  );
}

function rankedPlayers(
  users: UserProfile[],
  year: number,
  minGames: number,
  compare: (left: UserProfile, right: UserProfile) => number,
  eligible: (user: UserProfile, stats: PlayerStatTotals) => boolean = () => true,
) {
  return users
    .filter((user) => {
      const stats = yearStats(user, year);
      return stats.games >= Math.max(1, minGames) && eligible(user, stats);
    })
    .sort((left, right) => compare(left, right) || byName(left, right));
}

function topPlaces(
  users: UserProfile[],
  year: number,
  minGames: number,
  compare: (left: UserProfile, right: UserProfile) => number,
  eligible?: (user: UserProfile, stats: PlayerStatTotals) => boolean,
  count = 3,
) {
  return rankedPlayers(users, year, minGames, compare, eligible)
    .slice(0, count)
    .map(toPlace);
}

function positionEligible(position: PlayerPosition) {
  return (user: UserProfile) => user.position === position;
}

function podiumFor(
  id: Exclude<YearlyAwardCategoryId, "bestVii">,
  users: UserProfile[],
  year: number,
  minGames: number,
): YearlyAwardCategory {
  const title = YEARLY_AWARD_TITLES[id];

  if (id === "goldenBoot") {
    return {
      id,
      title,
      places: topPlaces(users, year, 1, (left, right) => {
        const leftStats = yearStats(left, year);
        const rightStats = yearStats(right, year);
        return (
          rightStats.goals - leftStats.goals ||
          comparePoints(leftStats, rightStats)
        );
      }),
    };
  }

  if (id === "goldenBall") {
    return {
      id,
      title,
      places: topPlaces(users, year, minGames, (left, right) => {
        const leftStats = yearStats(left, year);
        const rightStats = yearStats(right, year);
        return (
          pointsPerGame(rightStats) - pointsPerGame(leftStats) ||
          comparePoints(leftStats, rightStats)
        );
      }),
    };
  }

  if (id === "mostMvp") {
    return {
      id,
      title,
      places: topPlaces(
        users,
        year,
        1,
        (left, right) => {
          const leftStats = yearStats(left, year);
          const rightStats = yearStats(right, year);
          return (
            mvpCount(rightStats) - mvpCount(leftStats) ||
            comparePoints(leftStats, rightStats)
          );
        },
        (_user, stats) => mvpCount(stats) > 0,
      ),
    };
  }

  if (id === "winningMachine") {
    return {
      id,
      title,
      places: topPlaces(users, year, minGames, (left, right) => {
        const leftStats = yearStats(left, year);
        const rightStats = yearStats(right, year);
        return (
          winRate(rightStats) - winRate(leftStats) ||
          rightStats.wins - leftStats.wins ||
          comparePoints(leftStats, rightStats)
        );
      }),
    };
  }

  if (id === "clinicalFinisher") {
    return {
      id,
      title,
      places: topPlaces(users, year, minGames, (left, right) => {
        const leftStats = yearStats(left, year);
        const rightStats = yearStats(right, year);
        return (
          goalsPerGame(rightStats) - goalsPerGame(leftStats) ||
          rightStats.goals - leftStats.goals ||
          comparePoints(leftStats, rightStats)
        );
      }),
    };
  }

  if (id === "goalkeeperOfTheYear") {
    return {
      id,
      title,
      places: topPlaces(
        users,
        year,
        minGames,
        (left, right) =>
          comparePoints(yearStats(left, year), yearStats(right, year)),
        positionEligible("goalkeeper"),
      ),
    };
  }

  if (id === "defenderOfTheYear") {
    return {
      id,
      title,
      places: topPlaces(
        users,
        year,
        minGames,
        (left, right) =>
          comparePoints(yearStats(left, year), yearStats(right, year)),
        positionEligible("defender"),
      ),
    };
  }

  if (id === "midfielderOfTheYear") {
    return {
      id,
      title,
      places: topPlaces(
        users,
        year,
        minGames,
        (left, right) =>
          comparePoints(yearStats(left, year), yearStats(right, year)),
        positionEligible("midfielder"),
      ),
    };
  }

  if (id === "forwardOfTheYear") {
    return {
      id,
      title,
      places: topPlaces(
        users,
        year,
        minGames,
        (left, right) =>
          comparePoints(yearStats(left, year), yearStats(right, year)),
        positionEligible("forward"),
      ),
    };
  }

  return {
    id,
    title,
    places: topPlaces(users, year, minGames, (left, right) =>
      comparePoints(yearStats(left, year), yearStats(right, year)),
    ),
  };
}

function bestViiPlaces(
  users: UserProfile[],
  year: number,
  minGames: number,
): YearlyAwardPlace[] {
  const pick = (position: PlayerPosition, count: number) =>
    topPlaces(
      users,
      year,
      minGames,
      (left, right) =>
        comparePoints(yearStats(left, year), yearStats(right, year)),
      positionEligible(position),
      count,
    );

  return [
    ...pick("goalkeeper", 1),
    ...pick("defender", 2),
    ...pick("midfielder", 2),
    ...pick("forward", 2),
  ];
}

export function suggestYearlyAwards(
  users: UserProfile[],
  year: number,
  officialMatches: number,
): YearlyAwardCategory[] {
  const minGames = officialMatchMinimum(officialMatches);

  return [
    ...PODIUM_CATEGORY_IDS.map((id) => podiumFor(id, users, year, minGames)),
    {
      id: "bestVii",
      title: YEARLY_AWARD_TITLES.bestVii,
      places: bestViiPlaces(users, year, minGames),
    },
  ];
}

export function defaultAwardsYear(currentYear: number) {
  return currentYear - 1;
}

export function resetYearlyAwardCategory(
  categories: YearlyAwardCategory[],
  suggested: YearlyAwardCategory[],
  categoryId: YearlyAwardCategoryId,
): YearlyAwardCategory[] {
  const fallback = suggested.find((item) => item.id === categoryId);

  if (!fallback) {
    return categories;
  }

  return categories.map((category) =>
    category.id === categoryId ? fallback : category,
  );
}

export function awardSlots(
  places: YearlyAwardSlot[],
  count: number,
): YearlyAwardSlot[] {
  return Array.from({ length: count }, (_, index) => places[index] ?? null);
}

export function placeLabel(index: number) {
  if (index === 0) {
    return "1st";
  }

  if (index === 1) {
    return "2nd";
  }

  if (index === 2) {
    return "3rd";
  }

  return String(index + 1);
}

export function yearlyAwardsStatusForSave(
  publish: boolean,
): YearlyAwardsStatus {
  return publish ? "published" : "draft";
}

export function isHomeAwardsWindow(
  publishedAt: Date | undefined,
  now: Date,
  daysBetween: (from: Date, to: Date) => number,
) {
  if (!publishedAt) {
    return false;
  }

  return daysBetween(publishedAt, now) < 10;
}

export function bangladeshDaysBetween(from: Date, to: Date, ymdOf: (date: Date) => string) {
  const start = ymdOf(from);
  const end = ymdOf(to);
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000);
}
