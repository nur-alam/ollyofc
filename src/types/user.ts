import type { Timestamp } from "firebase/firestore";

import { getAwardTotal, type GameTeamId } from "@/types/game";
import type { PlayerPosition } from "@/types/player";

export type UserRole = "admin" | "moderator" | "user";

export type PlayerGameResult = "win" | "loss" | "draw";

export type PlayerAwardCounts = Record<string, number>;

/** One finished match's contribution to a player's career totals. */
export type PlayerGameStat = {
  teamId?: GameTeamId;
  result?: PlayerGameResult;
  goals: number;
  assists: number;
  /**
   * Goals and assists this player made as a defender in that match. Already
   * counted in `goals` and `assists`. Only set on games that use position scoring.
   */
  defenderGoals?: number;
  defenderAssists?: number;
  /**
   * 1 when this win earned the 0.5 bonus because the player had no goals,
   * assists, or awards. Left off when they did not earn it.
   */
  winBonus?: number;
  /**
   * 1 when this finished match earned 0.5 participation because the player
   * had no goals or assists. Left off when they did not earn it.
   */
  participation?: number;
  /**
   * 1 when this win earned the 1-point winner bonus because the player had
   * no goals or assists. Left off when they did not earn it.
   */
  winnerBonus?: number;
  /** 1 when this match was a clean sheet played as a goalkeeper. Worth 6. */
  goalkeeperCleanSheets?: number;
  /** 1 when this match was a clean sheet played as a defender. Worth 2. */
  defenderCleanSheets?: number;
  awards?: PlayerAwardCounts;
};

export type PlayerStatTotals = {
  games: number;
  goals: number;
  assists: number;
  /** Part of `goals` scored as a defender. Worth 4 points each, not 3. */
  defenderGoals: number;
  /** Part of `assists` made as a defender. Worth 2 points each, not 1.7. */
  defenderAssists: number;
  /** Wins where the player had no goals, assists, or awards. Worth 0.5 each. */
  winBonus: number;
  /** Finished matches with no goals or assists. Worth 0.5 each. */
  participation: number;
  /** Wins with no goals or assists on a version 4 match. Worth 1 each. */
  winnerBonus: number;
  /** Clean sheets played as a goalkeeper. Worth 6 each. */
  goalkeeperCleanSheets: number;
  /** Clean sheets played as a defender. Worth 2 each. */
  defenderCleanSheets: number;
  wins: number;
  losses: number;
  draws: number;
  awards: PlayerAwardCounts;
  /**
   * Career points: (goals × 3) + (assists × 1.7) + (award total × 2), plus 1
   * for each defender goal, 0.3 for each defender assist, 0.5 for each
   * winning bonus or participation, 1 for each winner bonus, 6 for each
   * goalkeeper clean sheet, and 2 for each defender clean sheet.
   */
  points: number;
};

export const EMPTY_STAT_TOTALS: PlayerStatTotals = {
  games: 0,
  goals: 0,
  assists: 0,
  defenderGoals: 0,
  defenderAssists: 0,
  winBonus: 0,
  participation: 0,
  winnerBonus: 0,
  goalkeeperCleanSheets: 0,
  defenderCleanSheets: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  awards: {},
  points: 0,
};

/**
 * Career points from goals, assists, and the award total (MVP included).
 * Counted in tenths so 1.7 stays exact. A defender goal is 4 and a defender
 * assist is 2, so each adds 10 and 3 tenths on top of the base 30 and 17.
 * A winning bonus and participation are 5 tenths. A winner bonus is 10.
 * A goalkeeper clean sheet is 60 and a defender clean sheet is 20:
 * (goals × 30 + assists × 17 + defenderGoals × 10 + defenderAssists × 3 + awards × 20 + winBonus × 5 + participation × 5 + winnerBonus × 10 + goalkeeperCleanSheets × 60 + defenderCleanSheets × 20) / 10.
 */
