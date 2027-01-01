import type { Timestamp } from "firebase/firestore";

import { getServerNow } from "@/lib/clock";
import { parsePosition } from "@/types/player";
import {
  bangladeshDateTimeToUtc,
  formatBangladeshClock,
  formatBangladeshDate,
  formatYmd,
  getBangladeshParts,
} from "@/lib/timezone";

export type GameStatus =
  | "draft"
  | "upcoming"
  | "active"
  | "completed"
  | "cancelled";

export type GameTeamId = "a" | "b";

export type GameTeam = {
  name: string;
};

export type GameTeams = {
  a: GameTeam;
  b: GameTeam;
  generatedAt?: Timestamp;
  generatedBy?: string;
};

export type GameTeamBuild = {
  startedAt?: Timestamp;
  startedAtMs: number;
  startedBy: string;
  dealOrder: Array<{
    userId: string;
    teamId: GameTeamId;
  }>;
};

export const TOSS_DURATION_MS = 5000;

export type GameToss = {
  winner: GameTeamId;
  spins: number;
  startedAtMs: number;
  startedBy: string;
};

export type GameResultWinner = GameTeamId | "draw";

/**
 * `player` credits a named scorer, `team` credits the team when the scorer is
 * unknown, and `own` credits the opponent of the team that put it in their net.
 */
export type GameGoalKind = "player" | "team" | "own";

export type GameGoal = {
  id: string;
  /** Team the goal counts for, including for own goals. */
  teamId: GameTeamId;
  /** Missing on goals recorded before goal kinds existed. */
  kind?: GameGoalKind;
  scorerId?: string;
  scorerName?: string;
  assistId?: string;
  assistName?: string;
  /**
   * Player who put an own goal into their own net. Kept apart from `scorerId`
   * so it never counts towards their goals in tallies or career stats.
   */
  ownGoalById?: string;
  ownGoalByName?: string;
  createdBy: string;
  createdAtMs: number;
};

export const GAME_GOAL_KINDS: GameGoalKind[] = ["player", "team", "own"];

export const GAME_GOAL_KIND_LABELS: Record<GameGoalKind, string> = {
  player: "Player goal",
  team: "Team goal",
  own: "Own goal",
};

export type GameAwardPlayer = {
  playerId: string;
  playerName: string;
};

export type GameAwardKind = "mvp" | "custom";

export type GameAwardSource = "auto" | "manual";

export const MVP_AWARD_ID = "mvp";
export const MVP_AWARD_TITLE = "MVP";

/** One match award. MVP is `kind: "mvp"`; extras such as most saves are `custom`. */
export type GameAward = {
  id: string;
  kind: GameAwardKind;
  title: string;
  players: GameAwardPlayer[];
  source: GameAwardSource;
  createdBy: string;
  createdAtMs: number;
};

export const GAME_AWARD_TITLE_PRESETS = ["Most saves", "Best defender"] as const;

export const AWARD_STAT_KEYS = {
  mvp: "mvp",
  mostSaves: "mostSaves",
  bestDefender: "bestDefender",
} as const;

export const AWARD_STAT_LABELS: Record<string, string> = {
  mvp: "MVP",
  mostSaves: "Most saves",
  bestDefender: "Best defender",
};

export function isMvpAward(award: Pick<GameAward, "kind" | "title">) {
  return award.kind === "mvp" || award.title.trim().toLowerCase() === "mvp";
}

export function getExtraAwards(awards: GameAward[] | undefined) {
  return (awards ?? []).filter((award) => !isMvpAward(award));
}

export function getStoredMvpAward(awards: GameAward[] | undefined) {
  return (awards ?? []).find((award) => isMvpAward(award));
}

