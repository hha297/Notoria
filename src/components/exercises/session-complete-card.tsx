"use client";

import type { ReactNode } from "react";
import {
  CheckCircle2,
  CircleHelp,
  Focus,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { QuotaLockButton } from "@/components/billing/quota-lock-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SessionCompleteCardProps = {
  title: string;
  scoreLabel?: string;
  questions?: number;
  correct?: number;
  incorrect?: number;
  unanswered?: number;
  tryAgainLabel: string;
  onTryAgain: () => void;
  onViewWrong?: () => void;
  onRetryIncorrect?: () => void;
  onRetryUnanswered?: () => void;
  /** Kept for callers; back link is hidden for now. */
  backHref?: string;
  extraAction?: {
    label: string;
    onClick: () => void;
    loading?: boolean;
    disabled?: boolean;
    locked?: boolean;
    lockMessage?: string;
  };
};

type ResultMood = "perfect" | "strong" | "mixed" | "unanswered";

function resolveMood(input: {
  questions: number;
  correct: number;
  incorrect: number;
  unanswered: number;
}): ResultMood {
  const { questions, correct, incorrect, unanswered } = input;
  if (questions > 0 && incorrect + unanswered === 0) return "perfect";
  if (unanswered > correct && unanswered >= incorrect) return "unanswered";
  if (questions > 0 && correct / questions >= 0.7) return "strong";
  return "mixed";
}

const MOOD_WASH: Record<ResultMood, string> = {
  perfect:
    "bg-[radial-gradient(ellipse_at_88%_0%,color-mix(in_oklab,var(--success)_18%,transparent),transparent_58%),radial-gradient(ellipse_at_12%_100%,color-mix(in_oklab,var(--exercise-accent)_10%,transparent),transparent_55%)]",
  strong:
    "bg-[radial-gradient(ellipse_at_88%_0%,color-mix(in_oklab,var(--success)_15%,transparent),transparent_58%),radial-gradient(ellipse_at_12%_100%,color-mix(in_oklab,var(--exercise-accent)_11%,transparent),transparent_55%)]",
  mixed:
    "bg-[radial-gradient(ellipse_at_88%_0%,color-mix(in_oklab,var(--exercise-accent)_16%,transparent),transparent_58%),radial-gradient(ellipse_at_12%_100%,color-mix(in_oklab,var(--warning)_8%,transparent),transparent_55%)]",
  unanswered:
    "bg-[radial-gradient(ellipse_at_88%_0%,color-mix(in_oklab,var(--warning)_15%,transparent),transparent_58%),radial-gradient(ellipse_at_12%_100%,color-mix(in_oklab,var(--exercise-accent)_9%,transparent),transparent_55%)]",
};

const MOOD_TOP_BAR: Record<ResultMood, string> = {
  perfect: "from-success/80 via-success/40 to-transparent",
  strong: "from-success/75 via-(--exercise-accent)/40 to-transparent",
  mixed: "from-(--exercise-accent)/80 via-warning/35 to-transparent",
  unanswered: "from-warning/80 via-(--exercise-accent)/35 to-transparent",
};

const MOOD_BADGE: Record<ResultMood, string> = {
  perfect:
    "border-success-border/45 bg-success-muted/55 text-success dark:bg-success-muted/35",
  strong:
    "border-success-border/40 bg-[color-mix(in_oklab,var(--success-muted)_40%,var(--exercise-accent-soft)_30%,transparent)] text-success",
  mixed:
    "border-(--exercise-accent)/35 bg-(--exercise-accent-soft)/85 text-(--exercise-accent)",
  unanswered:
    "border-warning/40 bg-[color-mix(in_oklab,var(--warning)_12%,var(--surface))] text-warning",
};

