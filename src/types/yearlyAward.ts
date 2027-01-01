import type { Timestamp } from "firebase/firestore";

export const YEARLY_AWARD_CATEGORY_IDS = [
  "playerOfTheYear",
  "goldenBoot",
  "goldenBall",
  "goalkeeperOfTheYear",
  "defenderOfTheYear",
  "midfielderOfTheYear",
  "forwardOfTheYear",
  "mostMvp",
  "winningMachine",
  "clinicalFinisher",
  "bestVii",
] as const;

export type YearlyAwardCategoryId = (typeof YEARLY_AWARD_CATEGORY_IDS)[number];

export type YearlyAwardPlace = {
  playerId: string;
  playerName: string;
  photoURL?: string;
};

export type YearlyAwardSlot = YearlyAwardPlace | null;

export type YearlyAwardCategory = {
  id: YearlyAwardCategoryId;
  title: string;
  places: YearlyAwardSlot[];
};

export type YearlyAwardsStatus = "draft" | "published";

export type YearlyAwardsDoc = {
  year: number;
  status: YearlyAwardsStatus;
  categories: YearlyAwardCategory[];
  publishedAt?: Timestamp;
  publishedBy?: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
};

export const YEARLY_AWARD_TITLES: Record<YearlyAwardCategoryId, string> = {
  playerOfTheYear: "Player of the Year",
  goldenBoot: "Golden Boot",
  goldenBall: "Golden Ball",
  goalkeeperOfTheYear: "Goalkeeper of the Year",
  defenderOfTheYear: "Defender of the Year",
  midfielderOfTheYear: "Midfielder of the Year",
  forwardOfTheYear: "Forward of the Year",
  mostMvp: "Most MVP Winner",
  winningMachine: "Winning Machine",
  clinicalFinisher: "Most Clinical Finisher",
  bestVii: "Team of the Year",
};

export const PODIUM_CATEGORY_IDS = YEARLY_AWARD_CATEGORY_IDS.filter(
  (id) => id !== "bestVii",
);
