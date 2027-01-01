import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";

import {
  buildGameStatContributions,
  isSamePlayerGameStat,
} from "@/features/games/playerStats";
import type { Game, GameGoal, GameParticipant } from "@/types/game";
import {
  addStatTotals,
  applyStatDelta,
  careerPoints,
  EMPTY_STAT_TOTALS,
  parseStatGames,
  parseStatTotals,
  totalsFromContribution,
  type PlayerGameStat,
  type PlayerStatTotals,
} from "@/types/user";

function playerGoal(id: string, scorerId: string, assistId?: string): GameGoal {
  return {
    id,
    teamId: "a",
    kind: "player",
    scorerId,
    scorerName: scorerId,
    ...(assistId ? { assistId, assistName: assistId } : {}),
    createdBy: "staff",
    createdAtMs: 1,
  };
}

function ownGoal(id: string, ownGoalById: string): GameGoal {
  return {
    id,
    teamId: "b",
    kind: "own",
    ownGoalById,
    ownGoalByName: ownGoalById,
    createdBy: "staff",
    createdAtMs: 1,
  };
}

function participant(userId: string, position: string): GameParticipant {
  return {
    userId,
    kind: userId.startsWith("guest_") ? "guest" : "user",
    displayName: userId,
    position,
    teamId: "a",
    joinedBy: "staff",
  };
}

function finishedGame(goals: GameGoal[], scoringVersion?: number): Game {
  return {
    id: "game",
    date: Timestamp.fromMillis(0),
    startTime: "18:00",
    location: "POHS Sportsplex",
    status: "completed",
    matchDurationMinutes: 60,
    teamCount: 2,
    result: {
      a: goals.filter((goal) => goal.teamId === "a").length,
      b: goals.filter((goal) => goal.teamId === "b").length,
      winner: "a",
      goals,
      updatedAtMs: 1,
      updatedBy: "staff",
    },
    scoringVersion,
    createdBy: "staff",
  };
}

/** Goal and assist points only. The auto MVP adds 2 under either rule. */
function goalPoints(stat: PlayerGameStat) {
  return totalsFromContribution({ ...stat, awards: undefined }).points;
}

const roster = [
  participant("defender1", "defender"),
  participant("defender2", "defender"),
  participant("midfielder1", "midfielder"),
  participant("keeper1", "goalkeeper"),
  participant("guest_1", "defender"),
];

// defender1: 2 goals and 1 assist. defender2: 1 assist and 1 own goal.
// midfielder1: 1 goal and 1 assist. keeper1: 1 assist.
const goals = [
  playerGoal("1", "defender1", "defender2"),
  playerGoal("2", "defender1", "midfielder1"),
  playerGoal("3", "midfielder1", "defender1"),
  playerGoal("4", "guest_1", "keeper1"),
  ownGoal("5", "defender2"),
];

const oldGame = buildGameStatContributions(finishedGame(goals), roster);
const newGame = buildGameStatContributions(finishedGame(goals, 2), roster);

describe("a game with no scoringVersion", () => {
  it("scores a defender's goal at 3 and assist at 1.7", () => {
    expect(oldGame.defender1.goals).toBe(2);
    expect(oldGame.defender1.assists).toBe(1);
    expect(goalPoints(oldGame.defender1)).toBe(7.7);
    expect(goalPoints(oldGame.defender2)).toBe(1.7);
  });

  it("adds no defender counts", () => {
    expect(oldGame.defender1).not.toHaveProperty("defenderGoals");
    expect(oldGame.defender1).not.toHaveProperty("defenderAssists");
  });

  it("matches a contribution saved before the rule, so a re-sync writes nothing", () => {
    const saved = parseStatGames({
      defender1: { teamId: "a", result: "win", goals: 2, assists: 1, awards: { mvp: 1 } },
    });

    expect(isSamePlayerGameStat(saved.defender1, oldGame.defender1)).toBe(true);
  });

  it("keeps its points after reopen and finish", () => {
    const before = parseStatTotals({ games: 3, goals: 4, assists: 2, awards: { mvp: 1 } });
    const finished = applyStatDelta(before, undefined, oldGame.defender1);
    const reopened = applyStatDelta(finished, oldGame.defender1, undefined);
    const finishedAgain = applyStatDelta(reopened, undefined, oldGame.defender1);

    expect(reopened).toEqual(before);
    expect(finishedAgain).toEqual(finished);
    expect(finishedAgain.defenderGoals).toBe(0);
    expect(finishedAgain.defenderAssists).toBe(0);
  });
});

