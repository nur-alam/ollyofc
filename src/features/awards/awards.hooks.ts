import { useEffect, useState } from "react";

import {
  subscribeToPublishedYearlyAwards,
  subscribeToYearlyAwards,
} from "@/features/awards/yearlyAwards.service";
import type { YearlyAwardsDoc } from "@/types/yearlyAward";

export function useYearlyAwards(year: number) {
  const [awards, setAwards] = useState<YearlyAwardsDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setLoading(true);

    return subscribeToYearlyAwards(
      year,
      (next) => {
        setAwards(next);
        setLoading(false);
        setErrorMessage("");
      },
      (message) => {
        setAwards(null);
        setLoading(false);
        setErrorMessage(message);
      },
    );
  }, [year]);

  return { awards, loading, errorMessage };
}

export function usePublishedYearlyAwards() {
  const [awards, setAwards] = useState<YearlyAwardsDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setLoading(true);

    return subscribeToPublishedYearlyAwards(
      (next) => {
        setAwards(next);
        setLoading(false);
        setErrorMessage("");
      },
      (message) => {
        setAwards([]);
        setLoading(false);
        setErrorMessage(message);
      },
    );
  }, []);

  return { awards, loading, errorMessage };
}
