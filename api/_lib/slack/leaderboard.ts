import { googleJson, googleProjectId, numberField } from "../fcm-http";
import {
  defaultLeaderboardYear,
  leaderboardMessage,
  type LeaderboardPlayer,
} from "./leaderboard-rank";

const PAGE_SIZE = 300;

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

type UserDocument = {
  fields?: Record<string, FirestoreValue>;
};

function statNumber(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
) {
  const value = fields?.[key];

  return numberField(value ? { value } : undefined, "value");
}

function awardTotal(value: FirestoreValue | undefined) {
  const fields = value?.mapValue?.fields;

  if (!fields) {
    return 0;
  }

  return Object.values(fields).reduce((sum, entry) => sum + Math.max(0, statNumber({ entry }, "entry")), 0);
}

/** A defender goal is 4 and a defender assist is 2, so each adds 10 and 3 tenths. */
function careerPoints(
  goals: number,
  assists: number,
  defenderGoals: number,
  defenderAssists: number,
  awards: number,
  winBonus = 0,
  participation = 0,
  winnerBonus = 0,
  goalkeeperCleanSheets = 0,
  defenderCleanSheets = 0,
) {
  return (
    (goals * 30 +
      assists * 17 +
      defenderGoals * 10 +
      defenderAssists * 3 +
      awards * 20 +
      winBonus * 5 +
      participation * 5 +
      winnerBonus * 10 +
      goalkeeperCleanSheets * 60 +
      defenderCleanSheets * 20) /
    10
  );
}

function currentBangladeshYear() {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
    }).format(new Date()),
  );
}

function playerFromDocument(
  document: UserDocument,
  year: number,
): LeaderboardPlayer {
  const stats =
    document.fields?.statsByYear?.mapValue?.fields?.[String(year)]?.mapValue
      ?.fields;
  const goals = statNumber(stats, "goals");
  const assists = statNumber(stats, "assists");
  const awards = awardTotal(stats?.awards);
  const points =
    stats && "points" in stats
      ? statNumber(stats, "points")
      : careerPoints(
          goals,
          assists,
          statNumber(stats, "defenderGoals"),
          statNumber(stats, "defenderAssists"),
          awards,
          statNumber(stats, "winBonus"),
          statNumber(stats, "participation"),
          statNumber(stats, "winnerBonus"),
          statNumber(stats, "goalkeeperCleanSheets"),
          statNumber(stats, "defenderCleanSheets"),
        );

  return {
    displayName: document.fields?.displayName?.stringValue?.trim() || "Player",
    position: document.fields?.position?.stringValue?.trim() || "",
    games: statNumber(stats, "games"),
    goals,
    assists,
    wins: statNumber(stats, "wins"),
    awards,
    points,
  };
}

function yearsWithFinishedGames(document: UserDocument) {
  const years = document.fields?.statsByYear?.mapValue?.fields;
  const found: number[] = [];

  if (!years) {
    return found;
  }

  for (const [key, value] of Object.entries(years)) {
    const year = Number(key);
    const games = statNumber(value.mapValue?.fields, "games");

    if (Number.isInteger(year) && games > 0) {
      found.push(year);
    }
  }

  return found;
}

async function listUserDocuments(projectId: string) {
  const documents: UserDocument[] = [];
  let pageToken = "";
  let pages = 0;

  do {
    pages += 1;
    const params = new URLSearchParams();
    params.set("pageSize", String(PAGE_SIZE));

    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const page = await googleJson<{ documents?: UserDocument[]; nextPageToken?: string }>(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users?${params}`,
    );

    if (!page.ok) {
      throw new Error("Could not load the leaderboard");
    }

    documents.push(...(page.data.documents ?? []));
    pageToken = page.data.nextPageToken ?? "";
  } while (pageToken && pages < 10);

  return documents;
}

let cached:
  | {
      year: number;
      expiresAt: number;
      body: ReturnType<typeof leaderboardMessage>;
    }
  | undefined;

export async function slackLeaderboardMessage() {
  const currentYear = currentBangladeshYear();

  if (cached && cached.year === currentYear && cached.expiresAt > Date.now()) {
    return cached.body;
  }

  const documents = await listUserDocuments(await googleProjectId());
  const year = defaultLeaderboardYear(
    documents.flatMap((document) => yearsWithFinishedGames(document)),
    currentYear,
  );
  const players = documents.map((document) => playerFromDocument(document, year));
  const body = leaderboardMessage(players, year);
  cached = { year: currentYear, expiresAt: Date.now() + 60_000, body };

  return body;
}