describe("a game with scoringVersion 2", () => {
  it("scores a defender's goal at 4 and assist at 2", () => {
    expect(newGame.defender1.defenderGoals).toBe(2);
    expect(newGame.defender1.defenderAssists).toBe(1);
    expect(goalPoints(newGame.defender1)).toBe(10);
    expect(goalPoints(newGame.defender2)).toBe(2);
  });

  it("keeps 3 and 1.7 for other positions", () => {
    expect(goalPoints(newGame.midfielder1)).toBe(4.7);
    expect(goalPoints(newGame.keeper1)).toBe(1.7);
    expect(newGame.midfielder1).not.toHaveProperty("defenderGoals");
  });

  it("does not change goal and assist counts", () => {
    expect(newGame.defender1.goals).toBe(oldGame.defender1.goals);
    expect(newGame.defender1.assists).toBe(oldGame.defender1.assists);
  });

  it("uses the match position, so the same player as a midfielder scores 3 and 1.7", () => {
    const asMidfielder = buildGameStatContributions(
      finishedGame(goals, 2),
      roster.map((player) =>
        player.userId === "defender1" ? { ...player, position: "midfielder" } : player,
      ),
    );

    expect(goalPoints(asMidfielder.defender1)).toBe(7.7);
    expect(asMidfielder.defender1).not.toHaveProperty("defenderGoals");
  });

  it("differs from a contribution saved under the old rule", () => {
    expect(isSamePlayerGameStat(oldGame.defender1, newGame.defender1)).toBe(false);
  });

  it("is removed exactly when the game is reopened", () => {
    const before = parseStatTotals({
      games: 4,
      goals: 5,
      assists: 4,
      wins: 2,
      losses: 1,
      draws: 1,
      awards: { mvp: 2 },
      points: 25.8,
    });
    const finished = applyStatDelta(before, undefined, newGame.defender1);

    // 25.8, plus 2 goals at 4, 1 assist at 2, and the MVP award at 2.
    expect(finished.points).toBe(37.8);
    expect(finished.goals).toBe(7);
    expect(finished.defenderGoals).toBe(2);
    expect(applyStatDelta(finished, newGame.defender1, undefined)).toEqual(before);
  });
});

describe("own goals and guests", () => {
  it("does not count an own goal as a goal or a defender goal", () => {
    expect(oldGame.defender2.goals).toBe(0);
    expect(newGame.defender2.goals).toBe(0);
    expect(newGame.defender2).not.toHaveProperty("defenderGoals");
  });

  it("gives a guest no contribution on a finished game", () => {
    expect(oldGame).not.toHaveProperty("guest_1");
    expect(newGame).not.toHaveProperty("guest_1");
  });
});

