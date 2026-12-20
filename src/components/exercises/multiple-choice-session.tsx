"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Sparkles } from "lucide-react";
import { QuotaLockButton } from "@/components/billing/quota-lock-button";
import { useProAccess } from "@/components/billing/pro-access-provider";
import { AiProcessingProgress } from "@/components/exercises/ai-processing-progress";
import { ExerciseDifficultySelect } from "@/components/exercises/exercise-difficulty-select";
import { ExerciseAdditionalInstructions } from "@/components/exercises/exercise-additional-instructions";
import { ExerciseDisplayModePicker } from "@/components/exercises/exercise-display-mode-picker";
import { ExerciseOneByOneBar } from "@/components/exercises/exercise-one-by-one-bar";
import {
  ExerciseReviewPagination,
  ExerciseReviewToolbar,
} from "@/components/exercises/exercise-review-toolbar";
import { ExerciseSetSubmitBar } from "@/components/exercises/exercise-set-submit-bar";
import {
  ExerciseSetReviewNav,
  exerciseReviewFocusClass,
} from "@/components/exercises/exercise-set-review-nav";
import { MultipleChoiceStage } from "@/components/exercises/multiple-choice-stage";
import { SessionCompleteCard } from "@/components/exercises/session-complete-card";
import { VocabularyEmpty } from "@/components/exercises/vocabulary-empty";
import { VocabularyFiltersBar } from "@/components/exercises/vocabulary-filters-bar";
import { useAiProcessing } from "@/hooks/use-ai-processing";
import { useQuotaLockMessage } from "@/hooks/use-quota-lock-message";
import { useExerciseDifficulty } from "@/hooks/use-exercise-difficulty";
import { useExerciseSetAttempt } from "@/hooks/use-exercise-set-attempt";
import { useExerciseSetUi } from "@/hooks/use-exercise-set-ui";
import { useExerciseNextSet } from "@/hooks/use-exercise-next-set";
import { useRecentSectionPreferences } from "@/hooks/use-recent-section-preferences";
import { cn } from "@/lib/utils";
import { isValidLocale } from "@/i18n/config";
import { requestContextualExerciseAi } from "@/lib/exercises/contextual-ai-client";
import { requestVocabularyMeaningHints } from "@/lib/exercises/hint-generation-client";
import {
  deleteExerciseDraft,
  loadExerciseDraft,
  saveExerciseDraft,
} from "@/lib/exercises/ai-draft-client";
import {
  buildWordsById,
  meaningIdForAssignedText,
  usageExampleForWord,
} from "@/lib/exercises/word-usage-example";
import { uiLocaleEnglishName } from "@/lib/i18n/ui-locales";
import {
  CONTEXTUAL_AI_BATCH,
  CONTEXTUAL_DISTRACTOR_POOL_MAX,
  type ContextualAiRequest,
} from "@/lib/exercises/contextual-ai-types";
import { pickDistinctContextualWords } from "@/lib/exercises/contextual-word-pick";
import { wordHasBlankMeaningHint } from "@/lib/exercises/blank-hint";
import {
  buildMultipleChoiceQuestions,
  contextualExerciseToQuestion,
  contextualSurfaceAnswer,
  displayContextualOption,
  type MultipleChoiceQuestion,
  type MultipleChoiceStudyMode,
} from "@/lib/exercises/multiple-choice";
import { isNonEmptyAnswer, type SetQuestionResult } from "@/lib/exercises/set-attempt";
import {
  checkedQuestionIds,
  collectRunOutcomes,
  pickEndlessBatch,
} from "@/lib/exercises/endless-run";
import { sampleSessionItemsLearningAware } from "@/lib/exercises/session-size";
import { usePracticeDeckWords } from "@/hooks/use-practice-deck-words";
import { usePracticeHistory } from "@/hooks/use-practice-history";
import { filterFlashcardWords } from "@/lib/flashcards/session";
import { sortWordsByPractice } from "@/lib/exercises/practice-history";
import type { FlashcardFilters, FlashcardWord } from "@/types/flashcards";
import { DEFAULT_FLASHCARD_FILTERS } from "@/types/flashcards";

type MultipleChoiceSessionProps = {
  workspaceId: string;
  words: FlashcardWord[];
  language?: string;
};

type ContextualNextPayload = {
  picked: FlashcardWord[];
  words: ContextualAiRequest["words"];
};