export function SessionCompleteCard({
  title,
  scoreLabel,
  questions,
  correct,
  incorrect,
  unanswered,
  tryAgainLabel,
  onTryAgain,
  onViewWrong,
  onRetryIncorrect,
  onRetryUnanswered,
  extraAction,
}: SessionCompleteCardProps) {
  const t = useTranslations("exercises.session");
  const reduceMotion = useReducedMotion();
  const hasStats = typeof questions === "number" && typeof correct === "number";
  const derivedIncorrect =
    typeof incorrect === "number"
      ? incorrect
      : hasStats
        ? Math.max(0, questions - correct - (unanswered ?? 0))
        : 0;
  const derivedUnanswered = unanswered ?? 0;
  const needsReview = derivedIncorrect + derivedUnanswered;
  const showRetryIncorrect =
    Boolean(onRetryIncorrect) && derivedIncorrect > 0;
  const showRetryUnanswered =
    Boolean(onRetryUnanswered) && derivedUnanswered > 0;

  const mood = hasStats
    ? resolveMood({
        questions: questions!,
        correct: correct!,
        incorrect: derivedIncorrect,
        unanswered: derivedUnanswered,
      })
    : "mixed";
  const totalQuestions = hasStats ? Math.max(0, questions!) : 0;
  const ratio =
    hasStats && totalQuestions > 0 ? Math.min(1, correct! / totalQuestions) : 0;
  const percent = Math.round(ratio * 100);

  const MoodIcon =
    mood === "perfect"
      ? PartyPopper
      : mood === "strong"
        ? Sparkles
        : mood === "unanswered"
          ? CircleHelp
          : Target;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion ? { duration: 0 } : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
      }
      className="exercise-panel relative w-full overflow-hidden rounded-2xl border px-4 py-5 sm:px-7 sm:py-6"
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 opacity-80 dark:opacity-65",
          MOOD_WASH[mood],
        )}
      />
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-linear-to-r",
          MOOD_TOP_BAR[mood],
        )}
      />

      <div className="relative space-y-5">
        {hasStats ? (
          <div className="flex flex-col-reverse items-center gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
            <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="font-mono text-[0.68rem] font-semibold tracking-[0.2em] text-(--exercise-accent) uppercase">
                  {title}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-wide",
                    MOOD_BADGE[mood],
                  )}
                >
                  <MoodIcon className="size-3 shrink-0" strokeWidth={2.3} />
                  {t("scorePercent", { percent })}
                </span>
              </div>

              <h2 className="font-heading text-xl font-bold tracking-tight text-ink sm:text-2xl">
                {t(`result.${mood}.headline`)}
              </h2>
              <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground sm:mx-0">
                {t(`result.${mood}.body`)}
              </p>
            </div>

            <ScoreRing
              ratio={ratio}
              mood={mood}
              reduceMotion={Boolean(reduceMotion)}
            >
              <p className="font-heading text-[1.65rem] leading-none font-bold tracking-tight tabular-nums text-ink sm:text-[1.85rem]">
                {correct}
                <span className="text-sm font-semibold text-muted-foreground">
                  /{questions}
                </span>
              </p>
              <p className="mt-1 text-[0.68rem] font-medium tracking-wide text-muted-foreground uppercase">
                {t("questionsLabel")}
              </p>
            </ScoreRing>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="font-mono text-[0.68rem] font-semibold tracking-[0.2em] text-(--exercise-accent) uppercase">
              {title}
            </p>
            {scoreLabel ? (
              <p className="text-sm font-medium text-muted-foreground">
                {scoreLabel}
              </p>
            ) : null}
          </div>
        )}

        {hasStats ? (
          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat
              icon={<CheckCircle2 className="size-3.5 shrink-0 text-success" />}
              label={t("correctLabel")}
              value={correct!}
              total={totalQuestions}
              tone="success"
            />
            <Stat
              icon={<XCircle className="size-3.5 shrink-0 text-error" />}
              label={t("incorrectLabel")}
              value={derivedIncorrect}
              total={totalQuestions}
              tone="error"
            />
            <Stat
              icon={<CircleHelp className="size-3.5 shrink-0 text-warning" />}
              label={t("unansweredLabel")}
              value={derivedUnanswered}
              total={totalQuestions}
              tone="warning"
            />
          </dl>
        ) : null}

        <div className="flex flex-col gap-2 border-t border-hairline-cloud/70 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Button
            type="button"
            onClick={onTryAgain}
            disabled={extraAction?.loading}
            className="h-10 w-full bg-(--exercise-accent) text-background shadow-sm shadow-(--exercise-accent)/20 hover:opacity-90 sm:h-9 sm:w-auto sm:min-w-[10rem]"
          >
            <RotateCcw className="size-4" />
            {tryAgainLabel}
          </Button>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {needsReview > 0 && onViewWrong ? (
              <Button
                type="button"
                variant="outline"
                onClick={onViewWrong}
                className="h-10 w-full sm:h-9 sm:w-auto"
              >
                <Focus className="size-4" />
                {t("review.viewWrong")}
              </Button>
            ) : null}
            {showRetryIncorrect ? (
              <Button
                type="button"
                variant="outline"
                onClick={onRetryIncorrect}
                className="h-10 w-full sm:h-9 sm:w-auto"
              >
                <XCircle className="size-4 text-error" />
                {t("retryIncorrect")}
              </Button>
            ) : null}
            {showRetryUnanswered ? (
              <Button
                type="button"
                variant="outline"
                onClick={onRetryUnanswered}
                className="h-10 w-full sm:h-9 sm:w-auto"
              >
                <CircleHelp className="size-4 text-warning" />
                {t("retryUnanswered")}
              </Button>
            ) : null}
            {extraAction ? (
              <QuotaLockButton
                type="button"
                variant="outline"
                locked={Boolean(extraAction.locked)}
                lockMessage={extraAction.lockMessage ?? extraAction.label}
                pending={extraAction.loading}
                disabled={extraAction.disabled}
                icon={<Sparkles className="size-4" />}
                onClick={extraAction.onClick}
                className="h-10 w-full sm:h-9 sm:w-auto"
              >
                {extraAction.label}
              </QuotaLockButton>
            ) : null}
          </div>
        </div>
      </div>
    </motion.section>
  );
}