describe("career totals", () => {
  it("reads totals saved before the rule with the same points", () => {
    const saved = parseStatTotals({
      games: 4,
      goals: 5,
      assists: 4,
      awards: { mvp: 2 },
      points: 25.8,
    });

    expect(saved.points).toBe(25.8);
    expect(saved.defenderGoals).toBe(0);
    expect(saved.defenderAssists).toBe(0);
    expect(careerPoints(saved)).toBe(25.8);
  });

  it("rebuilds an old game at 3 and 1.7 and a new game at 4 and 2", () => {
    const rebuild = (stats: PlayerGameStat[]) =>
      stats.reduce<PlayerStatTotals>(
        (totals, stat) => addStatTotals(totals, totalsFromContribution(stat)),
        { ...EMPTY_STAT_TOTALS, awards: {} },
      );

    // Each game also gives defender1 the MVP award, worth 2.
    expect(rebuild([oldGame.defender1]).points).toBe(9.7);
    expect(rebuild([oldGame.defender1, oldGame.defender1]).points).toBe(19.4);

    const both = rebuild([oldGame.defender1, newGame.defender1]);

    expect(both.points).toBe(21.7);
    expect(both.goals).toBe(4);
    expect(both.assists).toBe(2);
    expect(both.defenderGoals).toBe(2);
    expect(both.defenderAssists).toBe(1);
  });

  it("gives MVP to the goal leaders on an old game and to the points leader on a new one", () => {
    // midfielder1 and keeper1 each score once, both assisted by defender1.
    const split = [
      playerGoal("s1", "midfielder1", "defender1"),
      playerGoal("s2", "keeper1", "defender1"),
    ];
    const oldSplit = buildGameStatContributions(finishedGame(split), roster);
    const stampedSplit = buildGameStatContributions(finishedGame(split, 2), roster);
    const newSplit = buildGameStatContributions(finishedGame(split, 3), roster);

    expect(oldSplit.midfielder1.awards).toEqual({ mvp: 1 });
    expect(oldSplit.keeper1.awards).toEqual({ mvp: 1 });
    expect(oldSplit.defender1.awards).toBeUndefined();
    expect(stampedSplit.midfielder1.awards).toEqual({ mvp: 1 });
    expect(stampedSplit.keeper1.awards).toEqual({ mvp: 1 });
    expect(stampedSplit.defender1.awards).toBeUndefined();
    expect(newSplit.defender1.awards).toEqual({ mvp: 1 });
    expect(newSplit.midfielder1.awards).toBeUndefined();
    expect(newSplit.keeper1.awards).toBeUndefined();
  });

  it("keeps tenths exact", () => {
    expect(careerPoints({ goals: 0, assists: 7, defenderAssists: 7 })).toBe(14);
    expect(
      careerPoints({ goals: 3, assists: 3, defenderGoals: 3, defenderAssists: 3 }),
    ).toBe(18);
    expect(careerPoints({ goals: 5, assists: 4, awards: { mvp: 2 } })).toBe(25.8);
    expect(careerPoints({ goals: 0, assists: 0, winBonus: 1 })).toBe(0.5);
    expect(careerPoints({ goals: 0, assists: 0, participation: 1 })).toBe(0.5);
    expect(careerPoints({ goals: 0, assists: 0, winnerBonus: 1 })).toBe(1);
    expect(careerPoints({ goals: 0, assists: 0, goalkeeperCleanSheets: 1 })).toBe(6);
    expect(careerPoints({ goals: 0, assists: 0, defenderCleanSheets: 1 })).toBe(2);
  });
});

function quietPlayer(
  userId: string,
  teamId: "a" | "b",
  extra: Partial<GameParticipant> = {},
): GameParticipant {
  return {
    ...participant(userId, "defender"),
    teamId,
    ...extra,
  };
}

function decidedGame(
  scoringVersion: number | undefined,
  winner: "a" | "b" | "draw",
  matchGoals: GameGoal[] = [],
): Game {
  const game = finishedGame(matchGoals, scoringVersion);

  return {
    ...game,
    result: {
      ...game.result!,
      winner,
      a: winner === "b" ? 0 : 1,
      b: winner === "b" ? 1 : winner === "draw" ? 1 : 0,
      goals: matchGoals,
    },
  };
}