/** Career-stat key for an award title. Presets stay stable; custom titles become camelCase. */
export function toAwardStatKey(title: string, kind?: GameAwardKind) {
  if (kind === "mvp" || title.trim().toLowerCase() === "mvp") {
    return AWARD_STAT_KEYS.mvp;
  }

  const normalized = title.trim().toLowerCase().replace(/\s+/g, " ");

  if (normalized === "most saves") {
    return AWARD_STAT_KEYS.mostSaves;
  }

  if (normalized === "best defender") {
    return AWARD_STAT_KEYS.bestDefender;
  }

  const words = normalized
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

  if (!words.length) {
    return "award";
  }

  return words
    .map((word, index) =>
      index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join("");
}

export function getAwardStatLabel(key: string) {
  if (AWARD_STAT_LABELS[key]) {
    return AWARD_STAT_LABELS[key];
  }

  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
}

export function getAwardTotal(awards: Record<string, number> | undefined) {
  return Object.values(awards ?? {}).reduce(
    (sum, count) => sum + Math.max(0, count),
    0,
  );
}

export type GameResult = {
  a: number;
  b: number;
  winner: GameResultWinner;
  goals: GameGoal[];
  awards?: GameAward[];
  updatedAt?: Timestamp;
  updatedAtMs: number;
  updatedBy: string;
};

export type Game = {
  id: string;
  title?: string;
  date: Timestamp;
  startTime: string;
  location: string;
  mapUrl?: string;
  status: GameStatus;
  maxPlayers?: number;
  matchDurationMinutes: number;
  notes?: string;
  /** How to pay (bKash, bank, cash). Blank means this game has no payment UI. */
  paymentInfo?: string;
  /** Squad member who may mark this game's payments paid or cancelled. */
  paymentVerifierId?: string;
  teamCount: 2;
  teams?: GameTeams;
  teamBuild?: GameTeamBuild;
  toss?: GameToss;
  result?: GameResult;
  startedAt?: Timestamp;
  startedAtMs?: number;
  /**
   * `2` is stamped when a match with no version leaves `upcoming`. `3` and
   * `4` are stamped when a match is created. Missing on games played before
   * position scoring, and those keep the old points formula.
   */
  scoringVersion?: number;
  kickoffReminderSentForMs?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

export type GameParticipantKind = "user" | "guest";

export type GameParticipant = {
  userId: string;
  kind: GameParticipantKind;
  displayName: string;
  photoURL?: string;
  /** Position played in this match. It can differ from the profile position. */
  position: string;
  /** Staff picked the position for this match, so it stops following the profile. */
  positionManual?: boolean;
  teamId?: GameTeamId;
  /** Also played the other side. Still stored on `teamId`, and listed on both teams. */
  playedBoth?: boolean;
  joinedBy: string;
  joinedAt?: Timestamp;
  /** bKash transaction ID submitted by the player. Staff check it before marking paid. */
  transactionId?: string;
  paymentStatus?: GamePaymentStatus;
  /** When the player submitted the transaction ID. */
  paymentSubmittedAt?: Timestamp;
  /**
   * Older games stored only this flag. New payments use `paymentStatus`.
   * A true value with no status still counts as paid.
   */
  paid?: boolean;
  paidAt?: Timestamp;
  /** Uid of the staff member who marked this paid or cancelled. */
  paidBy?: string;
};

export const MIN_PAYMENT_TRANSACTION_ID_LENGTH = 5;
export const MAX_PAYMENT_TRANSACTION_ID_LENGTH = 120;

export const GAME_PAYMENT_STATUSES = ["pending", "paid", "cancelled"] as const;

export type GamePaymentStatus = (typeof GAME_PAYMENT_STATUSES)[number];

export const GAME_PAYMENT_STATUS_LABELS: Record<GamePaymentStatus | "unpaid", string> = {
  unpaid: "Pay",
  pending: "Pending",
  paid: "Paid",
  cancelled: "Cancelled",
};

export function isGamePaymentStatus(value: unknown): value is GamePaymentStatus {
  return value === "pending" || value === "paid" || value === "cancelled";
}

/** Pending and cancelled stay visible. Older paid flags still count as paid. */
export function getParticipantPaymentStatus(
  participant: Pick<GameParticipant, "paymentStatus" | "paid">,
): GamePaymentStatus | "unpaid" {
  if (isGamePaymentStatus(participant.paymentStatus)) {
    return participant.paymentStatus;
  }

  return participant.paid ? "paid" : "unpaid";
}

export function isGuestParticipant(
  participant: Pick<GameParticipant, "kind" | "userId">,
) {
  return participant.kind === "guest" || isGuestParticipantId(participant.userId);
}

export function isGuestParticipantId(id: string | undefined) {
  return Boolean(id?.startsWith("guest_"));
}

export function formatParticipantName(
  participant: Pick<GameParticipant, "displayName" | "kind" | "userId">,
) {
  const name = participant.displayName.trim() || "Player";
  return isGuestParticipant(participant) ? `${name} (guest)` : name;
}

function participantJoinedAtMs(participant: Pick<GameParticipant, "joinedAt">) {
  const joinedAt = participant.joinedAt;

  return joinedAt && typeof joinedAt.toMillis === "function"
    ? joinedAt.toMillis()
    : Number.POSITIVE_INFINITY;
}

export function compareParticipantsByJoinOrder(
  left: GameParticipant,
  right: GameParticipant,
) {
  const leftMs = participantJoinedAtMs(left);
  const rightMs = participantJoinedAtMs(right);

  if (leftMs !== rightMs) {
    return leftMs - rightMs;
  }

  return left.userId.localeCompare(right.userId);
}

export type GameInput = {
  title?: string;
  date: string;
  startTime: string;
  location: string;
  mapUrl?: string;
  maxPlayers?: number;
  matchDurationMinutes: number;
  notes?: string;
  paymentInfo?: string;
};

export const GAME_TEAM_IDS: GameTeamId[] = ["a", "b"];

export const DEFAULT_TEAM_NAMES: Record<GameTeamId, string> = {
  a: "TEAM-A",
  b: "TEAM-B",
};

export function hasGameTeams(game: Game) {
  return Boolean(game.teams?.a && game.teams?.b);
}

/** Teams stay rearrangeable until the match is finished. */
export function canSwapGameTeams(game: Pick<Game, "status">) {
  return game.status !== "completed" && game.status !== "cancelled";
}

export function getOpponentTeamId(teamId: GameTeamId): GameTeamId {
  return teamId === "a" ? "b" : "a";
}

/** A player is on a side when that is their team, or they were marked as playing both. */
export function isParticipantOnTeam(
  participant: Pick<GameParticipant, "teamId" | "playedBoth">,
  teamId: GameTeamId,
) {
  if (!participant.teamId) {
    return false;
  }

  return participant.teamId === teamId || participant.playedBoth === true;
}

/** Games stamped with this version score a defender's goals and assists by match position. */
export const POSITION_SCORING_VERSION = 2;

/**
 * Games created from this version on rank auto MVP by match points.
 * A game already stamped `2` keeps goals, then assists.
 */
export const POINTS_MVP_VERSION = 3;

/**
 * Games created from this version on use participation, a 1-point winner
 * bonus, and clean-sheet points. A game already stamped `3` keeps the 0.5
 * win bonus and does not get the new extras.
 */
export const NEW_POINTS_VERSION = 4;

export function usesPositionScoring(game: Pick<Game, "scoringVersion">) {
  return (game.scoringVersion ?? 0) >= POSITION_SCORING_VERSION;
}

/** Auto MVP uses match points only on a game created with `scoringVersion` 3. */
export function usesPointsMvp(game: Pick<Game, "scoringVersion">) {
  return (game.scoringVersion ?? 0) >= POINTS_MVP_VERSION;
}

/**
 * A player on the winning side with no goals, assists, or awards earns 0.5.
 * Same stamp as points MVP: a game created with `scoringVersion` 3. A game
 * already finished, a game stamped `2`, and a game created with version 4
 * never get it.
 */
export function usesWinBonus(game: Pick<Game, "scoringVersion">) {
  const version = game.scoringVersion ?? 0;
  return version >= POINTS_MVP_VERSION && version < NEW_POINTS_VERSION;
}

/** Participation, the 1-point winner bonus, and clean sheets. */
export function usesNewPoints(game: Pick<Game, "scoringVersion">) {
  return (game.scoringVersion ?? 0) >= NEW_POINTS_VERSION;
}

/**
 * Staff can pick a match position until the match is finished. A match that
 * started before position scoring is left out, because the pick would not
 * change its points.
 */
export function canSetMatchPosition(game: Pick<Game, "status" | "scoringVersion">) {
  if (game.status === "completed" || game.status === "cancelled") {
    return false;
  }

  return game.status !== "active" || usesPositionScoring(game);
}

/**
 * The position a player has in this match. Before kickoff it follows the
 * profile, unless staff picked one for the match. From kickoff on, a match
 * with position scoring reads only what is saved on the participant, so a
 * later profile change cannot move its points.
 */
export function getMatchPosition(
  game: Pick<Game, "status" | "scoringVersion">,
  participant: Pick<GameParticipant, "position" | "positionManual" | "kind" | "userId">,
  profilePosition: string | undefined,
) {
  if (participant.positionManual || isGuestParticipant(participant)) {
    return participant.position;
  }

  const savedOnMatch =
    usesPositionScoring(game) &&
    game.status !== "upcoming" &&
    game.status !== "draft";

  if (savedOnMatch) {
    return participant.position;
  }

  return profilePosition || participant.position;
}

export type MvpRanking = {
  byPoints: boolean;
  defenderIds: ReadonlySet<string>;
};

/**
 * Who counts as a defender for this match's MVP. Points follow the same
 * position `getMatchPosition` shows, so a profile change before kickoff moves
 * both the label and the ranking together.
 */
export function mvpRankingFor(
  game: Pick<Game, "status" | "scoringVersion">,
  participants: Pick<
    GameParticipant,
    "userId" | "position" | "positionManual" | "kind"
  >[] = [],
  profilePositionById?: ReadonlyMap<string, string | undefined>,
): MvpRanking {
  const byPoints = usesPointsMvp(game);
  const defenderIds = new Set<string>();

  if (byPoints) {
    for (const participant of participants) {
      const position = getMatchPosition(
        game,
        participant,
        profilePositionById?.get(participant.userId),
      );

      if (parsePosition(position) === "defender") {
        defenderIds.add(participant.userId);
      }
    }
  }

  return { byPoints, defenderIds };
}

/** Goal and assist points in tenths, with no awards. A defender goal is 40 and a defender assist is 20. */
export function matchPointTenths(input: {
  goals: number;
  assists: number;
  defender: boolean;
}) {
  return (
    input.goals * 30 +
    input.assists * 17 +
    (input.defender ? input.goals * 10 + input.assists * 3 : 0)
  );
}

export function getGoalKind(goal: GameGoal): GameGoalKind {
  return goal.kind ?? (goal.scorerId ? "player" : "team");
}

export function isOwnGoal(goal: GameGoal) {
  return getGoalKind(goal) === "own";
}

/** The team that scored into their own net, i.e. the opponent of the credited team. */
export function getOwnGoalConcededBy(goal: GameGoal) {
  return getOpponentTeamId(goal.teamId);
}

export function getTeamName(game: Game, teamId: GameTeamId) {
  const name = game.teams?.[teamId]?.name?.trim();
  return name || DEFAULT_TEAM_NAMES[teamId];
}

export function getGameTeamNames(game: Game): Record<GameTeamId, string> | undefined {
  if (!hasGameTeams(game)) {
    return undefined;
  }

  return {
    a: getTeamName(game, "a"),
    b: getTeamName(game, "b"),
  };
}

export function isTossFlipping(toss: GameToss | undefined, now = getServerNow()) {
  if (!toss) {
    return false;
  }

  return now.getTime() - toss.startedAtMs < TOSS_DURATION_MS;
}

export function isTossLanded(toss: GameToss | undefined, now = getServerNow()) {
  if (!toss) {
    return false;
  }

  return now.getTime() - toss.startedAtMs >= TOSS_DURATION_MS;
}

export function getTossRotationDeg(toss: GameToss, nowMs: number) {
  const elapsed = Math.max(0, nowMs - toss.startedAtMs);
  const progress = Math.min(1, elapsed / TOSS_DURATION_MS);
  const eased = 1 - (1 - progress) ** 3;
  const endDeg = toss.spins * 360 + (toss.winner === "b" ? 180 : 0);

  return endDeg * eased;
}

export function shouldShowLiveToss(game: Game) {
  return Boolean(game.toss) && game.status === "upcoming";
}

export const GAME_LOCATIONS = [
  "Metroplex Sporting Complex",
  "Kickoff Football Ground",
  "Bashundhara Kings Arena",
  "POHS Sportsplex"
] as const;

export function isGameLocation(
  location: string,
): location is (typeof GAME_LOCATIONS)[number] {
  return (GAME_LOCATIONS as readonly string[]).includes(location);
}

function isGoogleMapsHost(host: string, path: string) {
  if (host === "maps.app.goo.gl" || host === "maps.google.com") {
    return true;
  }

  if (host === "goo.gl") {
    return path.startsWith("/maps");
  }

  return (
    (host === "google.com" || host.endsWith(".google.com")) &&
    path.includes("/maps")
  );
}

/** Accepts Google Maps share links such as https://maps.app.goo.gl/… */
export function normalizeGameMapUrl(value: string | undefined) {
  const trimmed = value?.trim();

  if (!trimmed) {
    return undefined;
  }

  try {
    const url = new URL(trimmed);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return undefined;
    }

    if (!isGoogleMapsHost(url.hostname.toLowerCase(), url.pathname.toLowerCase())) {
      return undefined;
    }

    return url.href;
  } catch {
    return undefined;
  }
}

/** Build a Google Maps embed URL for in-app map modals. */
export function getGameMapEmbedUrl(
  game: Pick<Game, "location" | "mapUrl">,
): string | undefined {
  if (!game.mapUrl) {
    return undefined;
  }

  const location = game.location?.trim();

  if (location) {
    return `https://www.google.com/maps?q=${encodeURIComponent(location)}&output=embed`;
  }

  try {
    const url = new URL(game.mapUrl);

    if (url.pathname.toLowerCase().includes("/embed")) {
      return url.href;
    }

    const query = url.searchParams.get("q");

    if (query) {
      return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
    }

    return `https://www.google.com/maps?q=${encodeURIComponent(game.mapUrl)}&output=embed`;
  } catch {
    return undefined;
  }
}

export const GAME_STATUSES: GameStatus[] = [
  "draft",
  "upcoming",
  "active",
  "completed",
  "cancelled",
];

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  active: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};