export function careerPoints(totals: {
  goals: number;
  assists: number;
  defenderGoals?: number;
  defenderAssists?: number;
  winBonus?: number;
  participation?: number;
  winnerBonus?: number;
  goalkeeperCleanSheets?: number;
  defenderCleanSheets?: number;
  awards?: PlayerAwardCounts;
}) {
  const tenths =
    totals.goals * 30 +
    totals.assists * 17 +
    (totals.defenderGoals ?? 0) * 10 +
    (totals.defenderAssists ?? 0) * 3 +
    getAwardTotal(totals.awards) * 20 +
    (totals.winBonus ?? 0) * 5 +
    (totals.participation ?? 0) * 5 +
    (totals.winnerBonus ?? 0) * 10 +
    (totals.goalkeeperCleanSheets ?? 0) * 60 +
    (totals.defenderCleanSheets ?? 0) * 20;

  return tenths / 10;
}

/** Points from goals only. A defender goal is 4. Awards, assists, and the win bonus are left out. */
export function goalPoints(totals: {
  goals: number;
  defenderGoals?: number;
}) {
  return (totals.goals * 30 + (totals.defenderGoals ?? 0) * 10) / 10;
}

/** Points from assists only. A defender assist is 2. Goals, awards, and the win bonus are left out. */
export function assistPoints(totals: {
  assists: number;
  defenderAssists?: number;
}) {
  return (totals.assists * 17 + (totals.defenderAssists ?? 0) * 3) / 10;
}

export function formatCareerPoints(points: number) {
  return (Number.isFinite(points) ? points : 0).toFixed(1);
}

function withCareerPoints(
  totals: Omit<PlayerStatTotals, "points">,
): PlayerStatTotals {
  return {
    ...totals,
    points: careerPoints(totals),
  };
}

function parseStoredPoints(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

export type UserProfile = {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  isActive: boolean;
  position: PlayerPosition | "";
  isSeed?: boolean;
  stats: PlayerStatTotals;
  /** Finished-game totals for one Bangladesh calendar year. Missing years are omitted. */
  statsByYear: Record<string, PlayerStatTotals>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

function parseCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
}

function parseAwardCounts(value: unknown): PlayerAwardCounts {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const counts: PlayerAwardCounts = {};

  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const count = parseCount(item);

    if (key && count > 0) {
      counts[key] = count;
    }
  }

  return counts;
}

export function addAwardCounts(
  left: PlayerAwardCounts | undefined,
  right: PlayerAwardCounts | undefined,
): PlayerAwardCounts {
  const counts: PlayerAwardCounts = {};
  const keys = new Set([
    ...Object.keys(left ?? {}),
    ...Object.keys(right ?? {}),
  ]);

  for (const key of keys) {
    const count = (left?.[key] ?? 0) + (right?.[key] ?? 0);

    if (count > 0) {
      counts[key] = count;
    }
  }

  return counts;
}

export function isSameAwardCounts(
  left: PlayerAwardCounts | undefined,
  right: PlayerAwardCounts | undefined,
) {
  const keys = new Set([
    ...Object.keys(left ?? {}),
    ...Object.keys(right ?? {}),
  ]);

  for (const key of keys) {
    if ((left?.[key] ?? 0) !== (right?.[key] ?? 0)) {
      return false;
    }
  }

  return true;
}

export function parsePlayerGameStat(value: unknown): PlayerGameStat | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as Record<string, unknown>;
  const awards = parseAwardCounts(data.awards);
  const stat: PlayerGameStat = {
    goals: parseCount(data.goals),
    assists: parseCount(data.assists),
  };

  if (data.teamId === "a" || data.teamId === "b") {
    stat.teamId = data.teamId;
  }

  if (data.result === "win" || data.result === "loss" || data.result === "draw") {
    stat.result = data.result;
  }

  const defenderGoals = parseCount(data.defenderGoals);
  const defenderAssists = parseCount(data.defenderAssists);

  if (defenderGoals > 0) {
    stat.defenderGoals = defenderGoals;
  }

  if (defenderAssists > 0) {
    stat.defenderAssists = defenderAssists;
  }

  const winBonus = parseCount(data.winBonus);

  if (winBonus > 0) {
    stat.winBonus = winBonus;
  }

  const participation = parseCount(data.participation);

  if (participation > 0) {
    stat.participation = participation;
  }

  const winnerBonus = parseCount(data.winnerBonus);

  if (winnerBonus > 0) {
    stat.winnerBonus = winnerBonus;
  }

  const goalkeeperCleanSheets = parseCount(data.goalkeeperCleanSheets);

  if (goalkeeperCleanSheets > 0) {
    stat.goalkeeperCleanSheets = goalkeeperCleanSheets;
  }

  const defenderCleanSheets = parseCount(data.defenderCleanSheets);

  if (defenderCleanSheets > 0) {
    stat.defenderCleanSheets = defenderCleanSheets;
  }

  if (Object.keys(awards).length) {
    stat.awards = awards;
  }

  return stat;
}