describe("winning bonus", () => {
  const quiet = [
    quietPlayer("blank", "a"),
    quietPlayer("other", "b"),
    quietPlayer("guest_1", "a", { kind: "guest" }),
  ];

  it("gives nothing on a game that already exists", () => {
    const unstamped = buildGameStatContributions(decidedGame(undefined, "a"), quiet);
    const stamped = buildGameStatContributions(decidedGame(2, "a"), quiet);

    expect(unstamped.blank).not.toHaveProperty("winBonus");
    expect(stamped.blank).not.toHaveProperty("winBonus");
    expect(goalPoints(unstamped.blank)).toBe(0);
    expect(goalPoints(stamped.blank)).toBe(0);
  });

  it("gives 0.5 to a winner with no goals, assists, or awards", () => {
    const stats = buildGameStatContributions(decidedGame(3, "a"), quiet);

    expect(stats.blank.winBonus).toBe(1);
    expect(stats.blank.result).toBe("win");
    expect(goalPoints(stats.blank)).toBe(0.5);
    expect(stats.other).not.toHaveProperty("winBonus");
    expect(stats.guest_1).toBeUndefined();
  });

  it("skips a draw and a player who already scored", () => {
    const drawn = buildGameStatContributions(decidedGame(3, "draw"), quiet);
    const scored = buildGameStatContributions(
      decidedGame(3, "a", [playerGoal("g", "blank", "other")]),
      quiet,
    );

    expect(drawn.blank).not.toHaveProperty("winBonus");
    expect(scored.blank).not.toHaveProperty("winBonus");
    expect(scored.other).not.toHaveProperty("winBonus");
    expect(goalPoints(scored.blank)).toBe(4);
  });

  it("gives the bonus to a player who played both sides and nothing else", () => {
    const both = buildGameStatContributions(decidedGame(3, "a"), [
      quietPlayer("blank", "b", { playedBoth: true }),
    ]);

    expect(both.blank.result).toBe("win");
    expect(both.blank.winBonus).toBe(1);
  });

  it("drops the bonus when an award, a goal, or the result arrives later", () => {
    const bonus = buildGameStatContributions(decidedGame(3, "a"), quiet).blank;
    const awardedGame = decidedGame(3, "a");
    awardedGame.result = {
      ...awardedGame.result!,
      awards: [
        {
          id: "best",
          kind: "custom",
          title: "Best defender",
          source: "manual",
          players: [{ playerId: "blank", playerName: "blank" }],
          createdBy: "admin",
          createdAtMs: 1,
        },
      ],
    };
    const awarded = buildGameStatContributions(awardedGame, quiet).blank;
    const scored = buildGameStatContributions(
      decidedGame(3, "a", [playerGoal("g", "blank")]),
      quiet,
    ).blank;
    const reversed = buildGameStatContributions(decidedGame(3, "b"), quiet).blank;
    const start = { ...EMPTY_STAT_TOTALS, awards: {} };
    const earned = applyStatDelta(start, undefined, bonus);

    expect(earned.points).toBe(0.5);
    expect(earned.winBonus).toBe(1);
    expect(applyStatDelta(earned, bonus, bonus)).toEqual(earned);

    const afterAward = applyStatDelta(earned, bonus, awarded);

    expect(afterAward.winBonus).toBe(0);
    expect(afterAward.points).toBe(2);
    expect(awarded).not.toHaveProperty("winBonus");

    const afterGoal = applyStatDelta(earned, bonus, scored);

    expect(afterGoal.winBonus).toBe(0);
    expect(afterGoal.goals).toBe(1);
    expect(afterGoal.points).toBe(6);

    const afterResult = applyStatDelta(earned, bonus, reversed);

    expect(afterResult.winBonus).toBe(0);
    expect(afterResult.wins).toBe(0);
    expect(afterResult.losses).toBe(1);
    expect(afterResult.points).toBe(0);
  });
});

function scoredGame(
  scoringVersion: number | undefined,
  winner: "a" | "b" | "draw",
  score: { a: number; b: number },
  matchGoals: GameGoal[] = [],
  roster: GameParticipant[] = [],
) {
  const game = finishedGame(matchGoals, scoringVersion);

  return buildGameStatContributions(
    {
      ...game,
      result: {
        ...game.result!,
        winner,
        a: score.a,
        b: score.b,
        goals: matchGoals,
      },
    },
    roster,
  );
}

