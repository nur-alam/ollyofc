import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { XIcon } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { YearlyAwardsBoard } from "@/features/awards/components/YearlyAwardsBoard";
import { usePublishedYearlyAwards } from "@/features/awards/awards.hooks";
import {
  bangladeshDaysBetween,
  isHomeAwardsWindow,
} from "@/features/awards/yearlyAwards";
import { bangladeshTodayYmd } from "@/lib/timezone";
import { cn } from "@/lib/utils";

export function HomeAwardsModal() {
  const { awards } = usePublishedYearlyAwards();
  const latest = awards[0];
  const publishedAt = latest?.publishedAt?.toDate();
  const inWindow = isHomeAwardsWindow(publishedAt, new Date(), (from, to) =>
    bangladeshDaysBetween(from, to, bangladeshTodayYmd),
  );
  const [open, setOpen] = useState(true);
  const visible = Boolean(latest && inWindow && open);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible]);

  if (!latest || !visible) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-awards-modal-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div>
            <h2
              id="home-awards-modal-title"
              className="text-lg font-semibold tracking-tight"
            >
              {latest.year} awards
            </h2>
            <p className="text-sm text-muted-foreground">
              The annual awards are live.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/awards"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "no-underline",
              )}
            >
              All awards
            </Link>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              <XIcon />
              <span className="sr-only">Close awards announcement</span>
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <YearlyAwardsBoard
            year={latest.year}
            categories={latest.categories}
          />
        </div>
      </div>
    </div>
  );
}
