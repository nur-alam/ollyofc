import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";

import { notifyGameJoined } from "@/features/games/notify-game-joined";
import { getServerNowMs, syncServerClock } from "@/lib/clock";
import { getErrorMessage } from "@/lib/errors";
import { db } from "@/lib/firebase";
import { bangladeshDateTimeToUtc, bangladeshYear } from "@/lib/timezone";
import { parsePosition, type PlayerPosition } from "@/types/player";
import type {
  Game,
  GameAward,
  GameAwardPlayer,
  GameGoal,
  GameGoalKind,
  GameInput,
  GameParticipant,
  GameParticipantKind,
  GamePlayStatus,
  GameResult,
  GameStatus,
  GameTeamBuild,
  GameTeamId,
  GameTeams,
  GameToss,
} from "@/types/game";
import {
  canPlayerLeaveGame,
  canRecordGameGoals,
  canSetMatchPosition,
  compareParticipantsByJoinOrder,
  DEFAULT_TEAM_NAMES,
  GAME_LOCATIONS,
  getComputedMvpTallies,
  getExtraAwards,
  mvpRankingFor,
  usesPointsMvp,
  usesPositionScoring,
  getGameStartAt,
  getResultWinner,
  hasMatchEnded,
  getStoredMvpAward,
  isGuestParticipant,
  isGuestParticipantId,
  isMvpAward,
  MAX_PAYMENT_TRANSACTION_ID_LENGTH,
  MIN_PAYMENT_TRANSACTION_ID_LENGTH,
  isTossLanded,
  MVP_AWARD_ID,
  MVP_AWARD_TITLE,
  type MvpRanking,
  normalizeGameMapUrl,
  NEW_POINTS_VERSION,
  POSITION_SCORING_VERSION,
} from "@/types/game";
import {
  buildGameStatContributions,
  isSamePlayerGameStat,
} from "@/features/games/playerStats";
import type { TeamDealStep } from "@/features/games/buildTeams";
import {
  addContributionToYear,
  addStatTotals,
  applyStatDelta,
  applyYearStatDelta,
  EMPTY_STAT_TOTALS,
  parseStatGames,
  parseStatTotals,
  parseStatsAppliedYear,
  parseStatsByYear,
  totalsFromContribution,
} from "@/types/user";
import type { PlayerGameStat, PlayerStatTotals, UserProfile } from "@/types/user";

function parseStatus(value: unknown): GameStatus {
  if (
    value === "draft" ||
    value === "upcoming" ||
    value === "active" ||
    value === "completed" ||
    value === "cancelled"
  ) {
    return value;
  }

  return "upcoming";
}

function parseDate(value: unknown) {
  if (value instanceof Timestamp) {
    return value;
  }

  return Timestamp.fromDate(new Date());
}

function mapTeamName(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function mapTeams(value: unknown): GameTeams | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const data = value as DocumentData;
  const teamA = data.a;
  const teamB = data.b;

  if (!teamA || !teamB || typeof teamA !== "object" || typeof teamB !== "object") {
    return undefined;
  }

  return {
    a: { name: mapTeamName((teamA as DocumentData).name, DEFAULT_TEAM_NAMES.a) },
    b: { name: mapTeamName((teamB as DocumentData).name, DEFAULT_TEAM_NAMES.b) },
    generatedAt: data.generatedAt,
    generatedBy: typeof data.generatedBy === "string" ? data.generatedBy : undefined,
  };
}

function mapTeamId(value: unknown): GameTeamId | undefined {
  return value === "a" || value === "b" ? value : undefined;
}

function mapTeamBuild(value: unknown): GameTeamBuild | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const data = value as DocumentData;
  const dealOrder = Array.isArray(data.dealOrder)
    ? data.dealOrder.flatMap((item) => {
        if (!item || typeof item !== "object") {
          return [];
        }

        const step = item as DocumentData;
        const teamId = mapTeamId(step.teamId);

        if (typeof step.userId !== "string" || !teamId) {
          return [];
        }

        return [{ userId: step.userId, teamId }];
      })
    : [];

  if (!dealOrder.length) {
    return undefined;
  }

  return {
    startedAt: data.startedAt instanceof Timestamp ? data.startedAt : undefined,
    startedAtMs:
      typeof data.startedAtMs === "number" && Number.isFinite(data.startedAtMs)
        ? data.startedAtMs
        : data.startedAt instanceof Timestamp
          ? data.startedAt.toMillis()
          : 0,
    startedBy: typeof data.startedBy === "string" ? data.startedBy : "",
    dealOrder,
  };
}

function mapToss(value: unknown): GameToss | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const data = value as DocumentData;
  const winner = mapTeamId(data.winner);

  if (!winner) {
    return undefined;
  }

  return {
    winner,
    spins:
      typeof data.spins === "number" && Number.isFinite(data.spins) && data.spins > 0
        ? data.spins
        : 6,
    startedAtMs:
      typeof data.startedAtMs === "number" && Number.isFinite(data.startedAtMs)
        ? data.startedAtMs
        : 0,
    startedBy: typeof data.startedBy === "string" ? data.startedBy : "",
  };
}

/** Goals stored before goal kinds existed always carried a scorer. */
function mapGoalKind(value: unknown, scorerId: unknown): GameGoalKind {
  if (value === "player" || value === "team" || value === "own") {
    return value;
  }

  return typeof scorerId === "string" && scorerId ? "player" : "team";
}

function mapGoal(value: unknown): GameGoal | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as DocumentData;
  const teamId = mapTeamId(data.teamId);

  if (typeof data.id !== "string" || !teamId) {
    return null;
  }

  const kind = mapGoalKind(data.kind, data.scorerId);
  const goal: GameGoal = {
    id: data.id,
    teamId,
    kind,
    createdBy: typeof data.createdBy === "string" ? data.createdBy : "",
    createdAtMs:
      typeof data.createdAtMs === "number" && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : 0,
  };

  if (kind === "player") {
    if (typeof data.scorerId !== "string" || !data.scorerId) {
      return null;
    }

    goal.scorerId = data.scorerId;
    goal.scorerName =
      typeof data.scorerName === "string" && data.scorerName
        ? data.scorerName
        : "Player";

    if (typeof data.assistId === "string" && data.assistId) {
      goal.assistId = data.assistId;
      goal.assistName =
        typeof data.assistName === "string" && data.assistName
          ? data.assistName
          : "Player";
    }
  }

  if (kind === "own" && typeof data.ownGoalById === "string" && data.ownGoalById) {
    goal.ownGoalById = data.ownGoalById;
    goal.ownGoalByName =
      typeof data.ownGoalByName === "string" && data.ownGoalByName
        ? data.ownGoalByName
        : "Player";
  }

  return goal;
}

