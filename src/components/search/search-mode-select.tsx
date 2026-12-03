"use client";

import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_SEARCH_MODE,
  VOCAB_SEARCH_MODES,
  type SearchMode,
} from "@/lib/search/mode";
import { cn } from "@/lib/utils";

type SearchModeSelectProps = {
  value: SearchMode;
  onChange: (mode: SearchMode) => void;
  className?: string;
};

/** Compact mode picker for vocabulary search only. */
export function SearchModeSelect({
  value,
  onChange,
  className,
}: SearchModeSelectProps) {
  const t = useTranslations("search.modes");
  const activeValue = VOCAB_SEARCH_MODES.includes(value)
    ? value
    : DEFAULT_SEARCH_MODE;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        aria-label={t("label")}
        title={t(`${activeValue}Hint`)}
        className={cn(
          "inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-transparent px-2 text-[0.6875rem] font-bold tracking-wide outline-none transition-[color,background-color,border-color]",
          "text-primary hover:border-primary/30 hover:bg-[color-mix(in_oklab,var(--primary)_14%,transparent)]",
          "focus-visible:ring-2 focus-visible:ring-ring/50",
          "data-popup-open:border-primary/40 data-popup-open:bg-[color-mix(in_oklab,var(--primary)_18%,transparent)]",
          className,
        )}
      >
        <span>{t(activeValue)}</span>
        <ChevronDown className="size-3 text-primary/80" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-[13rem] border-page-accent-border p-1.5"
      >
        {VOCAB_SEARCH_MODES.map((mode) => {
          const active = activeValue === mode;
          return (
            <DropdownMenuItem
              key={mode}
              onClick={() => onChange(mode)}
              className={cn(
                "group flex cursor-pointer items-start gap-2.5 rounded-md border border-transparent px-2.5 py-2 !bg-transparent !bg-none shadow-none",
                "focus:!bg-[color-mix(in_oklab,var(--primary)_12%,transparent)]",
                "data-highlighted:!bg-[color-mix(in_oklab,var(--primary)_12%,transparent)]",
                "focus:!text-ink data-highlighted:!text-ink",
                active &&
                  "!border-[color-mix(in_oklab,var(--primary)_42%,transparent)] !bg-[color-mix(in_oklab,var(--primary)_18%,transparent)] shadow-[inset_2.5px_0_0_var(--primary)]",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-transparent",
                )}
                aria-hidden
              >
                <Check className="size-2.5" strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span
                  className={cn(
                    "block text-sm font-bold leading-tight",
                    active ? "text-primary" : "text-ink",
                  )}
                >
                  {t(mode)}
                </span>
                <span className="mt-0.5 block text-[0.7rem] font-medium leading-snug text-muted-foreground">
                  {t(`${mode}Hint`)}
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
