import { getAwardTotal } from "@/types/game";
import { bangladeshYear } from "@/lib/timezone";
import {
  assistPoints,
  goalPoints,
  statsForYear,
  type PlayerStatTotals,
  type UserProfile,
} from "@/types/user";

export type LeaderboardScope =
  | { kind: "year"; year: number }
  | { kind: "all" };

export type LeaderboardRankBy = "all" | "goals" | "assists";

export const LEADERBOARD_RANK_OPTIONS: Array<{
  value: LeaderboardRankBy;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "goals", label: "Goals" },
  { value: "assists", label: "Assists" },
];

export type LeaderboardRow = {
  /** Shared by players level on every ranked stat, so ties read 1, 2, 2, 4. */
  rank: number;
  player: UserProfile;
};

function pointsTenths(points: number) {
  return Math.round(points * 10);
}

/** Higher win rate first. Zero games counts as a 0 rate. Exact wins/games, not the rounded percent. */
function compareWinRate(left: PlayerStatTotals, right: PlayerStatTotals) {
  const leftGames = left.games > 0 ? left.games : 0;
  const rightGames = right.games > 0 ? right.games : 0;
  const leftWins = leftGames > 0 ? left.wins : 0;
  const rightWins = rightGames > 0 ? right.wins : 0;

  if (leftGames === 0 && rightGames === 0) {
    return 0;
  }

  if (leftGames === 0) {
    return rightWins > 0 ? 1 : 0;
  }

  if (rightGames === 0) {
    return leftWins > 0 ? -1 : 0;
  }

  return rightWins * leftGames - leftWins * rightGames;
}

/**
 * Default: most points first, then most awards, then highest win rate.
 * Goals or assists: that count first. Players still level are listed alphabetically.
 */
export function compareLeaderboard(
  left: UserProfile,
  right: UserProfile,
  rankBy: LeaderboardRankBy = "all",
) {
  if (rankBy === "goals") {
    return (
      right.stats.goals - left.stats.goals ||
      left.displayName.localeCompare(right.displayName)
    );
  }

  if (rankBy === "assists") {
    return (
      right.stats.assists - left.stats.assists ||
      left.displayName.localeCompare(right.displayName)
    );
  }

  return (
    pointsTenths(right.stats.points) - pointsTenths(left.stats.points) ||
    getAwardTotal(right.stats.awards) - getAwardTotal(left.stats.awards) ||
    compareWinRate(left.stats, right.stats) ||
    left.displayName.localeCompare(right.displayName)
  );
}

function isLevelOnRankedStats(
  left: UserProfile,
  right: UserProfile,
  rankBy: LeaderboardRankBy,
) {
  if (rankBy === "goals") {
    return left.stats.goals === right.stats.goals;
  }

  if (rankBy === "assists") {
    return left.stats.assists === right.stats.assists;
  }

  return (
    pointsTenths(left.stats.points) === pointsTenths(right.stats.points) &&
    getAwardTotal(left.stats.awards) === getAwardTotal(right.stats.awards) &&
    compareWinRate(left.stats, right.stats) === 0
  );
}

export function currentLeaderboardYear(now = new Date()) {
  return bangladeshYear(now);
}

function yearHasFinishedGame(
  users: Array<{ statsByYear?: Record<string, PlayerStatTotals> }>,
  year: number,
) {
  return users.some((user) => (user.statsByYear?.[String(year)]?.games ?? 0) > 0);
}

/**
 * Current Bangladesh year when that year already has a finished game.
 * Otherwise the latest earlier year that does, so the default board is not empty
 * at the start of a new year. Stays on the current year when no year has a game.
 */
export function defaultLeaderboardYear(
  users: Array<{ statsByYear?: Record<string, PlayerStatTotals> }>,
  currentYear: number,
) {
  if (yearHasFinishedGame(users, currentYear)) {
    return currentYear;
  }

  let latestEarlier = 0;

  for (const user of users) {
    for (const [key, totals] of Object.entries(user.statsByYear ?? {})) {
      const year = Number(key);

      if (
        Number.isInteger(year) &&
        year < currentYear &&
        (totals?.games ?? 0) > 0 &&
        year > latestEarlier
      ) {
        latestEarlier = year;
      }
    }
  }

  return latestEarlier || currentYear;
}

export function parseLeaderboardRankBy(value: string | null): LeaderboardRankBy {
  if (value === "goals" || value === "assists") {
    return value;
  }

  return "all";
}

export function leaderboardRankParam(rankBy: LeaderboardRankBy) {
  return rankBy === "all" ? null : rankBy;
}

export function leaderboardRankLabel(rankBy: LeaderboardRankBy) {
  return (
    LEADERBOARD_RANK_OPTIONS.find((option) => option.value === rankBy)?.label ??
    "All"
  );
}

export function leaderboardColumnCount(rankBy: LeaderboardRankBy) {
  return rankBy === "all" ? 8 : 5;
}

/** Points shown for the selected ranking. Goals and Assists count only that category. */
export function leaderboardDisplayPoints(
  stats: PlayerStatTotals,
  rankBy: LeaderboardRankBy,
) {
  if (rankBy === "goals") {
    return goalPoints(stats);
  }

  if (rankBy === "assists") {
    return assistPoints(stats);
  }

  return stats.points;
}

export function leaderboardSortCopy(rankBy: LeaderboardRankBy) {
  if (rankBy === "goals") {
    return "ranked by goals";
  }

  if (rankBy === "assists") {
    return "ranked by assists";
  }

  return "ranked by points, then awards, then win rate";
}

export function parseLeaderboardScope(
  value: string | null,
  currentYear: number,
): LeaderboardScope {
  if (value === "all") {
    return { kind: "all" };
  }

  if (value && /^\d{4}$/.test(value)) {
    return { kind: "year", year: Number(value) };
  }

  return { kind: "year", year: currentYear };
}

export function leaderboardScopeParam(scope: LeaderboardScope, currentYear: number) {
  if (scope.kind === "all") {
    return "all";
  }

  return scope.year === currentYear ? null : String(scope.year);
}

export function leaderboardYears(users: UserProfile[], currentYear: number) {
  const years = new Set<number>([currentYear]);

  for (const user of users) {
    for (const year of Object.keys(user.statsByYear ?? {})) {
      const parsed = Number(year);

      if (Number.isInteger(parsed)) {
        years.add(parsed);
      }
    }
  }

  return [...years].sort((left, right) => right - left);
}

export function usersForLeaderboard(
  users: UserProfile[],
  scope: LeaderboardScope,
): UserProfile[] {
  if (scope.kind === "all") {
    return users;
  }

  return users.map((user) => ({
    ...user,
    stats: statsForYear(user.statsByYear, scope.year),
  }));
}

export function leaderboardEmptyCopy(scope: LeaderboardScope) {
  if (scope.kind === "all") {
    return "Nobody has played a finished game yet.";
  }

  return `Nobody played a finished game in ${scope.year}.`;
}

/** Only players with a finished game behind them make the board. */
export function buildLeaderboard(
  users: UserProfile[],
  rankBy: LeaderboardRankBy = "all",
): LeaderboardRow[] {
  const ranked = users
    .filter((user) => user.stats.games > 0)
    .sort((left, right) => compareLeaderboard(left, right, rankBy));
  let lastRank = 0;

  return ranked.map((player, index) => {
    const previous = ranked[index - 1];
    const rank =
      previous && isLevelOnRankedStats(previous, player, rankBy)
        ? lastRank
        : index + 1;

    lastRank = rank;

    return { rank, player };
  });
}
