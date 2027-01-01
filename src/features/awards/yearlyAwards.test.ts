import { describe, expect, it } from "vitest";

import {
  awardSlots,
  bangladeshDaysBetween,
  defaultAwardsYear,
  isHomeAwardsWindow,
  yearlyAwardsStatusForSave,
  officialMatchMinimum,
  resetYearlyAwardCategory,
  suggestYearlyAwards,
} from "@/features/awards/yearlyAwards";
import { bangladeshTodayYmd } from "@/lib/timezone";
import { EMPTY_STAT_TOTALS, type UserProfile } from "@/types/user";

function player(
  id: string,
  displayName: string,
  position: UserProfile["position"],
  year: {
    games: number;
    goals?: number;
    assists?: number;
    wins?: number;
    points?: number;
    mvp?: number;
  },
): UserProfile {
  return {
    id,
    email: `${id}@ollyo.test`,
    displayName,
    role: "user",
    isActive: true,
    position,
    stats: { ...EMPTY_STAT_TOTALS, awards: {} },
    statsByYear: {
      "2026": {
        ...EMPTY_STAT_TOTALS,
        games: year.games,
        goals: year.goals ?? 0,
        assists: year.assists ?? 0,
        wins: year.wins ?? 0,
        points: year.points ?? 0,
        awards: year.mvp ? { mvp: year.mvp } : {},
      },
    },
  };
}

describe("yearly awards", () => {
  it("needs 10 games when the year has 19 official matches", () => {
    expect(officialMatchMinimum(19)).toBe(10);
  });

  it("defaults the awards page to last year", () => {
    expect(defaultAwardsYear(2027)).toBe(2026);
  });

  it("keeps an empty 2nd place when 1st and 3rd are named", () => {
    expect(
      awardSlots(
        [
          { playerId: "a", playerName: "A" },
          null,
          { playerId: "c", playerName: "C" },
        ],
        3,
      ),
    ).toEqual([
      { playerId: "a", playerName: "A" },
      null,
      { playerId: "c", playerName: "C" },
    ]);
  });

  it("ranks Player of the Year by points and keeps a midfielder off Forward of the Year", () => {
    const users = [
      player("pranto", "Pranto", "midfielder", {
        games: 16,
        goals: 32,
        points: 153.6,
        mvp: 5,
      }),
      player("nur", "Nur", "forward", { games: 14, goals: 26, points: 95.9 }),
      player("kawshar", "Kawshar Ahmed", "forward", {
        games: 13,
        goals: 21,
        points: 91.7,
        mvp: 5,
      }),
      player("tuhin", "Tuhin", "midfielder", {
        games: 10,
        goals: 20,
        points: 91.2,
      }),
    ];

    const awards = suggestYearlyAwards(users, 2026, 19);
    const playerOfTheYear = awards.find((item) => item.id === "playerOfTheYear");
    const forward = awards.find((item) => item.id === "forwardOfTheYear");
    const midfielder = awards.find((item) => item.id === "midfielderOfTheYear");
    const boot = awards.find((item) => item.id === "goldenBoot");
    const mvp = awards.find((item) => item.id === "mostMvp");
    const clinical = awards.find((item) => item.id === "clinicalFinisher");

    expect(playerOfTheYear?.places.map((place) => place?.playerName)).toEqual([
      "Pranto",
      "Nur",
      "Kawshar Ahmed",
    ]);
    expect(forward?.places.map((place) => place?.playerName)).toEqual([
      "Nur",
      "Kawshar Ahmed",
    ]);
    expect(midfielder?.places[0]?.playerName).toBe("Pranto");
    expect(boot?.places[0]?.playerName).toBe("Pranto");
    expect(mvp?.places.map((place) => place?.playerName)).toEqual([
      "Pranto",
      "Kawshar Ahmed",
    ]);
    expect(clinical?.places[0]?.playerName).toBe("Pranto");
  });

  it("keeps a 9-game defender off Defender of the Year", () => {
    const users = [
      player("jakir", "Jakir", "defender", {
        games: 13,
        wins: 9,
        points: 25.2,
      }),
      player("toufiq", "Toufiq", "defender", {
        games: 9,
        wins: 5,
        points: 34.5,
      }),
      player("dip", "Dip", "defender", { games: 16, wins: 7, points: 15.4 }),
    ];

    const awards = suggestYearlyAwards(users, 2026, 19);
    const defender = awards.find((item) => item.id === "defenderOfTheYear");
    const winning = awards.find((item) => item.id === "winningMachine");

    expect(defender?.places.map((place) => place?.playerName)).toEqual([
      "Jakir",
      "Dip",
    ]);
    expect(winning?.places[0]?.playerName).toBe("Jakir");
  });

  it("resets one award to the suggested places and leaves the others", () => {
    const suggested = suggestYearlyAwards(
      [
        player("pranto", "Pranto", "midfielder", {
          games: 16,
          goals: 32,
          points: 153.6,
        }),
        player("nur", "Nur", "forward", { games: 14, goals: 26, points: 95.9 }),
      ],
      2026,
      19,
    );
    const edited = suggested.map((category) =>
      category.id === "playerOfTheYear"
        ? {
            ...category,
            places: [{ playerId: "nur", playerName: "Nur" }],
          }
        : category,
    );

    const reset = resetYearlyAwardCategory(
      edited,
      suggested,
      "playerOfTheYear",
    );

    expect(
      reset.find((item) => item.id === "playerOfTheYear")?.places.map(
        (place) => place?.playerName,
      ),
    ).toEqual(
      suggested
        .find((item) => item.id === "playerOfTheYear")
        ?.places.map((place) => place?.playerName),
    );
    expect(reset.find((item) => item.id === "goldenBoot")).toEqual(
      edited.find((item) => item.id === "goldenBoot"),
    );
  });

  it("saves a draft even after the year was published", () => {
    expect(yearlyAwardsStatusForSave(false)).toBe("draft");
    expect(yearlyAwardsStatusForSave(true)).toBe("published");
  });

  it("keeps the home awards modal for 10 Bangladesh calendar days", () => {
    const publishedAt = new Date("2026-12-24T18:00:00+06:00");

    expect(
      isHomeAwardsWindow(
        publishedAt,
        new Date("2027-01-02T12:00:00+06:00"),
        (from, to) => bangladeshDaysBetween(from, to, bangladeshTodayYmd),
      ),
    ).toBe(true);
    expect(
      isHomeAwardsWindow(
        publishedAt,
        new Date("2027-01-03T12:00:00+06:00"),
        (from, to) => bangladeshDaysBetween(from, to, bangladeshTodayYmd),
      ),
    ).toBe(false);
  });
});
