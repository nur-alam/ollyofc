import { useState } from "react";
import { Loader2Icon, MoreHorizontalIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const itemClass =
  "flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50";

export function YearlyAwardsActionsMenu({
  disabled,
  saving,
  onSaveDraft,
  onPublish,
}: {
  disabled: boolean;
  saving: boolean;
  onSaveDraft: () => void;
  onPublish: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={120}
        closeDelay={180}
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label="Award actions"
          />
        }
      >
        {saving ? (
          <Loader2Icon className="animate-spin" />
        ) : (
          <MoreHorizontalIcon />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 gap-1 p-1">
        <button
          type="button"
          className={itemClass}
          disabled={disabled}
          onClick={() => {
            setOpen(false);
            onSaveDraft();
          }}
        >
          Save draft
        </button>
        <button
          type="button"
          className={itemClass}
          disabled={disabled}
          onClick={() => {
            setOpen(false);
            onPublish();
          }}
        >
          Publish award
        </button>
      </PopoverContent>
    </Popover>
  );
}
