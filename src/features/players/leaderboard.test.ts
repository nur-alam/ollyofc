import { describe, expect, it } from "vitest";

import {
  buildLeaderboard,
  defaultLeaderboardYear,
  leaderboardDisplayPoints,
  leaderboardScopeParam,
  parseLeaderboardRankBy,
  parseLeaderboardScope,
  usersForLeaderboard,
} from "@/features/players/leaderboard";
import { EMPTY_STAT_TOTALS, type UserProfile } from "@/types/user";

function player(
  id: string,
  displayName: string,
  allTimePoints: number,
  yearPoints: number,
  extras: {
    goals?: number;
    assists?: number;
    defenderGoals?: number;
    defenderAssists?: number;
    yearGoals?: number;
    yearAssists?: number;
    yearDefenderGoals?: number;
    yearDefenderAssists?: number;
  } = {},
): UserProfile {
  return {
    id,
    email: `${id}@ollyo.test`,
    displayName,
    role: "user",
    isActive: true,
    position: "midfielder",
    stats: {
      ...EMPTY_STAT_TOTALS,
      games: 4,
      wins: 2,
      points: allTimePoints,
      goals: extras.goals ?? 0,
      assists: extras.assists ?? 0,
      defenderGoals: extras.defenderGoals ?? 0,
      defenderAssists: extras.defenderAssists ?? 0,
      awards: {},
    },
    statsByYear: {
      "2026": {
        ...EMPTY_STAT_TOTALS,
        games: yearPoints > 0 ? 1 : 0,
        wins: yearPoints > 0 ? 1 : 0,
        points: yearPoints,
        goals: extras.yearGoals ?? 0,
        assists: extras.yearAssists ?? 0,
        defenderGoals: extras.yearDefenderGoals ?? 0,
        defenderAssists: extras.yearDefenderAssists ?? 0,
        awards: {},
      },
    },
  };
}

describe("leaderboard scope", () => {
  it("defaults to the current year and accepts all-time", () => {
    expect(parseLeaderboardScope(null, 2026)).toEqual({ kind: "year", year: 2026 });
    expect(parseLeaderboardScope("all", 2026)).toEqual({ kind: "all" });
    expect(parseLeaderboardScope("2025", 2026)).toEqual({ kind: "year", year: 2025 });
  });

  it("uses the latest earlier year until the current year has a finished game", () => {
    const users = [player("a", "Rahim", 40, 3)];

    expect(defaultLeaderboardYear(users, 2026)).toBe(2026);
    expect(defaultLeaderboardYear(users, 2027)).toBe(2026);
    expect(defaultLeaderboardYear([], 2027)).toBe(2027);
    expect(leaderboardScopeParam({ kind: "year", year: 2026 }, 2026)).toBeNull();
    expect(leaderboardScopeParam({ kind: "year", year: 2027 }, 2026)).toBe("2027");
  });

  it("ranks a year from that year's totals, not all-time points", () => {
    const users = [
      player("a", "Rahim", 40, 3),
      player("b", "Karim", 10, 9),
    ];

    const yearly = buildLeaderboard(
      usersForLeaderboard(users, { kind: "year", year: 2026 }),
    );
    const allTime = buildLeaderboard(usersForLeaderboard(users, { kind: "all" }));

    expect(yearly.map((row) => row.player.displayName)).toEqual(["Karim", "Rahim"]);
    expect(allTime.map((row) => row.player.displayName)).toEqual(["Rahim", "Karim"]);
  });

  it("defaults ranking to all and accepts goals or assists", () => {
    expect(parseLeaderboardRankBy(null)).toBe("all");
    expect(parseLeaderboardRankBy("goals")).toBe("goals");
    expect(parseLeaderboardRankBy("assists")).toBe("assists");
    expect(parseLeaderboardRankBy("points")).toBe("all");
  });

  it("ranks a year by goals or assists when that ranking is selected", () => {
    const users = [
      player("a", "Rahim", 40, 3, { goals: 2, assists: 8, yearGoals: 1, yearAssists: 4 }),
      player("b", "Karim", 10, 9, { goals: 6, assists: 1, yearGoals: 3, yearAssists: 0 }),
      player("c", "Jamal", 20, 5, { goals: 6, assists: 2, yearGoals: 3, yearAssists: 1 }),
    ];
    const yearly = usersForLeaderboard(users, { kind: "year", year: 2026 });

    expect(buildLeaderboard(yearly, "goals").map((row) => row.player.displayName)).toEqual([
      "Jamal",
      "Karim",
      "Rahim",
    ]);
    expect(buildLeaderboard(yearly, "goals").map((row) => row.rank)).toEqual([1, 1, 3]);
    expect(buildLeaderboard(yearly, "assists").map((row) => row.player.displayName)).toEqual([
      "Rahim",
      "Jamal",
      "Karim",
    ]);
  });

  it("shows only goal or assist points for the selected year or all-time", () => {
    const rahim = player("a", "Rahim", 40, 9, {
      goals: 5,
      assists: 4,
      defenderGoals: 1,
      defenderAssists: 2,
      yearGoals: 2,
      yearAssists: 1,
      yearDefenderGoals: 1,
      yearDefenderAssists: 0,
    });
    const yearly = usersForLeaderboard([rahim], { kind: "year", year: 2026 })[0];
    const allTime = usersForLeaderboard([rahim], { kind: "all" })[0];

    expect(leaderboardDisplayPoints(yearly.stats, "goals")).toBe(7);
    expect(leaderboardDisplayPoints(yearly.stats, "assists")).toBe(1.7);
    expect(leaderboardDisplayPoints(allTime.stats, "goals")).toBe(16);
    expect(leaderboardDisplayPoints(allTime.stats, "assists")).toBe(7.4);
    expect(leaderboardDisplayPoints(yearly.stats, "all")).toBe(9);
  });
});
