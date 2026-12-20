"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { buildPageList } from "@/lib/vocabulary/display";
import type {
  ExerciseReviewFilter,
  ReviewPagination,
} from "@/lib/exercises/set-review";
import { cn } from "@/lib/utils";

type ReviewStats = {
  all: number;
  needsReview: number;
  correct: number;
};

type ExerciseReviewPaginationProps = {
  pagination: ReviewPagination;
  onPageChange: (page: number) => void;
  className?: string;
};

export function ExerciseReviewPagination({
  pagination,
  onPageChange,
  className,
}: ExerciseReviewPaginationProps) {
  const tVocab = useTranslations("vocabulary");
  const { page, pageCount, from, to, total } = pagination;
  if (pageCount <= 1) return null;

  const currentOneBased = page + 1;
  const pageItems = buildPageList(currentOneBased, pageCount);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5",
        className,
      )}
    >
      <p className="font-mono text-xs tabular-nums text-muted-foreground">
        {from}–{to} / {total}
      </p>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2"
          onClick={() => onPageChange(Math.max(0, page - 1))}
          disabled={page <= 0}
          aria-label={tVocab("previousPage")}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="px-2 font-mono text-xs tabular-nums text-muted-foreground sm:hidden">
          {currentOneBased} / {pageCount}
        </span>
        <div className="hidden items-center gap-1 sm:flex">
          {pageItems.map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1 text-xs text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === currentOneBased ? "default" : "outline"}
                size="sm"
                className={cn(
                  "h-8 min-w-8 px-2 font-mono text-xs tabular-nums",
                  item === currentOneBased &&
                    "pointer-events-none bg-(--exercise-accent) text-background",
                )}
                onClick={() => onPageChange(item - 1)}
                aria-label={tVocab("goToPage", { page: item })}
                aria-current={item === currentOneBased ? "page" : undefined}
              >
                {item}
              </Button>
            ),
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2"
          onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
          disabled={page >= pageCount - 1}
          aria-label={tVocab("nextPage")}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

type ExerciseReviewToolbarProps = {
  anchorId: string;
  filter: ExerciseReviewFilter;
  onFilterChange: (filter: ExerciseReviewFilter) => void;
  stats: ReviewStats;
  pagination: ReviewPagination;
  onPageChange: (page: number) => void;
};

export function ExerciseReviewToolbar({
  anchorId,
  filter,
  onFilterChange,
  stats,
  pagination,
  onPageChange,
}: ExerciseReviewToolbarProps) {
  const t = useTranslations("exercises.session.review");
  const showFilters = stats.all > 1 && (stats.needsReview > 0 || stats.correct > 0);
  const showPagination = pagination.pageCount > 1;

  if (!showFilters && !showPagination) {
    return <div id={anchorId} className="scroll-mt-24" />;
  }

  const filterOptions: Array<{
    id: ExerciseReviewFilter;
    label: string;
    disabled?: boolean;
  }> = [
    { id: "all", label: t("filter.all", { count: stats.all }) },
    {
      id: "needs_review",
      label: t("filter.needs_review", { count: stats.needsReview }),
      disabled: stats.needsReview === 0,
    },
    {
      id: "correct",
      label: t("filter.correct", { count: stats.correct }),
      disabled: stats.correct === 0,
    },
  ];

  return (
    <div
      id={anchorId}
      className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3"
    >
      {showFilters ? (
        <div
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-hairline-cloud/80 bg-surface-elevated/45 p-1"
          role="group"
          aria-label={t("filtersLabel")}
        >
          {filterOptions.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={option.disabled}
                aria-pressed={active}
                onClick={() => onFilterChange(option.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                  active
                    ? "bg-card text-ink shadow-xs ring-1 ring-(--exercise-accent)/40"
                    : "text-muted-foreground hover:bg-surface/60 hover:text-ink",
                  option.disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {showPagination ? (
        <ExerciseReviewPagination
          pagination={pagination}
          onPageChange={onPageChange}
          className="ml-auto"
        />
      ) : null}
    </div>
  );
}