function parseTimeParts(startTime: string) {
  const [hours, minutes] = startTime.split(":").map(Number);
  return {
    hours: Number.isFinite(hours) ? hours : 0,
    minutes: Number.isFinite(minutes) ? minutes : 0,
  };
}

export function getGameStartAt(game: Pick<Game, "date" | "startTime">) {
  const ymd = formatYmd(getBangladeshParts(game.date.toDate()));
  return bangladeshDateTimeToUtc(ymd, game.startTime);
}

export function hasKickoffPassed(game: Pick<Game, "date" | "startTime">, now = getServerNow()) {
  return getGameStartAt(game).getTime() <= now.getTime();
}

export function getMatchClockStartMs(
  game: Pick<Game, "date" | "startTime" | "startedAtMs">,
) {
  if (typeof game.startedAtMs === "number" && game.startedAtMs > 0) {
    return game.startedAtMs;
  }

  return getGameStartAt(game).getTime();
}

export function getGameEndAt(
  game: Pick<Game, "date" | "startTime" | "matchDurationMinutes" | "startedAtMs">,
) {
  return new Date(
    getMatchClockStartMs(game) + game.matchDurationMinutes * 60 * 1000,
  );
}

export function hasMatchEnded(game: Game, now = getServerNow()) {
  if (game.status === "completed") {
    return true;
  }

  if (game.status === "cancelled") {
    return false;
  }

  return now.getTime() >= getGameEndAt(game).getTime();
}

