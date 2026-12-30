import { describe, expect, it } from "vitest";

import {
  addContributionToYear,
  applyYearStatDelta,
  careerPoints,
  parseStatsByYear,
  totalsFromContribution,
  type PlayerGameStat,
} from "@/types/user";

const game2025: PlayerGameStat = {
  teamId: "a",
  result: "win",
  goals: 2,
  assists: 1,
};

const game2026: PlayerGameStat = {
  teamId: "b",
  result: "loss",
  goals: 1,
  assists: 0,
  awards: { mvp: 1 },
};

describe("statsByYear", () => {
  it("keeps each Bangladesh year independent and all-time as their sum", () => {
    let years = addContributionToYear({}, 2025, game2025);
    years = addContributionToYear(years, 2026, game2026);

    expect(years["2025"]?.games).toBe(1);
    expect(years["2025"]?.points).toBe(careerPoints(totalsFromContribution(game2025)));
    expect(years["2026"]?.games).toBe(1);
    expect(years["2026"]?.points).toBe(careerPoints(totalsFromContribution(game2026)));
    expect((years["2025"]?.games ?? 0) + (years["2026"]?.games ?? 0)).toBe(2);
  });

  it("moves a contribution when the game year changes", () => {
    const years = applyYearStatDelta(
      addContributionToYear({}, 2025, game2025),
      2025,
      2026,
      game2025,
      game2025,
    );

    expect(years["2025"]).toBeUndefined();
    expect(years["2026"]?.goals).toBe(2);
    expect(years["2026"]?.points).toBe(careerPoints(totalsFromContribution(game2025)));
  });

  it("drops a year after its last game is removed", () => {
    const years = applyYearStatDelta(
      addContributionToYear({}, 2026, game2026),
      2026,
      2026,
      game2026,
      undefined,
    );

    expect(years).toEqual({});
  });

  it("leaves a second identical apply unchanged", () => {
    const first = applyYearStatDelta({}, undefined, 2026, undefined, game2026);
    const second = applyYearStatDelta(first, 2026, 2026, game2026, game2026);

    expect(second).toEqual(first);
  });

  it("reads a missing map as no yearly games", () => {
    expect(parseStatsByYear(undefined)).toEqual({});
    expect(parseStatsByYear({ "2026": { games: 0, goals: 1 } })).toEqual({});
  });
});
