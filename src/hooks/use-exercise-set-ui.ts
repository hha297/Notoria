"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useExerciseDisplayMode } from "@/hooks/use-exercise-display-mode";
import { useExerciseReviewState } from "@/components/exercises/exercise-set-review-nav";
import {
  filterQuestionIdsForReview,
  originalQuestionNumbers,
  paginateReviewIds,
  reviewCounts,
} from "@/lib/exercises/set-review";
import type { SetQuestionResult } from "@/lib/exercises/set-attempt";
import {
  scrollToExerciseAnchor,
  scrollToExerciseQuestion,
  scrollToNewExerciseSet,
} from "@/lib/exercises/scroll-set";
import { isNonEmptyAnswer } from "@/lib/exercises/set-attempt";
import { endlessBatchProgress } from "@/lib/exercises/endless-run";

type UseExerciseSetUiOptions = {
  questionIds: readonly string[];
  results: Readonly<Record<string, SetQuestionResult>>;
  answers: Readonly<Record<string, unknown>>;
  attemptPhase: "answering" | "submitted";
  answeredCount: number;
  checkedCount: number;
  /** Prefix for question DOM ids, e.g. "mc-q" → mc-q-${id}. */
  questionIdPrefix: string;
  /** Stable top-of-set anchor id. */
  setAnchorId: string;
  isAnswered?: (questionId: string, value: unknown) => boolean;
};

/**
 * Shared display-mode cursor, review filters, and scroll helpers for set sessions.
 */