export function isGameInPlay(game: Game, now = getServerNow()) {
  if (game.status === "cancelled" || game.status === "completed") {
    return false;
  }

  const time = now.getTime();
  const startMs = game.status === "active" ? getMatchClockStartMs(game) : getGameStartAt(game).getTime();
  const endMs =
    game.status === "active"
      ? getGameEndAt(game).getTime()
      : getGameStartAt(game).getTime() + game.matchDurationMinutes * 60 * 1000;

  return time >= startMs && time < endMs;
}

export function isMatchClockRunning(game: Game, now = getServerNow()) {
  return game.status === "active" && isGameInPlay(game, now);
}

/**
 * Goals can be entered while the match is active, and also after the scheduled
 * time has ended even if nobody pressed kick off. A finished or cancelled
 * match stays closed until an admin sets it back to active.
 */
export function canRecordGameGoals(game: Game, now = getServerNow()) {
  if (game.status === "active") {
    return true;
  }

  return game.status === "upcoming" && hasMatchEnded(game, now);
}

/**
 * Staff can pull a player off the roster until the match is finished. Keyed on
 * the Firestore status, not the clock, so the window between the clock running
 * out and Finish being tapped still allows corrections.
 */
export function canRemoveGamePlayers(game: Game) {
  return game.status !== "completed" && game.status !== "cancelled";
}

