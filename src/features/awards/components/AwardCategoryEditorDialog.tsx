import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { awardSlots, placeLabel } from "@/features/awards/yearlyAwards";
import type { UserProfile } from "@/types/user";
import type {
  YearlyAwardCategory,
  YearlyAwardPlace,
  YearlyAwardSlot,
} from "@/types/yearlyAward";

function slotCount(category: YearlyAwardCategory) {
  return category.id === "bestVii" ? 7 : 3;
}

function placeFromUser(user: UserProfile): YearlyAwardPlace {
  const place: YearlyAwardPlace = {
    playerId: user.id,
    playerName: user.displayName,
  };

  if (user.photoURL) {
    place.photoURL = user.photoURL;
  }

  return place;
}

export function AwardCategoryEditorDialog({
  category,
  users,
  onChange,
  onClose,
}: {
  category: YearlyAwardCategory;
  users: UserProfile[];
  onChange: (category: YearlyAwardCategory) => void;
  onClose: () => void;
}) {
  const squad = [...users].sort((left, right) =>
    left.displayName.localeCompare(right.displayName),
  );

  function setPlace(index: number, playerId: string) {
    const user = squad.find((item) => item.id === playerId);
    const places: YearlyAwardSlot[] = awardSlots(
      category.places,
      slotCount(category),
    );

    if (!user) {
      return;
    }

    places[index] = placeFromUser(user);
    onChange({ ...category, places });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="award-category-editor-title"
        className="flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border bg-background p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="award-category-editor-title" className="text-lg font-semibold">
          Edit {category.title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Change any place for this award. Save draft or publish from the menu
          beside the year picker.
        </p>
        <div className="mt-4 grid min-h-0 flex-1 gap-3 overflow-y-auto">
          {Array.from({ length: slotCount(category) }, (_, index) => {
            const place = category.places[index];
            const selectedName =
              squad.find((user) => user.id === place?.playerId)?.displayName ??
              place?.playerName;

            return (
              <label key={`${category.id}-${index}`} className="grid gap-1">
                <span className="text-xs text-muted-foreground">
                  {category.id === "bestVii"
                    ? `Player ${index + 1}`
                    : placeLabel(index)}
                </span>
                <Select
                  value={place?.playerId ?? ""}
                  onValueChange={(value) => {
                    if (value) {
                      setPlace(index, value);
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose player">
                      {selectedName || undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {squad.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            );
          })}
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
