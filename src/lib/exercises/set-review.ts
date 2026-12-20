import type { SetQuestionResult } from "@/lib/exercises/set-attempt";

export type ExerciseReviewFilter = "all" | "needs_review" | "correct";

export function needsReviewResult(
  result: SetQuestionResult | undefined,
): boolean {
  if (!result) return true;
  return !result.correct || result.unanswered;
}

export function matchesReviewFilter(
  result: SetQuestionResult | undefined,
  filter: ExerciseReviewFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "correct") return Boolean(result?.correct);
  return needsReviewResult(result);
}

export function filterQuestionIdsForReview(
  questionIds: readonly string[],
  results: Readonly<Record<string, SetQuestionResult>>,
  filter: ExerciseReviewFilter,
): string[] {
  return questionIds.filter((id) => matchesReviewFilter(results[id], filter));
}

export function reviewCounts(
  questionIds: readonly string[],
  results: Readonly<Record<string, SetQuestionResult>>,
): {
  all: number;
  needsReview: number;
  correct: number;
  incorrect: number;
  unanswered: number;
} {
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  for (const id of questionIds) {
    const row = results[id];
    if (!row || row.unanswered) {
      unanswered += 1;
      continue;
    }
    if (row.correct) correct += 1;
    else incorrect += 1;
  }
  return {
    all: questionIds.length,
    needsReview: incorrect + unanswered,
    correct,
    incorrect,
    unanswered,
  };
}

/** Original 1-based question numbers keyed by id (stable under filtering). */
export function originalQuestionNumbers(
  questionIds: readonly string[],
): Record<string, number> {
  const map: Record<string, number> = {};
  questionIds.forEach((id, index) => {
    map[id] = index + 1;
  });
  return map;
}

/** Questions shown per page in the results list. */
export const REVIEW_PAGE_SIZE = 10;

export type ReviewPagination = {
  ids: string[];
  /** Zero-based current page (clamped into range). */
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  /** 1-based inclusive range shown on this page (0 when empty). */
  from: number;
  to: number;
  pageOf: (index: number) => number;
};

export function paginateReviewIds(
  ids: readonly string[],
  page: number,
  pageSize = REVIEW_PAGE_SIZE,
): ReviewPagination {
  const total = ids.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(0, page), pageCount - 1);
  const start = safePage * pageSize;
  const slice = ids.slice(start, start + pageSize);
  return {
    ids: slice,
    page: safePage,
    pageCount,
    pageSize,
    total,
    from: total === 0 ? 0 : start + 1,
    to: start + slice.length,
    pageOf: (index) => Math.floor(Math.max(0, index) / pageSize),
  };
}