/** Staff can correct a guest's name or position until the match is cancelled. */
export function canEditGameGuests(game: Pick<Game, "status">) {
  return game.status !== "cancelled";
}

export function hasGameHappened(game: Game, now = getServerNow()) {
  if (game.status === "cancelled") {
    return false;
  }

  if (game.status === "completed" || game.status === "active") {
    return true;
  }

  return hasKickoffPassed(game, now);
}

export function isUpcomingGame(game: Game, now = getServerNow()) {
  return !hasGameHappened(game, now) && game.status !== "cancelled";
}

export function getLastFinishedGame(games: Game[], now = getServerNow()) {
  const finished = games.filter(
    (game) => hasMatchEnded(game, now) && game.status !== "cancelled",
  );

  if (!finished.length) {
    return null;
  }

  return finished.reduce((latest, game) =>
    getGameStartAt(game).getTime() > getGameStartAt(latest).getTime() ? game : latest,
  );
}

export function canShowGameResult(game: Game, now = getServerNow()) {
  return hasGameHappened(game, now);
}

export function canUpdateGameResult(game: Game, now = getServerNow()) {
  return canShowGameResult(game, now) && game.status !== "cancelled";
}

export function getGameScore(game: Pick<Game, "result">) {
  return {
    a: game.result?.a ?? 0,
    b: game.result?.b ?? 0,
  };
}

