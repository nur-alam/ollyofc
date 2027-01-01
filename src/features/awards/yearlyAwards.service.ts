import { FirebaseError } from "firebase/app";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";

import {
  awardSlots,
  yearlyAwardsStatusForSave,
} from "@/features/awards/yearlyAwards";
import { db } from "@/lib/firebase";
import {
  YEARLY_AWARD_CATEGORY_IDS,
  YEARLY_AWARD_TITLES,
  type YearlyAwardCategory,
  type YearlyAwardCategoryId,
  type YearlyAwardPlace,
  type YearlyAwardSlot,
  type YearlyAwardsDoc,
  type YearlyAwardsStatus,
} from "@/types/yearlyAward";

function parsePlace(value: unknown): YearlyAwardPlace | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as Record<string, unknown>;

  if (typeof data.playerId !== "string" || typeof data.playerName !== "string") {
    return null;
  }

  const place: YearlyAwardPlace = {
    playerId: data.playerId,
    playerName: data.playerName,
  };

  if (typeof data.photoURL === "string" && data.photoURL) {
    place.photoURL = data.photoURL;
  }

  return place;
}

function parseCategory(value: unknown): YearlyAwardCategory | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const data = value as Record<string, unknown>;
  const id = data.id;

  if (
    typeof id !== "string" ||
    !YEARLY_AWARD_CATEGORY_IDS.includes(id as YearlyAwardCategoryId)
  ) {
    return null;
  }

  const places: YearlyAwardSlot[] = Array.isArray(data.places)
    ? data.places.map((item) => parsePlace(item))
    : [];

  return {
    id: id as YearlyAwardCategoryId,
    title:
      typeof data.title === "string" && data.title
        ? data.title
        : YEARLY_AWARD_TITLES[id as YearlyAwardCategoryId],
    places,
  };
}

export function parseYearlyAwardsDoc(
  year: number,
  data: DocumentData | undefined,
): YearlyAwardsDoc | null {
  if (!data) {
    return null;
  }

  const status: YearlyAwardsStatus =
    data.status === "published" ? "published" : "draft";
  const categories = Array.isArray(data.categories)
    ? data.categories.flatMap((item) => {
        const category = parseCategory(item);
        return category ? [category] : [];
      })
    : [];

  return {
    year: typeof data.year === "number" ? data.year : year,
    status,
    categories,
    publishedAt: data.publishedAt,
    publishedBy:
      typeof data.publishedBy === "string" ? data.publishedBy : undefined,
    updatedAt: data.updatedAt,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
  };
}

export function subscribeToYearlyAwards(
  year: number,
  onData: (doc: YearlyAwardsDoc | null) => void,
  onError: (message: string) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, "yearlyAwards", String(year)),
    (snapshot) => {
      onData(
        snapshot.exists()
          ? parseYearlyAwardsDoc(year, snapshot.data())
          : null,
      );
    },
    (error) => {
      if (error instanceof FirebaseError && error.code === "permission-denied") {
        onData(null);
        return;
      }

      onError(error.message);
    },
  );
}

export function subscribeToPublishedYearlyAwards(
  onData: (docs: YearlyAwardsDoc[]) => void,
  onError: (message: string) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "yearlyAwards"), where("status", "==", "published")),
    (snapshot) => {
      const docs = snapshot.docs.flatMap((item) => {
        const parsed = parseYearlyAwardsDoc(Number(item.id), item.data());
        return parsed ? [parsed] : [];
      });
      docs.sort((left, right) => right.year - left.year);
      onData(docs);
    },
    (error) => {
      onError(error.message);
    },
  );
}

export async function saveYearlyAwards(input: {
  year: number;
  categories: YearlyAwardCategory[];
  adminId: string;
  publish: boolean;
}) {
  const ref = doc(db, "yearlyAwards", String(input.year));
  const existing = await getDoc(ref);
  const payload: Record<string, unknown> = {
    year: input.year,
    status: yearlyAwardsStatusForSave(input.publish),
    categories: input.categories.map((category) => ({
      ...category,
      places: awardSlots(
        category.places,
        category.id === "bestVii" ? 7 : 3,
      ),
    })),
    updatedAt: serverTimestamp(),
    updatedBy: input.adminId,
  };

  if (input.publish) {
    payload.publishedAt = serverTimestamp();
    payload.publishedBy = input.adminId;
  } else if (existing.exists()) {
    const current = existing.data();
    if (current.publishedAt) {
      payload.publishedAt = current.publishedAt;
    }
    if (typeof current.publishedBy === "string") {
      payload.publishedBy = current.publishedBy;
    }
  }

  await setDoc(ref, payload, { merge: true });
}