function mapAwardPlayer(value: unknown): GameAwardPlayer | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as DocumentData;

  if (typeof data.playerId !== "string" || !data.playerId) {
    return null;
  }

  return {
    playerId: data.playerId,
    playerName:
      typeof data.playerName === "string" && data.playerName.trim()
        ? data.playerName.trim()
        : "Player",
  };
}

function mapAwardPlayers(value: unknown): GameAwardPlayer[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();

  return value.flatMap((item) => {
    const player = mapAwardPlayer(item);

    if (!player || seen.has(player.playerId)) {
      return [];
    }

    seen.add(player.playerId);
    return [player];
  });
}

function mapAward(value: unknown): GameAward | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as DocumentData;
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const players = mapAwardPlayers(data.players);

  if (typeof data.id !== "string" || !data.id || !title || !players.length) {
    return null;
  }

  const kind = data.kind === "mvp" || title.toLowerCase() === "mvp" ? "mvp" : "custom";

  return {
    id: kind === "mvp" ? MVP_AWARD_ID : data.id,
    kind,
    title: kind === "mvp" ? MVP_AWARD_TITLE : title,
    players,
    source: kind === "mvp" && data.source === "manual" ? "manual" : kind === "mvp" ? "auto" : "manual",
    createdBy: typeof data.createdBy === "string" ? data.createdBy : "",
    createdAtMs:
      typeof data.createdAtMs === "number" && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : 0,
  };
}

function mapResult(value: unknown): GameResult | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const data = value as DocumentData;
  const goals = Array.isArray(data.goals)
    ? data.goals.flatMap((item) => {
        const goal = mapGoal(item);
        return goal ? [goal] : [];
      })
    : [];
  const scoreA =
    typeof data.a === "number" && Number.isFinite(data.a)
      ? data.a
      : goals.filter((goal) => goal.teamId === "a").length;
  const scoreB =
    typeof data.b === "number" && Number.isFinite(data.b)
      ? data.b
      : goals.filter((goal) => goal.teamId === "b").length;
  const winner =
    data.winner === "a" || data.winner === "b" || data.winner === "draw"
      ? data.winner
      : getResultWinner(scoreA, scoreB);
  const awards = Array.isArray(data.awards)
    ? data.awards.flatMap((item) => {
        const award = mapAward(item);
        return award ? [award] : [];
      })
    : [];

  return {
    a: scoreA,
    b: scoreB,
    winner,
    goals,
    ...(awards.length ? { awards } : {}),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : undefined,
    updatedAtMs:
      typeof data.updatedAtMs === "number" && Number.isFinite(data.updatedAtMs)
        ? data.updatedAtMs
        : data.updatedAt instanceof Timestamp
          ? data.updatedAt.toMillis()
          : 0,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : "",
  };
}