export function getResultWinner(
  scoreA: number,
  scoreB: number,
): GameResultWinner {
  if (scoreA === scoreB) {
    return "draw";
  }

  return scoreA > scoreB ? "a" : "b";
}

export function getWinnerLabel(game: Game) {
  const score = getGameScore(game);
  const winner = game.result?.winner ?? getResultWinner(score.a, score.b);

  if (winner === "draw") {
    return score.a === 0 && score.b === 0 ? "Level" : "Draw";
  }

  return getTeamName(game, winner);
}

export type PlayerGoalTally = {
  scorerId: string;
  scorerName: string;
  /** Player goals only; own goals and team goals are excluded. */
  count: number;
  assists: number;
};

function bumpPlayerTally(
  counts: Map<string, PlayerGoalTally>,
  playerId: string,
  playerName: string,
  field: "count" | "assists",
) {
  const current = counts.get(playerId);

  if (current) {
    current[field] += 1;
    return;
  }

  counts.set(playerId, {
    scorerId: playerId,
    scorerName: playerName || "Player",
    count: field === "count" ? 1 : 0,
    assists: field === "assists" ? 1 : 0,
  });
}

export function getPlayerGoalCounts(goals: GameGoal[]) {
  const counts = new Map<string, PlayerGoalTally>();

  for (const goal of goals) {
    if (getGoalKind(goal) !== "player") {
      continue;
    }

    if (goal.scorerId) {
      bumpPlayerTally(counts, goal.scorerId, goal.scorerName || "Player", "count");
    }

    if (goal.assistId) {
      bumpPlayerTally(counts, goal.assistId, goal.assistName || "Player", "assists");
    }
  }

  return [...counts.values()].sort(
    (left, right) =>
      right.count - left.count ||
      right.assists - left.assists ||
      left.scorerName.localeCompare(right.scorerName),
  );
}

/**
 * Rank MVP by goals first, then assists. On a points match, rank by match
 * points instead. Anyone matching the leader shares the award. The MVP award
 * itself is not part of the points.
 */
export function getComputedMvpTallies(
  goals: GameGoal[],
  ranking?: MvpRanking,
): PlayerGoalTally[] {
  const tallies = getPlayerGoalCounts(goals);

  if (!tallies.length) {
    return [];
  }

  if (ranking?.byPoints) {
    const tenthsOf = (tally: PlayerGoalTally) =>
      matchPointTenths({
        goals: tally.count,
        assists: tally.assists,
        defender: ranking.defenderIds.has(tally.scorerId),
      });
    const topPoints = Math.max(...tallies.map(tenthsOf));

    return tallies.filter((tally) => tenthsOf(tally) === topPoints);
  }

  const topGoals = tallies[0].count;
  const goalLeaders = tallies.filter((tally) => tally.count === topGoals);
  const topAssists = Math.max(...goalLeaders.map((tally) => tally.assists));

  return goalLeaders.filter((tally) => tally.assists === topAssists);
}