export function useExerciseSetUi({
  questionIds,
  results,
  answers,
  attemptPhase,
  answeredCount,
  checkedCount,
  questionIdPrefix,
  setAnchorId,
  isAnswered = (_questionId, value) => isNonEmptyAnswer(value),
}: UseExerciseSetUiOptions) {
  const { displayMode, setDisplayMode } = useExerciseDisplayMode();
  const [cursor, setCursor] = useState(0);
  /** Index of the first question of every batch in an endless one-by-one run. */
  const [batchStarts, setBatchStarts] = useState<number[]>([0]);
  /** Zero-based page of the results list (only used after submit). */
  const [reviewPage, setReviewPage] = useState(0);
  const review = useExerciseReviewState();
  const submitted = attemptPhase === "submitted";

  const displayModeLocked =
    answeredCount > 0 || checkedCount > 0 || submitted;

  const questionDomId = useCallback(
    (id: string) => `${questionIdPrefix}-${id}`,
    [questionIdPrefix],
  );

  const numbers = useMemo(
    () => originalQuestionNumbers(questionIds),
    [questionIds],
  );

  // Keep cursor in range when the active question list changes.
  useEffect(() => {
    if (questionIds.length === 0) {
      setCursor(0);
      return;
    }
    setCursor((current) => Math.min(current, questionIds.length - 1));
  }, [questionIds]);

  const { resetReview, filter, setFilter, focusedId, setFocusedId } = review;

  const resetPresentation = useCallback(() => {
    setCursor(0);
    setBatchStarts([0]);
    setReviewPage(0);
    resetReview();
  }, [resetReview]);

  const scrollToSetStart = useCallback(() => {
    scrollToNewExerciseSet(setAnchorId);
  }, [setAnchorId]);

  const afterNewSet = useCallback(() => {
    resetPresentation();
    scrollToSetStart();
  }, [resetPresentation, scrollToSetStart]);

  const currentQuestionId = questionIds[cursor] ?? null;
  const isLastQuestion =
    questionIds.length > 0 && cursor >= questionIds.length - 1;

  const currentChecked = Boolean(
    currentQuestionId && results[currentQuestionId],
  );

  const currentCanCheck = Boolean(
    currentQuestionId && isAnswered(currentQuestionId, answers[currentQuestionId]),
  );

  const goNextQuestion = useCallback(() => {
    if (isLastQuestion) return;
    const nextIndex = cursor + 1;
    setCursor(nextIndex);
    const nextId = questionIds[nextIndex];
    if (nextId) {
      // Scroll the upcoming question into view (not leftover feedback).
      requestAnimationFrame(() => {
        scrollToExerciseQuestion(questionDomId(nextId));
      });
    }
  }, [cursor, isLastQuestion, questionDomId, questionIds]);

  /**
   * Move into a freshly appended batch (endless one-by-one). Call in the same
   * handler that appends the questions so both updates render together.
   */
  const advanceIntoNewBatch = useCallback(
    (startIndex: number, firstId: string | undefined) => {
      setBatchStarts((current) => [...current, startIndex]);
      setCursor(startIndex);
      if (firstId) {
        requestAnimationFrame(() => {
          scrollToExerciseQuestion(questionDomId(firstId));
        });
      }
    },
    [questionDomId],
  );

  const batchProgress = useMemo(
    () => endlessBatchProgress(batchStarts, cursor, questionIds.length),
    [batchStarts, cursor, questionIds.length],
  );

  const reviewAnchorId = `${setAnchorId}-review`;

  const filteredReviewIds = useMemo(
    () => filterQuestionIdsForReview(questionIds, results, filter),
    [filter, questionIds, results],
  );
  const reviewPagination = useMemo(
    () => paginateReviewIds(filteredReviewIds, reviewPage),
    [filteredReviewIds, reviewPage],
  );
  const reviewStats = useMemo(
    () => reviewCounts(questionIds, results),
    [questionIds, results],
  );

  const visibleQuestionIds = useMemo(() => {
    if (!submitted) {
      if (displayMode === "one_by_one") {
        return currentQuestionId ? [currentQuestionId] : [];
      }
      return [...questionIds];
    }
    return reviewPagination.ids;
  }, [
    currentQuestionId,
    displayMode,
    questionIds,
    reviewPagination.ids,
    submitted,
  ]);

  const setReviewFilter = useCallback(
    (next: typeof filter) => {
      setFilter(next);
      setReviewPage(0);
    },
    [setFilter],
  );

  const goToReviewPage = useCallback(
    (page: number) => {
      setReviewPage(Math.max(0, page));
      requestAnimationFrame(() => {
        scrollToExerciseAnchor(reviewAnchorId, { block: "start" });
      });
    },
    [reviewAnchorId],
  );

  /** Focus a question in the wrong/unanswered list, switching page if needed. */
  const setFocusedReviewId = useCallback(
    (id: string | null) => {
      setFocusedId(id);
      if (!id) return;
      const needs = filterQuestionIdsForReview(
        questionIds,
        results,
        "needs_review",
      );
      const index = needs.indexOf(id);
      if (index >= 0) {
        setReviewPage(paginateReviewIds(needs, 0).pageOf(index));
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            scrollToExerciseQuestion(questionDomId(id));
          });
        });
      }
    },
    [questionDomId, questionIds, results, setFocusedId],
  );

  const jumpToUnanswered = useCallback(
    (unansweredIds: readonly string[]) => {
      const first = unansweredIds[0];
      if (!first) return;
      if (displayMode === "one_by_one") {
        const index = questionIds.indexOf(first);
        if (index >= 0) setCursor(index);
      }
      scrollToExerciseQuestion(questionDomId(first));
    },
    [displayMode, questionDomId, questionIds],
  );

  const openWrongReview = useCallback(() => {
    const needs = filterQuestionIdsForReview(
      questionIds,
      results,
      "needs_review",
    );
    const first = needs[0];
    if (!first) return;
    setReviewFilter("needs_review");
    setFocusedReviewId(first);
  }, [questionIds, results, setFocusedReviewId, setReviewFilter]);

  return {
    displayMode,
    setDisplayMode,
    displayModeLocked,
    cursor,
    setCursor,
    currentQuestionId,
    currentChecked,
    currentCanCheck,
    isLastQuestion,
    goNextQuestion,
    advanceIntoNewBatch,
    batchProgress,
    visibleQuestionIds,
    numbers,
    questionDomId,
    setAnchorId,
    reviewFilter: filter,
    setReviewFilter,
    focusedReviewId: focusedId,
    setFocusedReviewId,
    reviewPagination,
    reviewStats,
    reviewAnchorId,
    goToReviewPage,
    resetPresentation,
    afterNewSet,
    scrollToSetStart,
    jumpToUnanswered,
    openWrongReview,
    submitted,
  };
}