function ScoreRing({
  ratio,
  mood,
  reduceMotion,
  children,
}: {
  ratio: number;
  mood: ResultMood;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const size = 112;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(1, ratio)));
  const strokeColor =
    mood === "perfect" || mood === "strong"
      ? "var(--success)"
      : mood === "unanswered"
        ? "var(--warning)"
        : "var(--exercise-accent)";
  const glowClass =
    mood === "perfect" || mood === "strong"
      ? "bg-success/12"
      : mood === "unanswered"
        ? "bg-warning/12"
        : "bg-(--exercise-accent)/12";

  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-[14%] rounded-full blur-xl",
          glowClass,
        )}
      />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0 -rotate-90"
        aria-hidden
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="color-mix(in oklab, var(--hairline-cloud) 70%, transparent)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={
            reduceMotion
              ? { strokeDashoffset: offset }
              : { strokeDashoffset: circumference }
          }
          animate={{ strokeDashoffset: offset }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 0.75, ease: [0.22, 1, 0.36, 1], delay: 0.06 }
          }
        />
      </svg>
      <div className="relative px-2 text-center">{children}</div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  total,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  total: number;
  tone: "success" | "error" | "warning";
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border px-3 py-2.5 sm:px-4 sm:py-3",
        tone === "success" &&
          "border-success-border/35 bg-success-muted/30 dark:bg-success-muted/18",
        tone === "error" &&
          "border-error-border/35 bg-error-muted/30 dark:bg-error-muted/18",
        tone === "warning" &&
          "border-warning/30 bg-[color-mix(in_oklab,var(--warning)_7%,var(--surface))]",
      )}
    >
      <dt className="flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-[0.05em] text-muted-foreground uppercase sm:text-[0.68rem]">
        {icon}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1.5 flex items-baseline justify-between gap-2">
        <span
          className={cn(
            "font-heading text-xl leading-none font-bold tabular-nums sm:text-2xl",
            tone === "success" && "text-success",
            tone === "error" && "text-error",
            tone === "warning" && "text-warning",
          )}
        >
          {value}
        </span>
        {total > 0 ? (
          <span className="hidden font-mono text-[0.68rem] tabular-nums text-muted-foreground sm:inline">
            {pct}%
          </span>
        ) : null}
      </dd>
      <div
        aria-hidden
        className="mt-2 h-1 w-full overflow-hidden rounded-full bg-hairline-cloud/50"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            tone === "success" && "bg-success/80",
            tone === "error" && "bg-error/80",
            tone === "warning" && "bg-warning/80",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