export type GameMvpDisplay = {
  players: GameAwardPlayer[];
  source: "auto" | "manual";
  tallies: PlayerGoalTally[];
};

export function getGameMvp(
  game: Pick<Game, "result" | "status" | "scoringVersion">,
  participants: Pick<
    GameParticipant,
    "userId" | "position" | "positionManual" | "kind"
  >[] = [],
  profilePositionById?: ReadonlyMap<string, string | undefined>,
): GameMvpDisplay {
  const goals = game.result?.goals ?? [];
  const ranking = mvpRankingFor(game, participants, profilePositionById);
  const talliesById = new Map(
    getPlayerGoalCounts(goals).map((tally) => [tally.scorerId, tally]),
  );
  const stored = getStoredMvpAward(game.result?.awards);

  if (stored?.source === "manual" && stored.players.length) {
    return {
      players: stored.players,
      source: "manual",
      tallies: stored.players.flatMap((player) => {
        const tally = talliesById.get(player.playerId);
        return tally ? [tally] : [];
      }),
    };
  }

  const tallies = getComputedMvpTallies(goals, ranking);

  return {
    players: tallies.map((tally) => ({
      playerId: tally.scorerId,
      playerName: tally.scorerName,
    })),
    source: "auto",
    tallies,
  };
}

export type TeamGoalTally = {
  key: string;
  scorerId?: string;
  scorerName?: string;
  assistId?: string;
  assistName?: string;
  count: number;
  goalIds: string[];
};

/**
 * A team's goals grouped into one row per scorer and assist pairing. Own goals
 * are left out; they belong to their own list.
 */
export function getTeamGoalTallies(
  goals: GameGoal[],
  teamId: GameTeamId,
): TeamGoalTally[] {
  const tallies = new Map<string, TeamGoalTally>();

  for (const goal of goals) {
    if (goal.teamId !== teamId || isOwnGoal(goal)) {
      continue;
    }

    const key = `${goal.scorerId || "team"}:${goal.assistId || ""}`;
    const current = tallies.get(key);

    if (current) {
      current.count += 1;
      current.goalIds.push(goal.id);
      continue;
    }

    const tally: TeamGoalTally = {
      key,
      count: 1,
      goalIds: [goal.id],
    };

    if (goal.scorerId) {
      tally.scorerId = goal.scorerId;
      tally.scorerName = goal.scorerName || "Player";
    }

    if (goal.assistId) {
      tally.assistId = goal.assistId;
      tally.assistName = goal.assistName || "Player";
    }

    tallies.set(key, tally);
  }

  return [...tallies.values()].sort((left, right) => right.count - left.count);
}

export type OwnGoalTally = {
  key: string;
  /** Team the own goals count for. */
  teamId: GameTeamId;
  concededBy: GameTeamId;
  playerId?: string;
  playerName?: string;
  count: number;
  goalIds: string[];
};

/** Repeat own goals by the same player collapse into a single counted row. */
export function getOwnGoalTallies(goals: GameGoal[]): OwnGoalTally[] {
  const tallies = new Map<string, OwnGoalTally>();

  for (const goal of goals) {
    if (!isOwnGoal(goal)) {
      continue;
    }

    const key = `${goal.teamId}:${goal.ownGoalById || "unknown"}`;
    const current = tallies.get(key);

    if (current) {
      current.count += 1;
      current.goalIds.push(goal.id);
      continue;
    }

    const tally: OwnGoalTally = {
      key,
      teamId: goal.teamId,
      concededBy: getOwnGoalConcededBy(goal),
      count: 1,
      goalIds: [goal.id],
    };

    if (goal.ownGoalById) {
      tally.playerId = goal.ownGoalById;
      tally.playerName = goal.ownGoalByName || "Player";
    }

    tallies.set(key, tally);
  }

  return [...tallies.values()].sort((left, right) => right.count - left.count);
}

const SELF_LEAVE_LOCKOUT_MS = 60 * 60 * 1000;

export function canPlayerLeaveGame(game: Game, now = getServerNow()) {
  if (!isUpcomingGame(game, now)) {
    return false;
  }

  return getGameStartAt(game).getTime() - now.getTime() > SELF_LEAVE_LOCKOUT_MS;
}