function createGoalId() {
  return globalThis.crypto?.randomUUID?.() ?? `goal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createAwardId() {
  return globalThis.crypto?.randomUUID?.() ?? `award-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function dedupeAwardPlayers(players: GameAwardPlayer[]): GameAwardPlayer[] {
  const seen = new Set<string>();

  return players.flatMap((player) => {
    const playerId = player.playerId.trim();

    if (!playerId || seen.has(playerId)) {
      return [];
    }

    seen.add(playerId);
    return [
      {
        playerId,
        playerName: player.playerName.trim() || "Player",
      },
    ];
  });
}

function extrasFromResult(
  result: GameResult | undefined,
): Pick<GameResult, "awards"> {
  return result?.awards?.length ? { awards: result.awards } : {};
}

function renameAwardPlayers(
  players: GameAwardPlayer[],
  playerId: string,
  displayName: string,
) {
  return players.map((player) =>
    player.playerId === playerId ? { ...player, playerName: displayName } : player,
  );
}

function renameResultPlayers(
  result: GameResult,
  playerId: string,
  displayName: string,
): Pick<GameResult, "awards"> {
  if (!result.awards?.length) {
    return {};
  }

  return {
    awards: result.awards.map((award) => ({
      ...award,
      players: renameAwardPlayers(award.players, playerId, displayName),
    })),
  };
}

function withCurrentAwards(
  goals: GameGoal[],
  awards: GameAward[] | undefined,
  updatedBy: string,
  ranking?: MvpRanking,
): GameAward[] {
  const extras = getExtraAwards(awards);
  const stored = getStoredMvpAward(awards);

  if (stored?.source === "manual" && stored.players.length) {
    return [
      {
        ...stored,
        id: MVP_AWARD_ID,
        kind: "mvp",
        title: MVP_AWARD_TITLE,
        source: "manual",
      },
      ...extras,
    ];
  }

  const tallies = getComputedMvpTallies(goals, ranking);

  if (!tallies.length) {
    return extras;
  }

  return [
    {
      id: MVP_AWARD_ID,
      kind: "mvp",
      title: MVP_AWARD_TITLE,
      source: "auto",
      players: tallies.map((tally) => ({
        playerId: tally.scorerId,
        playerName: tally.scorerName,
      })),
      createdBy: stored?.createdBy || updatedBy,
      createdAtMs: stored?.createdAtMs || Date.now(),
    },
    ...extras,
  ];
}

async function writeGameResult(
  gameId: string,
  result: Omit<GameResult, "updatedAt">,
) {
  await updateDoc(doc(db, "games", gameId), {
    result: {
      ...result,
      updatedAt: serverTimestamp(),
    },
    updatedAt: serverTimestamp(),
  });
}

function createGuestParticipantId() {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `guest_${id}`;
}

function mapParticipantKind(value: unknown, userId: string): GameParticipantKind {
  if (value === "guest" || value === "user") {
    return value;
  }

  return userId.startsWith("guest_") ? "guest" : "user";
}

function buildResult(
  goals: GameGoal[],
  updatedBy: string,
  extras?: Pick<GameResult, "awards">,
  ranking?: MvpRanking,
): Omit<GameResult, "updatedAt"> {
  const a = goals.filter((goal) => goal.teamId === "a").length;
  const b = goals.filter((goal) => goal.teamId === "b").length;
  const awards = withCurrentAwards(goals, extras?.awards, updatedBy, ranking);
  const result: Omit<GameResult, "updatedAt"> = {
    a,
    b,
    winner: getResultWinner(a, b),
    goals,
    updatedAtMs: Date.now(),
    updatedBy,
  };

  if (awards.length) {
    result.awards = awards;
  }

  return result;
}

async function loadMvpRanking(
  game: Pick<Game, "id" | "status" | "scoringVersion">,
): Promise<MvpRanking> {
  if (!usesPointsMvp(game)) {
    return { byPoints: false, defenderIds: new Set() };
  }

  const snapshot = await getDocs(collection(db, "games", game.id, "participants"));
  const participants = snapshot.docs.map((item) => mapParticipant(item.id, item.data()));
  const profilePositionById = new Map<string, string | undefined>();
  const readsProfile =
    !usesPositionScoring(game) || game.status === "upcoming" || game.status === "draft";

  if (readsProfile) {
    const following = participants.filter(
      (participant) => !participant.positionManual && !isGuestParticipant(participant),
    );
    const profiles = await Promise.all(
      following.map((participant) => getDoc(doc(db, "users", participant.userId))),
    );

    following.forEach((participant, index) => {
      const profile = profiles[index];
      const data = profile.exists() ? profile.data() : undefined;
      const position = data?.position ?? data?.Position;

      profilePositionById.set(
        participant.userId,
        typeof position === "string" ? position : undefined,
      );
    });
  }

  return mvpRankingFor(game, participants, profilePositionById);
}

async function resultFor(
  game: Pick<Game, "id" | "status" | "scoringVersion">,
  goals: GameGoal[],
  updatedBy: string,
  extras?: Pick<GameResult, "awards">,
) {
  return buildResult(goals, updatedBy, extras, await loadMvpRanking(game));
}

export function mapGame(id: string, data: DocumentData): Game {
  const maxPlayers =
    typeof data.maxPlayers === "number" && data.maxPlayers > 0
      ? data.maxPlayers
      : undefined;

  return {
    id,
    title: typeof data.title === "string" && data.title.trim() ? data.title : undefined,
    date: parseDate(data.date),
    startTime: typeof data.startTime === "string" ? data.startTime : "18:00",
    location: typeof data.location === "string" ? data.location : GAME_LOCATIONS[0],
    mapUrl:
      typeof data.mapUrl === "string" ? normalizeGameMapUrl(data.mapUrl) : undefined,
    status: parseStatus(data.status),
    maxPlayers,
    matchDurationMinutes:
      typeof data.matchDurationMinutes === "number" ? data.matchDurationMinutes : 90,
    notes: typeof data.notes === "string" && data.notes.trim() ? data.notes : undefined,
    paymentInfo:
      typeof data.paymentInfo === "string" && data.paymentInfo.trim()
        ? data.paymentInfo
        : undefined,
    paymentVerifierId:
      typeof data.paymentVerifierId === "string" && data.paymentVerifierId
        ? data.paymentVerifierId
        : undefined,
    teamCount: 2,
    teams: mapTeams(data.teams),
    teamBuild: mapTeamBuild(data.teamBuild),
    toss: mapToss(data.toss),
    result: mapResult(data.result),
    startedAt: data.startedAt,
    startedAtMs: typeof data.startedAtMs === "number" ? data.startedAtMs : undefined,
    scoringVersion:
      typeof data.scoringVersion === "number" && Number.isFinite(data.scoringVersion)
        ? data.scoringVersion
        : undefined,
    createdBy: typeof data.createdBy === "string" ? data.createdBy : "",
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export function subscribeToGames(
  onData: (games: Game[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  const gamesQuery = query(collection(db, "games"), orderBy("date", "desc"));

  return onSnapshot(
    gamesQuery,
    (snapshot) => {
      onData(snapshot.docs.map((gameDoc) => mapGame(gameDoc.id, gameDoc.data())));
    },
    (error) => {
      onData([]);
      onError?.(getErrorMessage(error, "Could not load games."));
    },
  );
}

export function subscribeToGame(
  gameId: string,
  onData: (game: Game | null) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, "games", gameId),
    (snapshot) => {
      onData(snapshot.exists() ? mapGame(snapshot.id, snapshot.data()) : null);
    },
    (error) => {
      onData(null);
      onError?.(getErrorMessage(error, "Could not load this game."));
    },
  );
}

export async function getGameById(gameId: string): Promise<Game | null> {
  const snapshot = await getDoc(doc(db, "games", gameId));

  if (!snapshot.exists()) {
    return null;
  }

  return mapGame(snapshot.id, snapshot.data());
}

export async function createGame(
  input: GameInput,
  createdBy: string,
): Promise<Game> {
  const date = bangladeshDateTimeToUtc(input.date, "00:00");
  const docRef = await addDoc(collection(db, "games"), {
    title: input.title?.trim() || "",
    date: Timestamp.fromDate(date),
    startTime: input.startTime,
    location: input.location.trim(),
    mapUrl: normalizeGameMapUrl(input.mapUrl) || "",
    status: "upcoming",
    maxPlayers: input.maxPlayers ? Math.round(input.maxPlayers) : 0,
    matchDurationMinutes: Math.round(input.matchDurationMinutes),
    notes: input.notes?.trim() || "",
    paymentInfo: input.paymentInfo?.trim() || "",
    teamCount: 2,
    scoringVersion: NEW_POINTS_VERSION,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const created = await getDoc(docRef);
  return mapGame(created.id, created.data() ?? {});
}

export async function updateGame(gameId: string, input: GameInput): Promise<void> {
  const date = bangladeshDateTimeToUtc(input.date, "00:00");

  await updateDoc(doc(db, "games", gameId), {
    title: input.title?.trim() || "",
    date: Timestamp.fromDate(date),
    startTime: input.startTime,
    location: input.location.trim(),
    mapUrl: normalizeGameMapUrl(input.mapUrl) || "",
    maxPlayers: input.maxPlayers ? Math.round(input.maxPlayers) : 0,
    matchDurationMinutes: Math.round(input.matchDurationMinutes),
    notes: input.notes?.trim() || "",
    paymentInfo: input.paymentInfo?.trim() || "",
    updatedAt: serverTimestamp(),
  });

  await syncGameStats(gameId);
}

export function mapParticipant(id: string, data: DocumentData): GameParticipant {
  const userId = typeof data.userId === "string" ? data.userId : id;

  return {
    userId,
    kind: mapParticipantKind(data.kind, userId),
    displayName: typeof data.displayName === "string" ? data.displayName : "Player",
    photoURL: typeof data.photoURL === "string" ? data.photoURL : undefined,
    position: typeof data.position === "string" ? data.position : "",
    positionManual: data.positionManual === true ? true : undefined,
    teamId: mapTeamId(data.teamId),
    playedBoth: data.playedBoth === true ? true : undefined,
    joinedBy: typeof data.joinedBy === "string" ? data.joinedBy : "",
    joinedAt: data.joinedAt instanceof Timestamp ? data.joinedAt : undefined,
    transactionId:
      typeof data.transactionId === "string" && data.transactionId.trim()
        ? data.transactionId.trim()
        : undefined,
    paymentStatus:
      data.paymentStatus === "pending" ||
      data.paymentStatus === "paid" ||
      data.paymentStatus === "cancelled"
        ? data.paymentStatus
        : undefined,
    paymentSubmittedAt:
      data.paymentSubmittedAt instanceof Timestamp ? data.paymentSubmittedAt : undefined,
    paid: data.paid === true ? true : undefined,
    paidAt: data.paidAt instanceof Timestamp ? data.paidAt : undefined,
    paidBy: typeof data.paidBy === "string" && data.paidBy ? data.paidBy : undefined,
  };
}

/**
 * Saves each player's profile position onto the match as it leaves `upcoming`.
 * Scoring reads that saved position from then on, so a later profile change
 * cannot move this match's points. Guests and positions staff picked for this
 * match are left alone. The caller commits the batch with the status change.
 */
async function freezeMatchPositions(
  batch: ReturnType<typeof writeBatch>,
  gameId: string,
): Promise<void> {
  const participants = await getDocs(collection(db, "games", gameId, "participants"));
  const following = participants.docs.flatMap((item) => {
    const participant = mapParticipant(item.id, item.data());

    return participant.positionManual || isGuestParticipant(participant)
      ? []
      : [{ ref: item.ref, participant }];
  });
  const profiles = await Promise.all(
    following.map(({ participant }) => getDoc(doc(db, "users", participant.userId))),
  );

  following.forEach(({ ref, participant }, index) => {
    const profile = profiles[index];
    const data = profile.exists() ? profile.data() : undefined;
    const position = parsePosition(data?.position ?? data?.Position);

    // A profile with no position keeps whatever was saved when the player joined.
    if (position && position !== participant.position) {
      batch.update(ref, { position });
    }
  });
}

/**
 * Recomputes what this game contributes to every player's career stats and
 * writes only the difference against what was applied last time.
 *
 * Safe to call repeatedly: running it twice in a row is a no-op, so a double
 * tap on Finish cannot double-count, and it doubles as a repair tool when a
 * post-finish swap, added player, or edited goal changes the outcome.
 *
 * Pass `forceEmpty` to strip the game's contribution entirely (used before
 * deleting a game, while its participants are still readable).
 */
export async function syncGameStats(
  gameId: string,
  options?: { forceEmpty?: boolean },
): Promise<void> {
  const gameRef = doc(db, "games", gameId);
  const gameSnapshot = await getDoc(gameRef);

  if (!gameSnapshot.exists()) {
    return;
  }

  const data = gameSnapshot.data();
  const appliedDoc = data.statsApplied as DocumentData | undefined;
  const applied = parseStatGames(appliedDoc?.players);
  const appliedYear = parseStatsAppliedYear(appliedDoc?.year);
  const game = mapGame(gameSnapshot.id, data);
  const creditYear = bangladeshYear(game.date.toDate());
  const previousYear = appliedYear ?? creditYear;

  let next: Record<string, PlayerGameStat> = {};

  if (!options?.forceEmpty && game.status === "completed") {
    const participants = await getDocs(
      collection(db, "games", gameId, "participants"),
    );

    next = buildGameStatContributions(
      game,
      participants.docs.map((item) => mapParticipant(item.id, item.data())),
    );
  }

  const playerIds = [...new Set([...Object.keys(applied), ...Object.keys(next)])];
  const contributionsChanged = playerIds.some(
    (userId) => !isSamePlayerGameStat(applied[userId], next[userId]),
  );
  // Old completed games have no statsApplied.year until the dashboard rebuild.
  // Writing a yearly delta for those games would invent a partial year bucket.
  const canWriteYear =
    appliedYear != null || Object.keys(applied).length === 0;
  const yearChanged =
    canWriteYear &&
    Object.keys(applied).length > 0 &&
    previousYear !== creditYear;

  if (!contributionsChanged && !yearChanged) {
    return;
  }

  const affected = yearChanged
    ? playerIds
    : playerIds.filter(
        (userId) => !isSamePlayerGameStat(applied[userId], next[userId]),
      );

  const userSnapshots = await Promise.all(
    affected.map((userId) => getDoc(doc(db, "users", userId))),
  );
  const batch = writeBatch(db);

  userSnapshots.forEach((snapshot, index) => {
    if (!snapshot.exists()) {
      return;
    }

    const userId = affected[index];
    const userData = snapshot.data();
    const update: DocumentData = {
      stats: applyStatDelta(
        parseStatTotals(userData.stats),
        applied[userId],
        next[userId],
      ),
      statGames: deleteField(),
      updatedAt: serverTimestamp(),
    };

    if (canWriteYear) {
      update.statsByYear = applyYearStatDelta(
        parseStatsByYear(userData.statsByYear),
        previousYear,
        creditYear,
        applied[userId],
        next[userId],
      );
    }

    batch.update(snapshot.ref, update);
  });

  batch.update(gameRef, {
    statsApplied: canWriteYear
      ? { players: next, year: creditYear, at: serverTimestamp() }
      : { players: next, at: serverTimestamp() },
  });

  await batch.commit();
}

const STAT_WRITE_CHUNK = 400;

/** Rebuilds every player's totals from completed games. Returns games processed. */
export async function syncAllGameStats(
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const [games, users] = await Promise.all([
    getDocs(collection(db, "games")),
    getDocs(collection(db, "users")),
  ]);

  const totalsByUser = new Map<string, PlayerStatTotals>();
  const yearlyByUser = new Map<string, Record<string, PlayerStatTotals>>();
  const appliedByGame = new Map<
    string,
    { players: Record<string, PlayerGameStat>; year: number }
  >();

  let done = 0;

  for (const gameDoc of games.docs) {
    const game = mapGame(gameDoc.id, gameDoc.data());
    const year = bangladeshYear(game.date.toDate());
    let next: Record<string, PlayerGameStat> = {};

    if (game.status === "completed") {
      const participants = await getDocs(
        collection(db, "games", game.id, "participants"),
      );

      next = buildGameStatContributions(
        game,
        participants.docs.map((item) => mapParticipant(item.id, item.data())),
      );

      for (const [userId, stat] of Object.entries(next)) {
        totalsByUser.set(
          userId,
          addStatTotals(
            totalsByUser.get(userId) ?? { ...EMPTY_STAT_TOTALS, awards: {} },
            totalsFromContribution(stat),
          ),
        );
        yearlyByUser.set(
          userId,
          addContributionToYear(yearlyByUser.get(userId) ?? {}, year, stat),
        );
      }
    }

    appliedByGame.set(game.id, { players: next, year });
    done += 1;
    onProgress?.(done, games.size);
  }

  const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  users.docs.forEach((userDoc) => {
    writes.push((batch) => {
      batch.update(userDoc.ref, {
        stats: totalsByUser.get(userDoc.id) ?? { ...EMPTY_STAT_TOTALS, awards: {} },
        statsByYear: yearlyByUser.get(userDoc.id) ?? {},
        statGames: deleteField(),
        updatedAt: serverTimestamp(),
      });
    });
  });

  games.docs.forEach((gameDoc) => {
    const applied = appliedByGame.get(gameDoc.id);

    writes.push((batch) => {
      batch.update(gameDoc.ref, {
        statsApplied: {
          players: applied?.players ?? {},
          year: applied?.year ?? bangladeshYear(),
          at: serverTimestamp(),
        },
      });
    });
  });

  for (let index = 0; index < writes.length; index += STAT_WRITE_CHUNK) {
    const batch = writeBatch(db);
    writes.slice(index, index + STAT_WRITE_CHUNK).forEach((write) => write(batch));
    await batch.commit();
  }

  return games.size;
}

export function subscribeToParticipants(
  gameId: string,
  onData: (participants: GameParticipant[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, "games", gameId, "participants"),
    (snapshot) => {
      const participants = snapshot.docs
        .map((item) => mapParticipant(item.id, item.data()))
        .sort(compareParticipantsByJoinOrder);
      onData(participants);
    },
    (error) => {
      onData([]);
      onError?.(getErrorMessage(error, "Could not load players for this game."));
    },
  );
}

export async function joinGame(
  gameId: string,
  user: UserProfile,
  joinedBy: string,
): Promise<void> {
  const latest = await getDoc(doc(db, "users", user.id));
  const latestData = latest.exists() ? latest.data() : undefined;
  const position =
    parsePosition(latestData?.position ?? latestData?.Position) ||
    user.position ||
    "";

  await setDoc(doc(db, "games", gameId, "participants", user.id), {
    userId: user.id,
    displayName:
      (typeof latestData?.displayName === "string" && latestData.displayName) ||
      user.displayName,
    photoURL:
      (typeof latestData?.photoURL === "string" && latestData.photoURL) ||
      user.photoURL ||
      "",
    position,
    joinedBy,
    joinedAt: serverTimestamp(),
  });

  await syncGameStats(gameId);
  void notifyGameJoined(gameId, user.id);
}

export async function addGuestToGame(
  gameId: string,
  input: {
    displayName: string;
    position?: string;
    teamId?: GameTeamId | null;
    joinedBy: string;
  },
): Promise<string> {
  const displayName = input.displayName.trim();

  if (!displayName) {
    throw new Error("Enter the guest's name.");
  }

  const guestId = createGuestParticipantId();
  const position = parsePosition(input.position) || "";
  const payload: Record<string, unknown> = {
    userId: guestId,
    kind: "guest",
    displayName,
    photoURL: "",
    position,
    joinedBy: input.joinedBy,
    joinedAt: serverTimestamp(),
  };

  if (input.teamId) {
    payload.teamId = input.teamId;
  }

  await setDoc(doc(db, "games", gameId, "participants", guestId), payload);
  await syncGameStats(gameId);
  void notifyGameJoined(gameId, guestId);
  return guestId;
}

export async function updateGuestInGame(
  gameId: string,
  guestId: string,
  input: {
    displayName: string;
    position?: string;
    teamId?: GameTeamId | null;
  },
): Promise<void> {
  const displayName = input.displayName.trim();

  if (!displayName) {
    throw new Error("Enter the guest's name.");
  }

  if (!isGuestParticipantId(guestId)) {
    throw new Error("This player is not a guest.");
  }

  const participantRef = doc(db, "games", gameId, "participants", guestId);
  const snapshot = await getDoc(participantRef);

  if (!snapshot.exists()) {
    throw new Error("This guest could not be found.");
  }

  const current = mapParticipant(snapshot.id, snapshot.data());

  if (!isGuestParticipant(current)) {
    throw new Error("This player is not a guest.");
  }

  const position = parsePosition(input.position) || "";
  const nameChanged = displayName !== current.displayName;
  const updates: Record<string, unknown> = {
    displayName,
    position,
  };
  let teamChanged = false;

  if (input.teamId === "a" || input.teamId === "b") {
    updates.teamId = input.teamId;
    teamChanged = input.teamId !== current.teamId;
  } else if (input.teamId === null && current.teamId) {
    updates.teamId = deleteField();
    teamChanged = true;
  }

  if (teamChanged) {
    updates.playedBoth = deleteField();
  }

  const game = nameChanged ? await getGameById(gameId) : null;
  const goals = game?.result?.goals ?? [];
  const nextGoals = nameChanged
    ? goals.map((goal) => {
        const next = { ...goal };

        if (goal.scorerId === guestId) {
          next.scorerName = displayName;
        }

        if (goal.assistId === guestId) {
          next.assistName = displayName;
        }

        if (goal.ownGoalById === guestId) {
          next.ownGoalByName = displayName;
        }

        return next;
      })
    : goals;

  const batch = writeBatch(db);
  batch.update(participantRef, updates);

  if (game?.result && nameChanged) {
    const result = await resultFor(
      game,
      nextGoals,
      game.result.updatedBy,
      renameResultPlayers(game.result, guestId, displayName),
    );

    batch.update(doc(db, "games", gameId), {
      result: {
        ...result,
        updatedAt: serverTimestamp(),
      },
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  if (teamChanged) {
    await syncGameStats(gameId);
  }
}

export async function leaveGame(
  gameId: string,
  userId: string,
  options?: { bypassLeaveLock?: boolean },
): Promise<void> {
  if (!options?.bypassLeaveLock) {
    const game = await getGameById(gameId);

    if (game && !canPlayerLeaveGame(game)) {
      throw new Error("Could not leave this game.");
    }
  }

  await deleteDoc(doc(db, "games", gameId, "participants", userId));
  await syncGameStats(gameId);
}

/** Staff choose who may verify payments for this game only. */
export async function setGamePaymentVerifier(
  gameId: string,
  verifierId: string,
): Promise<void> {
  await updateDoc(doc(db, "games", gameId), {
    paymentVerifierId: verifierId || deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/** Player submits a bKash transaction ID. Staff still have to mark it paid. */
export async function submitParticipantPayment(
  gameId: string,
  participantId: string,
  transactionId: string,
): Promise<void> {
  const trimmed = transactionId.trim();

  if (trimmed.length < MIN_PAYMENT_TRANSACTION_ID_LENGTH) {
    throw new Error("Enter at least 5 characters of the transaction ID.");
  }

  if (trimmed.length > MAX_PAYMENT_TRANSACTION_ID_LENGTH) {
    throw new Error("That transaction ID is too long.");
  }

  await updateDoc(doc(db, "games", gameId, "participants", participantId), {
    paymentStatus: "pending",
    transactionId: trimmed,
    paymentSubmittedAt: Timestamp.fromMillis(getServerNowMs()),
  });
}

/** Admin or this game's verifier mark a payment paid or cancelled. */
export async function reviewParticipantPayment(
  gameId: string,
  participantId: string,
  status: "paid" | "cancelled",
  reviewedBy: string,
): Promise<void> {
  await updateDoc(doc(db, "games", gameId, "participants", participantId), {
    paymentStatus: status,
    paidAt: Timestamp.fromMillis(getServerNowMs()),
    paidBy: reviewedBy,
  });
}

export async function saveGeneratedTeams(
  gameId: string,
  assignments: Record<string, GameTeamId>,
  generatedBy: string,
  names?: { a: string; b: string },
): Promise<void> {
  const participants = await getDocs(collection(db, "games", gameId, "participants"));
  const batch = writeBatch(db);

  batch.update(doc(db, "games", gameId), {
    teams: {
      a: { name: names?.a?.trim() || DEFAULT_TEAM_NAMES.a },
      b: { name: names?.b?.trim() || DEFAULT_TEAM_NAMES.b },
      generatedAt: serverTimestamp(),
      generatedBy,
    },
    teamBuild: deleteField(),
    updatedAt: serverTimestamp(),
  });

  participants.docs.forEach((participant) => {
    const teamId = assignments[participant.id];
    const playedBoth = participant.data().playedBoth === true;

    if (teamId) {
      batch.update(participant.ref, { teamId, playedBoth: deleteField() });
    } else if (playedBoth) {
      batch.update(participant.ref, { playedBoth: deleteField() });
    }
  });

  await batch.commit();
  await syncGameStats(gameId);
}

export async function renameGameTeam(
  gameId: string,
  teamId: GameTeamId,
  name: string,
): Promise<void> {
  await updateDoc(doc(db, "games", gameId), {
    [`teams.${teamId}.name`]: name.trim() || DEFAULT_TEAM_NAMES[teamId],
    updatedAt: serverTimestamp(),
  });
}

export async function moveParticipantTeam(
  gameId: string,
  userId: string,
  teamId: GameTeamId,
): Promise<void> {
  await updateDoc(doc(db, "games", gameId, "participants", userId), {
    teamId,
    playedBoth: deleteField(),
  });
  await syncGameStats(gameId);
}

/** Staff mark that this player also played the other side. A full move clears it. */
export async function setParticipantPlayedBoth(
  gameId: string,
  userId: string,
  playedBoth: boolean,
): Promise<void> {
  const participantRef = doc(db, "games", gameId, "participants", userId);

  if (playedBoth) {
    const snapshot = await getDoc(participantRef);
    const teamId = snapshot.exists() ? mapTeamId(snapshot.data().teamId) : undefined;

    if (!teamId) {
      throw new Error("Assign this player to a team first.");
    }
  }

  await updateDoc(participantRef, {
    playedBoth: playedBoth ? true : deleteField(),
  });
  await syncGameStats(gameId);
}

/**
 * Staff pick the position a player has in this match. It stops following the
 * profile, and it decides whether their goals and assists score as a defender.
 */
export async function setParticipantMatchPosition(
  gameId: string,
  userId: string,
  position: PlayerPosition,
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("Game not found.");
  }

  if (!canSetMatchPosition(game)) {
    throw new Error("Positions cannot be changed on this match.");
  }

  await updateDoc(doc(db, "games", gameId, "participants", userId), {
    position,
    positionManual: true,
  });
  await syncGameStats(gameId);
}

export async function startTeamBuild(
  gameId: string,
  dealOrder: TeamDealStep[],
  startedBy: string,
): Promise<void> {
  await syncServerClock();
  const startedAtMs = getServerNowMs();

  await updateDoc(doc(db, "games", gameId), {
    teamBuild: {
      startedAt: serverTimestamp(),
      startedAtMs,
      startedBy,
      dealOrder,
    },
    updatedAt: serverTimestamp(),
  });
}

export async function cancelTeamBuild(gameId: string): Promise<void> {
  await updateDoc(doc(db, "games", gameId), {
    teamBuild: deleteField(),
    updatedAt: serverTimestamp(),
  });
}

export async function clearGameTeams(gameId: string): Promise<void> {
  const participants = await getDocs(collection(db, "games", gameId, "participants"));
  const batch = writeBatch(db);

  batch.update(doc(db, "games", gameId), {
    teams: deleteField(),
    teamBuild: deleteField(),
    updatedAt: serverTimestamp(),
  });

  participants.docs.forEach((participant) => {
    batch.update(participant.ref, {
      teamId: deleteField(),
      playedBoth: deleteField(),
    });
  });

  await batch.commit();
  await syncGameStats(gameId);
}

export async function startGameToss(gameId: string, startedBy: string): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("Game not found.");
  }

  if (game.status !== "upcoming") {
    throw new Error("This game cannot be tossed.");
  }

  if (game.toss) {
    return;
  }

  await syncServerClock();

  await updateDoc(doc(db, "games", gameId), {
    toss: {
      winner: Math.random() < 0.5 ? "a" : "b",
      spins: 12 + Math.floor(Math.random() * 4),
      startedAtMs: getServerNowMs(),
      startedBy,
    },
    updatedAt: serverTimestamp(),
  });
}

export async function startGame(gameId: string, updatedBy: string): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("Game not found.");
  }

  if (!isTossLanded(game.toss)) {
    throw new Error("Finish the coin toss before starting the game.");
  }

  const result = await resultFor(
    game,
    game.result?.goals ?? [],
    updatedBy,
    extrasFromResult(game.result),
  );
  await syncServerClock();
  const nowMs = getServerNowMs();
  const scheduledStartMs = getGameStartAt(game).getTime();
  const scheduledEndMs = scheduledStartMs + game.matchDurationMinutes * 60 * 1000;
  // A kick off after the scheduled window records the match that already happened.
  // It does not start a new live clock.
  const startedAtMs = nowMs >= scheduledEndMs ? scheduledStartMs : nowMs;
  const leavingUpcoming = game.status === "upcoming";
  const batch = writeBatch(db);

  if (leavingUpcoming) {
    await freezeMatchPositions(batch, gameId);
  }

  batch.update(doc(db, "games", gameId), {
    status: "active",
    startedAt: serverTimestamp(),
    startedAtMs,
    ...(leavingUpcoming
      ? {
          scoringVersion: Math.max(
            game.scoringVersion ?? POSITION_SCORING_VERSION,
            POSITION_SCORING_VERSION,
          ),
        }
      : {}),
    result: {
      ...result,
      updatedAt: serverTimestamp(),
      updatedAtMs: startedAtMs,
      updatedBy,
    },
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await syncGameStats(gameId);
}

export async function setGamePlayStatus(
  gameId: string,
  status: GamePlayStatus,
  updatedBy: string,
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("Game not found.");
  }

  if (
    game.status !== "active" &&
    game.status !== "completed" &&
    !(game.status === "upcoming" && hasMatchEnded(game))
  ) {
    throw new Error("Only active or completed games can change status.");
  }

  if (game.status === status) {
    return;
  }

  const result = await resultFor(
    game,
    game.result?.goals ?? [],
    updatedBy,
    extrasFromResult(game.result),
  );

  const startedAtMs = getGameStartAt(game).getTime();
  const openingLate =
    status === "active" &&
    game.status === "upcoming" &&
    !(typeof game.startedAtMs === "number" && game.startedAtMs > 0);
  // A match that was already live or finished keeps the rule it started with,
  // so reopening an older match never moves it onto position scoring.
  const leavingUpcoming = game.status === "upcoming";
  const batch = writeBatch(db);

  if (leavingUpcoming) {
    await freezeMatchPositions(batch, gameId);
  }

  batch.update(doc(db, "games", gameId), {
    status,
    ...(openingLate
      ? {
          startedAt: Timestamp.fromMillis(startedAtMs),
          startedAtMs,
        }
      : {}),
    ...(leavingUpcoming
      ? {
          scoringVersion: Math.max(
            game.scoringVersion ?? POSITION_SCORING_VERSION,
            POSITION_SCORING_VERSION,
          ),
        }
      : {}),
    result: {
      ...result,
      updatedAt: serverTimestamp(),
      updatedAtMs: Date.now(),
      updatedBy,
    },
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await syncGameStats(gameId);
}

export async function finishGame(gameId: string, updatedBy: string): Promise<void> {
  await setGamePlayStatus(gameId, "completed", updatedBy);
}

export async function addGameGoal(
  gameId: string,
  input: {
    /** Team the goal counts for; callers pass the opponent for an own goal. */
    teamId: GameTeamId;
    kind?: GameGoalKind;
    scorerId?: string;
    scorerName?: string;
    assistId?: string;
    assistName?: string;
    ownGoalById?: string;
    ownGoalByName?: string;
    createdBy: string;
  },
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (!canRecordGameGoals(game)) {
    throw new Error("This game is not open for scoring.");
  }

  const kind = input.kind ?? "player";

  if (kind === "player" && !input.scorerId) {
    throw new Error("Pick the player who scored.");
  }

  if (input.assistId && input.assistId === input.scorerId) {
    throw new Error("A player cannot assist their own goal.");
  }

  const goal: GameGoal = {
    id: createGoalId(),
    teamId: input.teamId,
    kind,
    createdBy: input.createdBy,
    createdAtMs: Date.now(),
  };

  if (kind === "player" && input.scorerId) {
    goal.scorerId = input.scorerId;
    goal.scorerName = input.scorerName?.trim() || "Player";

    if (input.assistId) {
      goal.assistId = input.assistId;
      goal.assistName = input.assistName?.trim() || "Player";
    }
  }

  if (kind === "own" && input.ownGoalById) {
    goal.ownGoalById = input.ownGoalById;
    goal.ownGoalByName = input.ownGoalByName?.trim() || "Player";
  }

  const goals = [...(game.result?.goals ?? []), goal];
  await writeGameResult(
    gameId,
    await resultFor(game, goals, input.createdBy, extrasFromResult(game.result)),
  );

  await syncGameStats(gameId);
}

export async function removeGameGoal(
  gameId: string,
  goalId: string,
  updatedBy: string,
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  await writeGameResult(
    gameId,
    await resultFor(
      game,
      (game.result?.goals ?? []).filter((goal) => goal.id !== goalId),
      updatedBy,
      extrasFromResult(game.result),
    ),
  );

  await syncGameStats(gameId);
}

function requireAwardPlayers(players: GameAwardPlayer[]) {
  const unique = dedupeAwardPlayers(players);

  if (!unique.length) {
    throw new Error("Pick at least one player.");
  }

  return unique;
}

export async function setGameMvp(
  gameId: string,
  players: GameAwardPlayer[],
  updatedBy: string,
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (game.status === "cancelled") {
    throw new Error("This game is cancelled.");
  }

  const stored = getStoredMvpAward(game.result?.awards);
  const mvpAward: GameAward = {
    id: MVP_AWARD_ID,
    kind: "mvp",
    title: MVP_AWARD_TITLE,
    source: "manual",
    players: requireAwardPlayers(players),
    createdBy: stored?.createdBy || updatedBy,
    createdAtMs: stored?.createdAtMs || Date.now(),
  };

  await writeGameResult(
    gameId,
    await resultFor(game, game.result?.goals ?? [], updatedBy, {
      awards: [mvpAward, ...getExtraAwards(game.result?.awards)],
    }),
  );
  await syncGameStats(gameId);
}

export async function clearGameMvp(gameId: string, updatedBy: string): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (game.status === "cancelled") {
    throw new Error("This game is cancelled.");
  }

  await writeGameResult(
    gameId,
    await resultFor(game, game.result?.goals ?? [], updatedBy, {
      awards: getExtraAwards(game.result?.awards),
    }),
  );
  await syncGameStats(gameId);
}

export async function addGameAward(
  gameId: string,
  input: {
    title: string;
    players: GameAwardPlayer[];
    createdBy: string;
  },
): Promise<void> {
  const title = input.title.trim();

  if (!title) {
    throw new Error("Enter an award title.");
  }

  if (title.toLowerCase() === "mvp") {
    throw new Error("Use Edit MVP for the match MVP.");
  }

  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (game.status === "cancelled") {
    throw new Error("This game is cancelled.");
  }

  const award: GameAward = {
    id: createAwardId(),
    kind: "custom",
    title,
    source: "manual",
    players: requireAwardPlayers(input.players),
    createdBy: input.createdBy,
    createdAtMs: Date.now(),
  };

  await writeGameResult(
    gameId,
    await resultFor(game, game.result?.goals ?? [], input.createdBy, {
      awards: [...(game.result?.awards ?? []), award],
    }),
  );
  await syncGameStats(gameId);
}

export async function updateGameAward(
  gameId: string,
  awardId: string,
  input: {
    title: string;
    players: GameAwardPlayer[];
    updatedBy: string;
  },
): Promise<void> {
  const title = input.title.trim();

  if (!title) {
    throw new Error("Enter an award title.");
  }

  if (title.toLowerCase() === "mvp") {
    throw new Error("Use Edit MVP for the match MVP.");
  }

  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (game.status === "cancelled") {
    throw new Error("This game is cancelled.");
  }

  const awards = game.result?.awards ?? [];
  const index = awards.findIndex((award) => award.id === awardId);

  if (index < 0) {
    throw new Error("This award could not be found.");
  }

  if (isMvpAward(awards[index])) {
    throw new Error("Use Edit MVP for the match MVP.");
  }

  const nextAwards = [...awards];
  nextAwards[index] = {
    ...awards[index],
    kind: "custom",
    title,
    source: "manual",
    players: requireAwardPlayers(input.players),
  };

  await writeGameResult(
    gameId,
    await resultFor(game, game.result?.goals ?? [], input.updatedBy, {
      awards: nextAwards,
    }),
  );
  await syncGameStats(gameId);
}

export async function removeGameAward(
  gameId: string,
  awardId: string,
  updatedBy: string,
): Promise<void> {
  const game = await getGameById(gameId);

  if (!game) {
    throw new Error("This game could not be found.");
  }

  if (game.status === "cancelled") {
    throw new Error("This game is cancelled.");
  }

  const current = (game.result?.awards ?? []).find((award) => award.id === awardId);

  if (current && isMvpAward(current)) {
    throw new Error("Use auto ranking to clear the MVP.");
  }

  await writeGameResult(
    gameId,
    await resultFor(game, game.result?.goals ?? [], updatedBy, {
      awards: (game.result?.awards ?? []).filter((award) => award.id !== awardId),
    }),
  );
  await syncGameStats(gameId);
}

export async function deleteGame(gameId: string): Promise<void> {
  await syncGameStats(gameId, { forceEmpty: true });

  const participants = await getDocs(collection(db, "games", gameId, "participants"));
  const batch = writeBatch(db);

  participants.docs.forEach((participant) => {
    batch.delete(participant.ref);
  });
  batch.delete(doc(db, "games", gameId));

  await batch.commit();
}

export { getErrorMessage };