describe("new point system", () => {
  const quiet = [
    quietPlayer("blank", "a"),
    quietPlayer("keeper", "a", { position: "goalkeeper" }),
    quietPlayer("mid", "a", { position: "midfielder" }),
    quietPlayer("other", "b"),
    quietPlayer("guest_1", "a", { kind: "guest" }),
  ];

  it("gives nothing extra on a game that already exists", () => {
    const stamped = scoredGame(3, "a", { a: 1, b: 0 }, [], quiet);

    expect(stamped.blank).not.toHaveProperty("participation");
    expect(stamped.blank).not.toHaveProperty("winnerBonus");
    expect(stamped.blank).not.toHaveProperty("defenderCleanSheets");
    expect(stamped.keeper).not.toHaveProperty("goalkeeperCleanSheets");
    expect(stamped.blank.winBonus).toBe(1);
  });

  it("gives 0.5 for playing and 1 more for a quiet win", () => {
    const stats = scoredGame(4, "a", { a: 1, b: 0 }, [], quiet);

    expect(stats.blank.participation).toBe(1);
    expect(stats.blank.winnerBonus).toBe(1);
    expect(stats.blank).not.toHaveProperty("winBonus");
    expect(stats.other.participation).toBe(1);
    expect(stats.other).not.toHaveProperty("winnerBonus");
    expect(stats.guest_1).toBeUndefined();
    expect(totalsFromContribution({ ...stats.other, awards: undefined }).points).toBe(
      0.5,
    );
  });

  it("drops participation and the winner bonus after a goal or an assist", () => {
    const stats = scoredGame(
      4,
      "a",
      { a: 1, b: 0 },
      [playerGoal("g", "blank", "mid")],
      quiet,
    );

    expect(stats.blank).not.toHaveProperty("participation");
    expect(stats.blank).not.toHaveProperty("winnerBonus");
    expect(stats.mid).not.toHaveProperty("participation");
    expect(stats.mid).not.toHaveProperty("winnerBonus");
    expect(stats.keeper.participation).toBe(1);
    expect(stats.keeper.winnerBonus).toBe(1);
  });

  it("keeps participation and the winner bonus when the player only has an award", () => {
    const game = finishedGame([], 4);
    game.result = {
      ...game.result!,
      winner: "a",
      a: 1,
      b: 0,
      goals: [],
      awards: [
        {
          id: "best",
          kind: "custom",
          title: "Best defender",
          source: "manual",
          players: [{ playerId: "blank", playerName: "blank" }],
          createdBy: "admin",
          createdAtMs: 1,
        },
      ],
    };
    const stats = buildGameStatContributions(game, quiet);

    expect(stats.blank.participation).toBe(1);
    expect(stats.blank.winnerBonus).toBe(1);
    expect(stats.blank.awards).toEqual({ bestDefender: 1 });
    expect(totalsFromContribution(stats.blank).points).toBe(5.5);
  });

  it("adds clean-sheet points on top of goals and assists", () => {
    const stats = scoredGame(
      4,
      "a",
      { a: 1, b: 0 },
      [playerGoal("g", "keeper", "blank")],
      quiet,
    );

    expect(stats.keeper.goalkeeperCleanSheets).toBe(1);
    expect(stats.blank.defenderCleanSheets).toBe(1);
    expect(stats.mid).not.toHaveProperty("defenderCleanSheets");
    expect(stats.other).not.toHaveProperty("defenderCleanSheets");
    expect(
      totalsFromContribution({ ...stats.keeper, awards: undefined }).points,
    ).toBe(9);
    expect(
      totalsFromContribution({ ...stats.blank, awards: undefined }).points,
    ).toBe(4);
  });

  it("gives both sides a clean sheet on 0-0 and neither side on 1-1", () => {
    const blank = scoredGame(4, "draw", { a: 0, b: 0 }, [], quiet);
    const open = scoredGame(4, "draw", { a: 1, b: 1 }, [], quiet);

    expect(blank.blank.defenderCleanSheets).toBe(1);
    expect(blank.keeper.goalkeeperCleanSheets).toBe(1);
    expect(blank.other.defenderCleanSheets).toBe(1);
    expect(blank.blank).not.toHaveProperty("winnerBonus");
    expect(open.blank).not.toHaveProperty("defenderCleanSheets");
    expect(open.keeper).not.toHaveProperty("goalkeeperCleanSheets");
  });

  it("gives a played-both player a clean sheet only on 0-0", () => {
    const both = quietPlayer("blank", "b", { playedBoth: true });
    const shutout = scoredGame(4, "a", { a: 1, b: 0 }, [], [both]);
    const level = scoredGame(4, "draw", { a: 0, b: 0 }, [], [both]);

    expect(shutout.blank.result).toBe("win");
    expect(shutout.blank.winnerBonus).toBe(1);
    expect(shutout.blank).not.toHaveProperty("defenderCleanSheets");
    expect(level.blank.defenderCleanSheets).toBe(1);
  });

  it("treats an own goal as a conceded goal", () => {
    const stats = scoredGame(4, "b", { a: 0, b: 1 }, [ownGoal("og", "blank")], quiet);

    expect(stats.blank).not.toHaveProperty("defenderCleanSheets");
    expect(stats.keeper).not.toHaveProperty("goalkeeperCleanSheets");
    expect(stats.other.defenderCleanSheets).toBe(1);
  });
});