export function getGameListBadge(game: Game, now = getServerNow()): GameStatus {
  if (game.status === "cancelled") {
    return "cancelled";
  }

  if (game.status === "completed") {
    return "completed";
  }

  const time = now.getTime();
  const scheduledStart = getGameStartAt(game).getTime();
  const kickedOff = typeof game.startedAtMs === "number" && game.startedAtMs > 0;
  const startMs = kickedOff ? getMatchClockStartMs(game) : scheduledStart;
  const endMs = kickedOff
    ? getGameEndAt(game).getTime()
    : scheduledStart + game.matchDurationMinutes * 60 * 1000;

  if (time >= endMs) {
    return "completed";
  }

  if (time >= startMs) {
    return "active";
  }

  return "upcoming";
}

export const GAME_PLAY_STATUSES = ["active", "completed"] as const;

export type GamePlayStatus = (typeof GAME_PLAY_STATUSES)[number];

export const GAME_PLAY_STATUS_LABELS: Record<GamePlayStatus, string> = {
  active: "Active",
  completed: "Completed",
};

export function canChangeGamePlayStatus(game: Game, now = getServerNow()) {
  if (game.status === "active" || game.status === "completed") {
    return true;
  }

  return game.status === "upcoming" && hasMatchEnded(game, now);
}

export function formatGameDate(game: Pick<Game, "date">) {
  return formatBangladeshDate(game.date.toDate());
}

export function formatGameTime(startTime: string) {
  const { hours, minutes } = parseTimeParts(startTime);
  return formatBangladeshClock(hours, minutes);
}

function formatClockParts(totalSeconds: number, includeDays = false) {
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((includeDays ? totalSeconds % 86_400 : totalSeconds) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  if (includeDays) {
    return `${days}d-${hours}h-${minutes}m-${seconds}s`;
  }

  return `${hours}h-${minutes}m-${seconds}s`;
}

export function formatRemainingToKickoff(
  game: Pick<Game, "date" | "startTime">,
  now = getServerNow(),
) {
  const remainingMs = Math.max(0, getGameStartAt(game).getTime() - now.getTime());
  return formatClockParts(Math.floor(remainingMs / 1000), true);
}

export function formatElapsedMatchTime(
  game: Pick<Game, "date" | "startTime" | "matchDurationMinutes" | "startedAtMs">,
  now = getServerNow(),
) {
  const startMs = getMatchClockStartMs(game);
  const endMs = getGameEndAt(game).getTime();
  const elapsedMs = Math.max(0, Math.min(now.getTime(), endMs) - startMs);
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}min-${seconds}s / ${game.matchDurationMinutes}min`;
}

export function getGameDisplayTitle(game: Game) {
  if (game.title?.trim()) {
    return game.title.trim();
  }

  return `${game.location} · ${formatGameDate(game)}`;
}

export function gameToInput(game: Game): GameInput {
  return {
    title: game.title ?? "",
    date: formatYmd(getBangladeshParts(game.date.toDate())),
    startTime: game.startTime,
    location: game.location,
    mapUrl: game.mapUrl ?? "",
    maxPlayers: game.maxPlayers,
    matchDurationMinutes: game.matchDurationMinutes,
    notes: game.notes ?? "",
    paymentInfo: game.paymentInfo ?? "",
  };
}

export function hasGamePayment(game: Pick<Game, "paymentInfo">) {
  return Boolean(game.paymentInfo?.trim());
}

/**
 * Payment instructions, the paid count, and confirm buttons stay hidden until
 * the match time has ended. A completed game counts as ended. A cancelled game does not.
 */
export function canMarkGamePayment(game: Game, now = getServerNow()) {
  return hasGamePayment(game) && hasMatchEnded(game, now);
}

export function countPaidParticipants(
  participants: Pick<GameParticipant, "paymentStatus" | "paid">[],
) {
  return participants.filter(
    (participant) => getParticipantPaymentStatus(participant) === "paid",
  ).length;
}

export function sortGames(games: Game[], now = getServerNow()) {
  return [...games].sort((left, right) => {
    const leftUpcoming = isUpcomingGame(left, now);
    const rightUpcoming = isUpcomingGame(right, now);

    if (leftUpcoming !== rightUpcoming) {
      return leftUpcoming ? -1 : 1;
    }

    const leftTime = getGameStartAt(left).getTime();
    const rightTime = getGameStartAt(right).getTime();

    return leftUpcoming ? leftTime - rightTime : rightTime - leftTime;
  });
}
