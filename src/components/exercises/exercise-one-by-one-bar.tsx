"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ExerciseProgressHeader } from "@/components/exercises/exercise-progress-header";

type ExerciseOneByOneBarProps = {
  checked: boolean;
  isLast: boolean;
  canCheck: boolean;
  submitting?: boolean;
  progressCurrent: number;
  progressTotal: number;
  onCheck: () => void;
  onNext: () => void;
  onViewResults: () => void;
  /**
   * Endless run: questions keep coming in batches until the learner stops.
   * Progress is shown for the current batch only and a Finish button is added.
   */
  endless?: {
    answeredCount: number;
    canFinish: boolean;
    onFinish: () => void;
  };
  /** Picking an answer grades it immediately, so there is no Check button. */
  autoCheck?: boolean;
  /** Render inside a rounded question card instead of docking to the studio shell. */
  embedded?: boolean;
};

export function ExerciseOneByOneBar({
  checked,
  isLast,
  canCheck,
  submitting = false,
  progressCurrent,
  progressTotal,
  onCheck,
  onNext,
  onViewResults,
  endless,
  autoCheck = false,
  embedded = false,
}: ExerciseOneByOneBarProps) {
  const t = useTranslations("exercises.session");
  const showViewResults = checked && isLast && !endless;

  const content = (
    <div className="flex w-full flex-col gap-2">
      {endless ? null : (
        <ExerciseProgressHeader
          current={progressCurrent}
          total={progressTotal}
          progressLabel={t("questionProgress", {
            current: progressCurrent,
            total: progressTotal,
          })}
        />
      )}
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {endless ? (
          <p className="text-xs tabular-nums text-muted-foreground sm:mr-auto sm:text-sm">
            {t("endlessAnswered", { count: endless.answeredCount })}
          </p>
        ) : null}
        {endless ? (
          <Button
            type="button"
            variant="outline"
            onClick={endless.onFinish}
            disabled={!endless.canFinish || submitting}
            className="h-11 w-full sm:h-9 sm:w-auto"
          >
            {t("finishRun")}
          </Button>
        ) : null}
        {!checked ? (
          autoCheck ? null : (
            <Button
              type="button"
              onClick={onCheck}
              disabled={!canCheck || submitting}
              className="h-11 w-full bg-(--exercise-accent) text-background hover:opacity-90 sm:h-9 sm:w-auto"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {t("submitting")}
                </>
              ) : (
                t("checkAnswer")
              )}
            </Button>
          )
        ) : showViewResults ? (
          <Button
            type="button"
            onClick={onViewResults}
            className="h-11 w-full bg-(--exercise-accent) text-background hover:opacity-90 sm:h-9 sm:w-auto"
          >
            {t("viewResults")}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={onNext}
            className="h-11 w-full bg-(--exercise-accent) text-background hover:opacity-90 sm:h-9 sm:w-auto"
          >
            {t("nextQuestion")}
          </Button>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="mt-auto rounded-b-xl border-t border-hairline-cloud bg-surface-elevated px-4 py-3 sm:rounded-b-2xl sm:px-5">
        {content}
      </div>
    );
  }

  return (
    <div
      data-exercise-bottom-bar=""
      data-scroll-top-clearance=""
      style={{
        marginInline: "calc(-1 * var(--studio-main-pad, 1rem))",
        marginBottom: "calc(-1 * var(--studio-main-pb, 1.5rem))",
      }}
      className={[
        "sticky bottom-0 z-20 mt-auto overflow-hidden",
        "rounded-b-[var(--radius-lg)]",
        "border-t border-hairline-cloud",
        "bg-[color-mix(in_oklab,var(--exercise-accent-soft)_42%,var(--surface-elevated))]",
        "px-[var(--studio-main-pad,1rem)] py-3",
        "backdrop-blur-sm supports-backdrop-filter:bg-[color-mix(in_oklab,var(--exercise-accent-soft)_32%,var(--surface-elevated)_88%)]",
      ].join(" ")}
    >
      {content}
    </div>
  );
}