export function parseStatGames(value: unknown): Record<string, PlayerGameStat> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const entries = Object.entries(value as Record<string, unknown>).flatMap(
    ([gameId, item]) => {
      const stat = parsePlayerGameStat(item);
      return stat ? [[gameId, stat] as const] : [];
    },
  );

  return Object.fromEntries(entries);
}

export function parseStatsByYear(
  value: unknown,
): Record<string, PlayerStatTotals> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const years: Record<string, PlayerStatTotals> = {};

  for (const [year, item] of Object.entries(value as Record<string, unknown>)) {
    if (!/^\d{4}$/.test(year)) {
      continue;
    }

    const totals = parseStatTotals(item);

    if (totals.games > 0) {
      years[year] = totals;
    }
  }

  return years;
}

export function parseStatsAppliedYear(value: unknown) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1900 &&
    value <= 2100
    ? value
    : undefined;
}

export function emptyStatTotals(): PlayerStatTotals {
  return { ...EMPTY_STAT_TOTALS, awards: {} };
}

export function statsForYear(
  statsByYear: Record<string, PlayerStatTotals> | undefined,
  year: number,
): PlayerStatTotals {
  return statsByYear?.[String(year)] ?? emptyStatTotals();
}

function writeYearTotals(
  years: Record<string, PlayerStatTotals>,
  year: number,
  totals: PlayerStatTotals,
) {
  const key = String(year);

  if (totals.games > 0) {
    years[key] = totals;
    return;
  }

  delete years[key];
}

/**
 * Moves one game's contribution between yearly buckets. A missing previous
 * year is treated as the credit year, which is the usual case before a rebuild
 * stamps `statsApplied.year`.
 */
export function applyYearStatDelta(
  current: Record<string, PlayerStatTotals>,
  previousYear: number | undefined,
  nextYear: number | undefined,
  previous: PlayerGameStat | undefined,
  next: PlayerGameStat | undefined,
): Record<string, PlayerStatTotals> {
  const years = { ...current };
  const fromYear = previous ? (previousYear ?? nextYear) : undefined;
  const toYear = next ? nextYear : undefined;

  if (fromYear != null && previous) {
    writeYearTotals(
      years,
      fromYear,
      applyStatDelta(years[String(fromYear)] ?? emptyStatTotals(), previous, undefined),
    );
  }

  if (toYear != null && next) {
    writeYearTotals(
      years,
      toYear,
      applyStatDelta(years[String(toYear)] ?? emptyStatTotals(), undefined, next),
    );
  }

  return years;
}

export function addContributionToYear(
  current: Record<string, PlayerStatTotals>,
  year: number,
  stat: PlayerGameStat,
): Record<string, PlayerStatTotals> {
  const years = { ...current };
  writeYearTotals(
    years,
    year,
    addStatTotals(years[String(year)] ?? emptyStatTotals(), totalsFromContribution(stat)),
  );
  return years;
}

export function parseStatTotals(value: unknown): PlayerStatTotals {
  if (!value || typeof value !== "object") {
    return { ...EMPTY_STAT_TOTALS, awards: {} };
  }

  const data = value as Record<string, unknown>;

  const totals = {
    games: parseCount(data.games),
    goals: parseCount(data.goals),
    assists: parseCount(data.assists),
    defenderGoals: parseCount(data.defenderGoals),
    defenderAssists: parseCount(data.defenderAssists),
    winBonus: parseCount(data.winBonus),
    participation: parseCount(data.participation),
    winnerBonus: parseCount(data.winnerBonus),
    goalkeeperCleanSheets: parseCount(data.goalkeeperCleanSheets),
    defenderCleanSheets: parseCount(data.defenderCleanSheets),
    wins: parseCount(data.wins),
    losses: parseCount(data.losses),
    draws: parseCount(data.draws),
    awards: parseAwardCounts(data.awards),
  };

  return {
    ...totals,
    points: parseStoredPoints(data.points, careerPoints(totals)),
  };
}