function promptLabelFor(
  question: MultipleChoiceQuestion,
  labels: {
    contextual: string;
    wordToMeaning: string;
    meaningToWord: string;
  },
) {
  if (question.direction === "CONTEXTUAL") return labels.contextual;
  if (question.direction === "WORD_TO_MEANING") return labels.wordToMeaning;
  return labels.meaningToWord;
}

export function MultipleChoiceSession({
  workspaceId,
  words,
  language,
}: MultipleChoiceSessionProps) {
  const t = useTranslations("exercises.multipleChoice");
  const tSession = useTranslations("exercises.session");
  const tAi = useTranslations("exercises.ai");
  const uiLocale = useLocale();
  const { openUpgrade } = useProAccess();
  const exerciseQuota = useQuotaLockMessage("ai_exercise");
  const [filters, setFilters] = useState<FlashcardFilters>(DEFAULT_FLASHCARD_FILTERS);
  const [studyMode, setStudyMode] =
    useState<MultipleChoiceStudyMode>("word-to-meaning");
  const [questions, setQuestions] = useState<MultipleChoiceQuestion[]>([]);
  const [activeIds, setActiveIds] = useState<string[] | null>(null);
  /** False until the first system deck is built (avoids empty-state flash). */
  const [deckSettled, setDeckSettled] = useState(false);
  const hintEnrichmentGeneration = useRef(0);
  const tCommon = useTranslations("common");
  const tFlash = useTranslations("flashcards");
  const { recordOutcome, commitAndBeginNext } = useRecentSectionPreferences();
  const {
    history: practiceHistory,
    recordOutcome: recordPracticeOutcome,
    beginNextSession,
  } = usePracticeHistory(workspaceId);
  const { difficulty, setDifficulty } = useExerciseDifficulty("multiple_choice");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const {
    state: processing,
    setStage,
    reset: resetProcessing,
    fail,
    complete: completeProcessing,
    isActive: generating,
  } = useAiProcessing();
  const { words: deckWords, isLoading: deckLoading } = usePracticeDeckWords(
    workspaceId,
    words,
    filters,
  );

  const filteredWords = useMemo(() => {
    const filtered = filterFlashcardWords(deckWords, filters);
    return sortWordsByPractice(
      filtered,
      filters.practiceSort ?? "newest",
      (word) => word.id,
      (word) => word.createdAt,
      practiceHistory,
    );
  }, [deckWords, filters, practiceHistory]);
  const wordsById = useMemo(
    () => buildWordsById(filteredWords),
    [filteredWords],
  );
  const createdAtByWordId = useMemo(
    () => new Map(filteredWords.map((word) => [word.id, word.createdAt] as const)),
    [filteredWords],
  );
  const isContextual = studyMode === "contextual";
  const draftIdentity = useMemo(
    () => ({
      scope: `workspace:${workspaceId}:multiple_choice`,
      config: JSON.stringify({
        difficulty,
        uiLocale,
        language: language ?? null,
        filters,
        additionalInstructions: additionalInstructions.trim(),
      }),
    }),
    [additionalInstructions, difficulty, filters, language, uiLocale, workspaceId],
  );

  const practiceQuestions = useMemo(() => {
    if (!activeIds) return questions;
    const byId = new Map(questions.map((q) => [q.id, q]));
    return activeIds
      .map((id) => byId.get(id))
      .filter((q): q is MultipleChoiceQuestion => Boolean(q));
  }, [activeIds, questions]);

  const questionIds = useMemo(
    () => practiceQuestions.map((q) => q.id),
    [practiceQuestions],
  );

  const {
    answers,
    phase: attemptPhase,
    results,
    submitting,
    attemptKey,
    answeredCount,
    totalQuestionCount,
    unansweredIds,
    score,
    checkedCount,
    setAnswer,
    resetAttempt,
    submit,
    checkOne,
    markSubmitted,
  } = useExerciseSetAttempt({ questionIds });

  const {
    displayMode,
    setDisplayMode,
    displayModeLocked,
    currentQuestionId,
    currentChecked,
    currentCanCheck,
    isLastQuestion,
    goNextQuestion,
    advanceIntoNewBatch,
    batchProgress,
    visibleQuestionIds,
    numbers,
    reviewFilter,
    setReviewFilter,
    focusedReviewId,
    setFocusedReviewId,
    reviewPagination,
    reviewStats,
    reviewAnchorId,
    goToReviewPage,
    afterNewSet,
    jumpToUnanswered,
    openWrongReview,
    submitted,
  } = useExerciseSetUi({
    questionIds,
    results,
    answers,
    attemptPhase,
    answeredCount,
    checkedCount,
    questionIdPrefix: "mc-q",
    setAnchorId: "mc-set-top",
  });

  const startDeterministicSession = useCallback(() => {
    setDeckSettled(false);
    commitAndBeginNext();
    const history = beginNextSession();
    const built = sampleSessionItemsLearningAware(
      buildMultipleChoiceQuestions(
        filteredWords,
        studyMode === "meaning-to-word" ? "meaning-to-word" : "word-to-meaning",
      ),
      "multiple_choice",
      {
        getWordId: (item) => item.wordId,
        getCreatedAt: (item) => createdAtByWordId.get(item.wordId),
        history,
      },
    );

    // System deck — show immediately. Never clear to [] while waiting on hints.
    setQuestions(built);
    setActiveIds(null);
    resetAttempt();
    resetProcessing();
    setDeckSettled(true);
    afterNewSet();

    if (built.length === 0) return;

    const generation = ++hintEnrichmentGeneration.current;
    const locale = isValidLocale(uiLocale) ? uiLocale : "en";

    // Optional hint enrichment in the background (does not gate the UI).
    void requestVocabularyMeaningHints({
      explanationLanguage: uiLocaleEnglishName(locale),
      difficulty,
      questions: built.map((question) => ({
        id: question.id,
        direction:
          question.direction === "MEANING_TO_WORD"
            ? "MEANING_TO_WORD"
            : "WORD_TO_MEANING",
        prompt: question.prompt,
        options: question.options,
        correctOption: question.correctOption,
        partOfSpeech: question.partOfSpeech,
        targetWord: question.baseWord ?? null,
      })),
    })
      .then((result) => {
        if (generation !== hintEnrichmentGeneration.current) return;
        if (!result.ok || result.items.length === 0) return;
        const byId = new Map(result.items.map((item) => [item.id, item.hints]));
        setQuestions((current) =>
          current.map((question) => {
            const hints = byId.get(question.id);
            if (!hints || hints.length === 0) return question;
            return { ...question, hints };
          }),
        );
      })
      .catch(() => {
        /* local hints already on the deck */
      });
  }, [
    afterNewSet,
    beginNextSession,
    commitAndBeginNext,
    createdAtByWordId,
    difficulty,
    filteredWords,
    resetAttempt,
    resetProcessing,
    studyMode,
    uiLocale,
  ]);

  const softPrefsFromHistory = useCallback(
    (history: typeof practiceHistory, sectionPrefs: ReturnType<typeof commitAndBeginNext>) => {
      const softAvoidWordIds = [
        ...new Set([
          ...sectionPrefs.softAvoidWordIds,
          ...(history.recentSessions[0] ?? []),
        ]),
      ];
      const softPreferWordIds = [
        ...new Set([
          ...sectionPrefs.softPreferWordIds,
          ...Object.entries(history.words)
            .filter(
              ([, stats]) => stats.correctStreak === 0 && stats.incorrect > 0,
            )
            .map(([wordId]) => wordId),
        ]),
      ];
      return { softAvoidWordIds, softPreferWordIds };
    },
    [],
  );

  const startContextualSession = useCallback(async () => {
    if (filteredWords.length < 2) return;

    const mayRestore = questions.length === 0;
    hintEnrichmentGeneration.current += 1;

    const sectionPrefs = commitAndBeginNext();
    const history = beginNextSession();
    const pickPrefs = softPrefsFromHistory(history, sectionPrefs);
    const eligibleWords = filteredWords.filter(wordHasBlankMeaningHint);
    const sampledWords = pickDistinctContextualWords(
      eligibleWords,
      CONTEXTUAL_AI_BATCH,
      {
        getWordId: (word) => word.id,
        getWordForm: (word) => word.word,
        softAvoidWordIds: pickPrefs.softAvoidWordIds,
        softPreferWordIds: pickPrefs.softPreferWordIds,
      },
    );

    if (sampledWords.length === 0) return;

    const sampledById = new Map(
      sampledWords.map((word) => [word.id, word] as const),
    );

    setQuestions([]);
    setActiveIds(null);
    resetAttempt();
    setStage("preparing");
    setStage("generating");

    try {
      if (mayRestore) {
        const restored = await loadExerciseDraft<MultipleChoiceQuestion>(
          draftIdentity,
        );
        const eligibleIds = new Set(filteredWords.map((word) => word.id));
        const valid = (restored ?? []).filter(
          (question) =>
            question?.id &&
            question.prompt &&
            question.options?.length === 4 &&
            question.options.includes(question.correctOption) &&
            eligibleIds.has(question.wordId),
        );
        if (valid.length > 0) {
          setQuestions(valid);
          completeProcessing();
          afterNewSet();
          window.setTimeout(() => resetProcessing(), 350);
          return;
        }
      }
      const distractorPool = [
        ...new Set(
          filteredWords
            .map((word) => word.word.trim())
            .filter(Boolean),
        ),
      ].slice(0, CONTEXTUAL_DISTRACTOR_POOL_MAX);
      const languageCode =
        language && language.trim().length >= 2
          ? language.trim().slice(0, 16)
          : null;
      const sessionId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `mc-${Date.now()}`;

      const result = await requestContextualExerciseAi({
        exerciseType: "multiple-choice",
        language: languageCode,
        difficulty,
        uiLocale: isValidLocale(uiLocale) ? uiLocale : "en",
        additionalInstructions,
        words: sampledWords.map((word) => ({
          id: word.id,
          word: word.word.trim().slice(0, 120),
          meaning: word.meanings[0]?.trim() || null,
          partOfSpeech: word.partOfSpeech,
          distractorPool: distractorPool.filter(
            (candidate) =>
              candidate.toLowerCase() !== word.word.trim().toLowerCase(),
          ),
        })),
        nextSet: { sessionId, sequence: 0 },
      });

      if (!result.ok) {
        if (result.code === "AI_QUOTA_EXCEEDED") {
          fail(exerciseQuota.message);
          await exerciseQuota.refreshQuotas();
          return;
        }
        if (result.code === "AI_FORBIDDEN" || result.code === "PREMIUM_REQUIRED") {
          fail(result.code === "PREMIUM_REQUIRED" ? tAi("premiumRequired") : tAi("forbidden"));
          openUpgrade();
          return;
        }
        if (result.code === "AI_DISABLED") {
          fail(tAi("disabled"));
          return;
        }
        fail(tAi("unavailable"));
        return;
      }

      setStage("validating");
      const nextQuestions = result.exercises
        .filter((exercise) => exercise.type === "multiple-choice")
        .map((exercise, index) =>
          contextualExerciseToQuestion(
            exercise,
            sampledById.get(exercise.wordId),
            index,
          ),
        )
        .filter((question): question is MultipleChoiceQuestion => question != null)
        .filter((question) => question.options.length === 4);

      if (nextQuestions.length === 0) {
        fail(tAi("noneValid"));
        return;
      }

      setStage("saving");
      await saveExerciseDraft(draftIdentity, nextQuestions);
      setQuestions(nextQuestions);
      completeProcessing();
      afterNewSet();
      window.setTimeout(() => resetProcessing(), 350);
    } catch {
      fail(tAi("unavailable"));
    }
  }, [
    additionalInstructions,
    afterNewSet,
    beginNextSession,
    commitAndBeginNext,
    completeProcessing,
    difficulty,
    draftIdentity,
    exerciseQuota.message,
    exerciseQuota.refreshQuotas,
    fail,
    filteredWords,
    language,
    openUpgrade,
    questions.length,
    resetAttempt,
    resetProcessing,
    setStage,
    softPrefsFromHistory,
    tAi,
    uiLocale,
  ]);

  const buildContextualNextPayload = useCallback((): ContextualNextPayload | null => {
    // Prefetch only — do not commit the in-progress session yet.
    const pickPrefs = softPrefsFromHistory(practiceHistory, {
      softAvoidWordIds: practiceHistory.recentSessions[0] ?? [],
      softPreferWordIds: Object.entries(practiceHistory.words)
        .filter(([, stats]) => stats.correctStreak === 0 && stats.incorrect > 0)
        .map(([wordId]) => wordId),
      softAvoidItemKeys: [],
    });
    const picked = pickDistinctContextualWords(
      filteredWords.filter(wordHasBlankMeaningHint),
      CONTEXTUAL_AI_BATCH,
      {
        getWordId: (word) => word.id,
        getWordForm: (word) => word.word,
        softAvoidWordIds: pickPrefs.softAvoidWordIds,
        softPreferWordIds: pickPrefs.softPreferWordIds,
      },
    );
    if (!picked.length) return null;
    const pool = [...new Set(filteredWords.map((word) => word.word.trim()).filter(Boolean))]
      .slice(0, CONTEXTUAL_DISTRACTOR_POOL_MAX);
    return {
      picked,
      words: picked.map((word) => ({
        id: word.id,
        word: word.word.trim().slice(0, 120),
        meaning: word.meanings[0]?.trim() || null,
        partOfSpeech: word.partOfSpeech,
        distractorPool: pool.filter(
          (candidate) => candidate.toLowerCase() !== word.word.trim().toLowerCase(),
        ),
      })),
    };
  }, [filteredWords, practiceHistory, softPrefsFromHistory]);

  const { notifyAnswerInteraction, openNextSet } = useExerciseNextSet<
    ContextualNextPayload,
    MultipleChoiceQuestion[]
  >({
    enabled: isContextual && questions.length > 0,
    buildPayload: buildContextualNextPayload,
    generate: async (payload, meta) => {
      const result = await requestContextualExerciseAi(
        {
          exerciseType: "multiple-choice",
          language: language && language.trim().length >= 2
            ? language.trim().slice(0, 16)
            : null,
          difficulty,
          uiLocale: isValidLocale(uiLocale) ? uiLocale : "en",
          additionalInstructions,
          words: payload.words,
          nextSet: {
            sessionId: meta.sessionId,
            sequence: meta.sequence,
            regenerate: meta.regenerate,
            persistence: meta.persistence,
          },
        },
        { signal: meta.signal },
      );
      if (!result.ok) return { ok: false, retryable: true };
      const byId = new Map(payload.picked.map((word) => [word.id, word] as const));
      const next = result.exercises
        .filter((exercise) => exercise.type === "multiple-choice")
        .map((exercise, index) =>
          contextualExerciseToQuestion(exercise, byId.get(exercise.wordId), index),
        )
        .filter((question): question is MultipleChoiceQuestion => Boolean(question))
        .filter((question) => question.options.length === 4);
      return next.length
        ? { ok: true, result: next }
        : { ok: false, retryable: false };
    },
    applyResult: (next) => {
      void saveExerciseDraft(draftIdentity, next);
      setQuestions(next);
      setActiveIds(null);
      resetAttempt();
      afterNewSet();
    },
    persistence: {
      ...draftIdentity,
      decode: (payload) => {
        const byId = new Map(filteredWords.map((word) => [word.id, word] as const));
        const next = (payload as Array<{ type?: string; wordId: string }>)
          .filter((exercise) => exercise.type === "multiple-choice" && byId.has(exercise.wordId))
          .filter((exercise) => {
            const baseWord = (exercise as { baseWord?: unknown }).baseWord;
            return typeof baseWord !== "string" ||
              baseWord.trim().toLocaleLowerCase() ===
              byId.get(exercise.wordId)!.word.trim().toLocaleLowerCase();
          })
          .map((exercise, index) =>
            contextualExerciseToQuestion(
              exercise as never,
              byId.get(exercise.wordId),
              index,
            ),
          )
          .filter((question): question is MultipleChoiceQuestion => Boolean(question))
          .filter((question) => question.options.length === 4);
        return next.length ? next : null;
      },
    },
  });

  const startSession = useCallback(async () => {
    if (isContextual) {
      if (questions.length === 0) {
        await startContextualSession();
        return;
      }
      const outcome = await openNextSet();
      if (outcome.mode === "applied") return;
      if (outcome.mode === "attached" && (await outcome.promise)) return;
      await startContextualSession();
      return;
    }
    startDeterministicSession();
  }, [isContextual, openNextSet, questions.length, startContextualSession, startDeterministicSession]);

  const practiceSourceKey = filteredWords.map((word) => word.id).join("\n");
  const sessionRequestKey = `${workspaceId}\0${studyMode}\0${difficulty}\0${isContextual ? "1" : "0"}\0${practiceSourceKey}`;
  const [appliedSessionRequest, setAppliedSessionRequest] = useState(sessionRequestKey);
  if (appliedSessionRequest !== sessionRequestKey) {
    setAppliedSessionRequest(sessionRequestKey);
    setQuestions([]);
    setActiveIds(null);
    setDeckSettled(false);
  }

  // Deterministic modes reshuffle when the practice source changes.
  // Contextual waits for an explicit Generate click so the learner can edit
  // additional instructions first. The rebuild waits until the filtered deck
  // has loaded; otherwise an empty build sticks and shows "no meanings".
  useEffect(() => {
    if (deckLoading) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (isContextual) {
        setDeckSettled(true);
        resetAttempt();
        resetProcessing();
        return;
      }
      startDeterministicSession();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid infinite reshuffle
  }, [workspaceId, studyMode, filters, isContextual, difficulty, deckLoading, practiceSourceKey]);

  const handleStudyModeChange = (mode: string) => {
    if (
      mode === "word-to-meaning" ||
      mode === "meaning-to-word" ||
      mode === "contextual"
    ) {
      setStudyMode(mode);
    }
  };

  const gradeQuestion = useCallback(
    (question: MultipleChoiceQuestion, raw: unknown): SetQuestionResult => {
      const value = typeof raw === "string" ? raw : "";
      const unanswered = !isNonEmptyAnswer(value);
      const correct =
        !unanswered &&
        displayContextualOption(question, value) ===
        contextualSurfaceAnswer(question);
      if (!unanswered) {
        recordOutcome({ wordId: question.wordId, correct });
        recordPracticeOutcome(question.wordId, correct);
      }
      return { correct, unanswered };
    },
    [recordOutcome, recordPracticeOutcome],
  );

  const handleSubmit = async () => {
    if (isContextual) await deleteExerciseDraft(draftIdentity);
    void submit((currentAnswers) => {
      const graded: Record<string, SetQuestionResult> = {};
      for (const question of practiceQuestions) {
        graded[question.id] = gradeQuestion(question, currentAnswers[question.id]);
      }
      return graded;
    });
  };

  const handleCheckOne = () => {
    if (!currentQuestionId) return;
    const question = practiceQuestions.find((q) => q.id === currentQuestionId);
    if (!question) return;
    void checkOne(question.id, (raw) => gradeQuestion(question, raw));
  };

  const handleViewResults = () => {
    markSubmitted();
  };

  /**
   * One by one keeps going in rolling batches (wrong words come back, correct
   * ones are skipped) until the learner stops or every word was answered right.
   * Retry sets and AI contextual sets keep their fixed length.
   */
  const endlessEnabled =
    displayMode === "one_by_one" && !isContextual && activeIds === null;

  const finishEndlessRun = () => {
    const checked = checkedQuestionIds(questionIds, results);
    if (checked.length > 0) setActiveIds(checked);
    markSubmitted();
  };

  const appendEndlessBatch = () => {
    const pool = buildMultipleChoiceQuestions(
      filteredWords,
      studyMode === "meaning-to-word" ? "meaning-to-word" : "word-to-meaning",
    );
    const batch = pickEndlessBatch({
      pool,
      getWordId: (question) => question.wordId,
      outcomes: collectRunOutcomes(
        practiceQuestions,
        results,
        (question) => question.wordId,
      ),
      usedIds: new Set(questions.map((question) => question.id)),
    });
    if (batch.length === 0) return false;
    setQuestions((current) => [...current, ...batch]);
    advanceIntoNewBatch(questionIds.length, batch[0]!.id);
    return true;
  };

  const handleNext = () => {
    if (endlessEnabled && isLastQuestion) {
      if (!appendEndlessBatch()) finishEndlessRun();
      return;
    }
    goNextQuestion();
  };

  const questionsById = useMemo(
    () => new Map(practiceQuestions.map((q) => [q.id, q] as const)),
    [practiceQuestions],
  );

  if (words.length === 0) return <VocabularyEmpty variant="no-words" />;

  const filtersBar = (
    <VocabularyFiltersBar
      words={words}
      workspaceId={workspaceId}
      filters={filters}
      onFiltersChange={setFilters}
      studyMode={studyMode}
      onStudyModeChange={handleStudyModeChange}
      showStudyMode
      studyModeVariant="with-contextual"
      contextualPro={false}
    />
  );

  if (deckLoading) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <div
          className="flex min-h-40 flex-col items-center justify-center gap-3 text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-5 animate-spin text-page-accent motion-reduce:animate-none" />
          <p className="text-sm">{tCommon("loading")}</p>
        </div>
      </div>
    );
  }

  if (filters.recentlyAdded && filteredWords.length === 0) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <div className="empty-state">
          <p className="max-w-md text-muted-foreground">
            {tFlash("recentlyAddedEmpty")}
          </p>
        </div>
      </div>
    );
  }

  if (filteredWords.length === 0) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <VocabularyEmpty variant="no-filtered" />
      </div>
    );
  }

  if (filteredWords.length < 2) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <VocabularyEmpty
          variant={
            filters.tag.length > 0 ||
            filters.partOfSpeech.length > 0 ||
            filters.status.length > 0 ||
            filters.recentlyAdded
              ? "filter-too-few"
              : "need-more-words"
          }
          minWords={2}
          matches={filteredWords.map((word) => ({ id: word.id, word: word.word }))}
        />
      </div>
    );
  }

  if (
    isContextual &&
    (generating ||
      processing.stage === "error" ||
      processing.stage === "completed") &&
    questions.length === 0
  ) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <ExerciseAdditionalInstructions
          scope="vocabulary"
          value={additionalInstructions}
          onChange={setAdditionalInstructions}
          settings={{ difficulty }}
          onSettingsChange={(next) => {
            if (next.difficulty) setDifficulty(next.difficulty);
          }}
          disabled={generating}
        />
        <ExerciseDifficultySelect
          value={difficulty}
          onChange={setDifficulty}
          disabled={generating}
          compact
        />
        <AiProcessingProgress
          state={processing}
          pipeline="aiGenerate"
          onRetry={
            processing.stage === "error"
              ? () => void startContextualSession()
              : undefined
          }
          onDismissError={
            processing.stage === "error" ? () => resetProcessing() : undefined
          }
        />
      </div>
    );
  }

  if (questions.length === 0 && !isContextual) {
    if (!deckSettled) {
      return (
        <div className="space-y-6">
          {filtersBar}
          <div
            className="flex min-h-40 flex-col items-center justify-center gap-3 text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="size-5 animate-spin text-page-accent motion-reduce:animate-none" />
            <p className="text-sm">{tCommon("loading")}</p>
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-6">
        {filtersBar}
        <VocabularyEmpty variant="no-meanings" />
      </div>
    );
  }

  if (questions.length === 0 && isContextual) {
    return (
      <div className="space-y-6">
        {filtersBar}
        <ExerciseAdditionalInstructions
          scope="vocabulary"
          value={additionalInstructions}
          onChange={setAdditionalInstructions}
          settings={{ difficulty }}
          onSettingsChange={(next) => {
            if (next.difficulty) setDifficulty(next.difficulty);
          }}
          disabled={generating}
        />
        <div className="relative mx-auto max-w-lg overflow-hidden px-4 py-10 text-center sm:px-8 sm:py-14">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-[radial-gradient(ellipse_at_top,var(--exercise-accent-soft),transparent_70%)]"
          />
          <div className="relative">
            <div className="mx-auto mb-5 flex size-12 items-center justify-center border border-(--exercise-accent)/25 bg-(--exercise-accent-soft) text-(--exercise-accent)">
              <Sparkles className="size-5" />
            </div>
            <p className="font-heading text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {t("contextualEmptyTitle")}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {t("contextualEmptyDescription")}
            </p>
            <QuotaLockButton
              type="button"
              size="lg"
              className="mt-7 h-12 sm:h-11"
              locked={exerciseQuota.locked}
              lockMessage={exerciseQuota.message}
              pending={generating}
              icon={<Sparkles className="size-4" />}
              onClick={() => void startContextualSession()}
            >
              {tAi("generate")}
            </QuotaLockButton>
          </div>
        </div>
      </div>
    );
  }

  const oneByOne = displayMode === "one_by_one";
  const progressCurrent = submitted
    ? score.correct
    : oneByOne
      ? Math.min(checkedCount + (currentChecked ? 0 : 1), totalQuestionCount)
      : answeredCount;
  const progressTotal = submitted ? score.total : totalQuestionCount;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div id="mc-set-top" className="scroll-mt-24" />
      {filtersBar}

      <ExerciseDisplayModePicker
        value={displayMode}
        onChange={setDisplayMode}
        disabled={displayModeLocked}
      />

      {isContextual ? (
        <ExerciseAdditionalInstructions
          scope="vocabulary"
          value={additionalInstructions}
          onChange={setAdditionalInstructions}
          settings={{ difficulty }}
          onSettingsChange={(next) => {
            if (next.difficulty) setDifficulty(next.difficulty);
          }}
          disabled={generating || submitted}
        />
      ) : null}

      {isContextual ? (
        <ExerciseDifficultySelect
          value={difficulty}
          onChange={setDifficulty}
          disabled={generating || submitted}
          compact
        />
      ) : null}

      {submitted ? (
        <SessionCompleteCard
          title={tSession("complete")}
          questions={score.total}
          correct={score.correct}
          incorrect={score.incorrect}
          unanswered={score.unanswered}
          tryAgainLabel={tSession("restartSet")}
          onTryAgain={startSession}
          onViewWrong={openWrongReview}
          onRetryIncorrect={() => {
            const ids = practiceQuestions
              .filter((q) => {
                const row = results[q.id];
                return row && !row.correct && !row.unanswered;
              })
              .map((q) => q.id);
            setActiveIds(ids.length > 0 ? ids : null);
            resetAttempt();
            afterNewSet();
          }}
          onRetryUnanswered={() => {
            const ids = practiceQuestions
              .filter((q) => results[q.id]?.unanswered)
              .map((q) => q.id);
            setActiveIds(ids.length > 0 ? ids : null);
            resetAttempt();
            afterNewSet();
          }}
        />
      ) : null}

      {submitted ? (
        <ExerciseReviewToolbar
          anchorId={reviewAnchorId}
          filter={reviewFilter}
          onFilterChange={setReviewFilter}
          stats={reviewStats}
          pagination={reviewPagination}
          onPageChange={goToReviewPage}
        />
      ) : null}

      {submitted ? (
        <ExerciseSetReviewNav
          questionIds={questionIds}
          results={results}
          questionDomId={(id) => `mc-q-${id}`}
          filter={reviewFilter}
          onFilterChange={setReviewFilter}
          focusedId={focusedReviewId}
          onFocusedIdChange={setFocusedReviewId}
        />
      ) : null}

      <div className="space-y-4" key={attemptKey}>
        {visibleQuestionIds.map((id) => {
          const question = questionsById.get(id);
          if (!question) return null;
          const selected =
            typeof answers[question.id] === "string"
              ? String(answers[question.id])
              : null;
          const result = results[question.id];
          const unanswered = Boolean(result?.unanswered);
          const isCorrect = Boolean(result?.correct);
          const revealed = submitted || Boolean(result);
          return (
            <div
              key={question.id}
              className={cn(
                exerciseReviewFocusClass(focusedReviewId === question.id),
              )}
            >
              <MultipleChoiceStage
                question={question}
                number={numbers[question.id]}
                promptLabel={promptLabelFor(question, {
                  contextual: t("questionContext"),
                  wordToMeaning: t("questionWord"),
                  meaningToWord: t("questionMeaning"),
                })}
                selected={selected}
                revealed={revealed}
                peeked={false}
                isCorrect={isCorrect}
                unanswered={unanswered}
                usageExample={(() => {
                  const bankWord = wordsById.get(question.wordId);
                  return usageExampleForWord(wordsById, question.wordId, {
                    lemma: question.baseWord,
                    meaningId: bankWord
                      ? meaningIdForAssignedText(
                          bankWord,
                          question.meaningHint,
                        )
                      : null,
                  });
                })()}
                onPick={(option) => {
                  setAnswer(question.id, option);
                  if (isContextual) notifyAnswerInteraction();
                  // One by one: picking an option grades it right away.
                  if (oneByOne && !submitted && !result) {
                    void checkOne(question.id, () =>
                      gradeQuestion(question, option),
                    );
                  }
                }}
              />
            </div>
          );
        })}
      </div>

      {!submitted ? (
        oneByOne ? (
          <ExerciseOneByOneBar
            checked={currentChecked}
            isLast={isLastQuestion}
            canCheck={currentCanCheck}
            submitting={submitting}
            progressCurrent={endlessEnabled ? batchProgress.current : progressCurrent}
            progressTotal={endlessEnabled ? batchProgress.total : progressTotal}
            onCheck={handleCheckOne}
            onNext={handleNext}
            onViewResults={handleViewResults}
            autoCheck
            endless={
              endlessEnabled
                ? {
                    answeredCount: checkedCount,
                    canFinish: checkedCount > 0,
                    onFinish: finishEndlessRun,
                  }
                : undefined
            }
          />
        ) : (
          <ExerciseSetSubmitBar
            answeredCount={answeredCount}
            totalQuestionCount={totalQuestionCount}
            unansweredCount={unansweredIds.length}
            submitting={submitting}
            onSubmit={handleSubmit}
            onJumpToUnanswered={() => jumpToUnanswered(unansweredIds)}
          />
        )
      ) : (
        <ExerciseReviewPagination
          pagination={reviewPagination}
          onPageChange={goToReviewPage}
        />
      )}
    </div>
  );
}