export function totalsFromContribution(
  stat: PlayerGameStat | undefined,
): PlayerStatTotals {
  if (!stat) {
    return { ...EMPTY_STAT_TOTALS, awards: {} };
  }

  return withCareerPoints({
    games: 1,
    goals: stat.goals,
    assists: stat.assists,
    defenderGoals: stat.defenderGoals ?? 0,
    defenderAssists: stat.defenderAssists ?? 0,
    winBonus: stat.winBonus ?? 0,
    participation: stat.participation ?? 0,
    winnerBonus: stat.winnerBonus ?? 0,
    goalkeeperCleanSheets: stat.goalkeeperCleanSheets ?? 0,
    defenderCleanSheets: stat.defenderCleanSheets ?? 0,
    wins: stat.result === "win" ? 1 : 0,
    losses: stat.result === "loss" ? 1 : 0,
    draws: stat.result === "draw" ? 1 : 0,
    awards: addAwardCounts(undefined, stat.awards),
  });
}

export function addStatTotals(
  left: PlayerStatTotals,
  right: PlayerStatTotals,
): PlayerStatTotals {
  return withCareerPoints({
    games: Math.max(0, left.games + right.games),
    goals: Math.max(0, left.goals + right.goals),
    assists: Math.max(0, left.assists + right.assists),
    defenderGoals: Math.max(0, left.defenderGoals + right.defenderGoals),
    defenderAssists: Math.max(0, left.defenderAssists + right.defenderAssists),
    winBonus: Math.max(0, left.winBonus + right.winBonus),
    participation: Math.max(0, left.participation + right.participation),
    winnerBonus: Math.max(0, left.winnerBonus + right.winnerBonus),
    goalkeeperCleanSheets: Math.max(
      0,
      left.goalkeeperCleanSheets + right.goalkeeperCleanSheets,
    ),
    defenderCleanSheets: Math.max(
      0,
      left.defenderCleanSheets + right.defenderCleanSheets,
    ),
    wins: Math.max(0, left.wins + right.wins),
    losses: Math.max(0, left.losses + right.losses),
    draws: Math.max(0, left.draws + right.draws),
    awards: addAwardCounts(left.awards, right.awards),
  });
}

export function applyStatDelta(
  current: PlayerStatTotals,
  previous: PlayerGameStat | undefined,
  next: PlayerGameStat | undefined,
): PlayerStatTotals {
  const previousTotals = totalsFromContribution(previous);

  return addStatTotals(
    addStatTotals(current, {
      games: -previousTotals.games,
      goals: -previousTotals.goals,
      assists: -previousTotals.assists,
      defenderGoals: -previousTotals.defenderGoals,
      defenderAssists: -previousTotals.defenderAssists,
      winBonus: -previousTotals.winBonus,
      participation: -previousTotals.participation,
      winnerBonus: -previousTotals.winnerBonus,
      goalkeeperCleanSheets: -previousTotals.goalkeeperCleanSheets,
      defenderCleanSheets: -previousTotals.defenderCleanSheets,
      wins: -previousTotals.wins,
      losses: -previousTotals.losses,
      draws: -previousTotals.draws,
      awards: Object.fromEntries(
        Object.entries(previousTotals.awards).map(([key, count]) => [key, -count]),
      ),
      points: 0,
    }),
    totalsFromContribution(next),
  );
}

export const STAFF_ROLES: UserRole[] = ["admin", "moderator"];

export const USER_ROLES: UserRole[] = ["admin", "moderator", "user"];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  moderator: "Moderator",
  user: "User",
};

export function isStaffRole(role: UserRole) {
  return STAFF_ROLES.includes(role);
}
