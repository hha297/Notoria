"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { ExerciseProgressHeader } from "@/components/exercises/exercise-progress-header";
import { MatchPairsStage } from "@/components/exercises/match-pairs-stage";
import { SessionCompleteCard } from "@/components/exercises/session-complete-card";
import { VocabularyEmpty } from "@/components/exercises/vocabulary-empty";
import { VocabularyFiltersBar } from "@/components/exercises/vocabulary-filters-bar";
import { Button } from "@/components/ui/button";
import {
  buildMatchPairItems,
  buildMatchPairRounds,
  progressionEventAfterPairMatch,
  type MatchPairItem,
} from "@/lib/exercises/match-pairs";
import { scrollToNewExerciseSet } from "@/lib/exercises/scroll-set";
import { shuffleArray } from "@/lib/exercises/utils";
import { usePracticeDeckWords } from "@/hooks/use-practice-deck-words";
import { useRecentSectionPreferences } from "@/hooks/use-recent-section-preferences";
import { filterFlashcardWords } from "@/lib/flashcards/session";
import type { FlashcardFilters, FlashcardWord } from "@/types/flashcards";
import { DEFAULT_FLASHCARD_FILTERS } from "@/types/flashcards";

type MatchPairsSessionProps = {
  workspaceId: string;
  words: FlashcardWord[];
};

type RoundGate = "playing" | "round-complete" | "session-complete";

export function MatchPairsSession({ workspaceId, words }: MatchPairsSessionProps) {
  const t = useTranslations("exercises.matchPairs");
  const tSession = useTranslations("exercises.session");
  const tCommon = useTranslations("common");
  const tFlash = useTranslations("flashcards");
  const [filters, setFilters] = useState<FlashcardFilters>(DEFAULT_FLASHCARD_FILTERS);
  const [rounds, setRounds] = useState<MatchPairItem[][]>([]);
  const [currentRoundIndex, setCurrentRoundIndex] = useState(0);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [roundGate, setRoundGate] = useState<RoundGate>("playing");
  const [sessionComplete, setSessionComplete] = useState(false);
  const wrongTimerRef = useRef<number | null>(null);
  const { recordOutcome, commitAndBeginNext } = useRecentSectionPreferences();
  const { words: deckWords, isLoading: deckLoading } = usePracticeDeckWords(
    workspaceId,
    words,
    filters,
  );

  const clearWrongTimer = useCallback(() => {
    if (wrongTimerRef.current == null) return;
    window.clearTimeout(wrongTimerRef.current);
    wrongTimerRef.current = null;
  }, []);

  const filteredWords = useMemo(
    () => filterFlashcardWords(deckWords, filters),
    [deckWords, filters],
  );
  const poolItems = useMemo(() => buildMatchPairItems(filteredWords), [filteredWords]);
  const createdAtByWordId = useMemo(
    () => new Map(filteredWords.map((word) => [word.id, word.createdAt] as const)),
    [filteredWords],
  );

  const startSession = useCallback(() => {
    const prefs = commitAndBeginNext();
    clearWrongTimer();
    setRounds(
      buildMatchPairRounds(poolItems, {
        getWordId: (item) => item.wordId,
        getCreatedAt: (item) => createdAtByWordId.get(item.wordId),
        softAvoidWordIds: prefs.softAvoidWordIds,
        softPreferWordIds: prefs.softPreferWordIds,
      }),
    );
    setCurrentRoundIndex(0);
    setSelectedWordId(null);
    setMatchedIds(new Set());
    setWrongId(null);
    setRoundGate("playing");
    setSessionComplete(false);
    scrollToNewExerciseSet("match-pairs-set-top");
  }, [clearWrongTimer, commitAndBeginNext, createdAtByWordId, poolItems]);

  useEffect(() => {
    startSession();
  }, [startSession, workspaceId]);

  useEffect(() => () => clearWrongTimer(), [clearWrongTimer]);

  const currentItems = useMemo(
    () => rounds[currentRoundIndex] ?? [],
    [rounds, currentRoundIndex],
  );
  const totalRounds = rounds.length;
  const totalPairs = useMemo(
    () => rounds.reduce((sum, round) => sum + round.length, 0),
    [rounds],
  );
  const matchedBeforeRound = useMemo(
    () =>
      rounds
        .slice(0, currentRoundIndex)
        .reduce((sum, round) => sum + round.length, 0),
    [rounds, currentRoundIndex],
  );
  const overallMatched = matchedBeforeRound + matchedIds.size;

  const wordColumn = useMemo(() => shuffleArray(currentItems), [currentItems]);
  const meaningColumn = useMemo(
    () =>
      shuffleArray(
        currentItems.map((item) => ({ wordId: item.wordId, meaning: item.meaning })),
      ),
    [currentItems],
  );

  const advanceFromGate = () => {
    if (roundGate === "session-complete") {
      setSessionComplete(true);
      return;
    }
    if (roundGate !== "round-complete") return;
    setCurrentRoundIndex((index) =>
      index >= totalRounds - 1 ? index : index + 1,
    );
    setMatchedIds(new Set());
    setSelectedWordId(null);
    setWrongId(null);
    setRoundGate("playing");
    scrollToNewExerciseSet("match-pairs-set-top");
  };

  const handleWordClick = (wordId: string) => {
    if (
      matchedIds.has(wordId) ||
      sessionComplete ||
      roundGate !== "playing"
    ) {
      return;
    }
    setSelectedWordId(wordId);
    setWrongId(null);
  };

  const handleMeaningClick = (wordId: string) => {
    if (
      matchedIds.has(wordId) ||
      !selectedWordId ||
      sessionComplete ||
      roundGate !== "playing"
    ) {
      return;
    }

    if (selectedWordId === wordId) {
      const next = new Set(matchedIds);
      next.add(wordId);
      setMatchedIds(next);
      setSelectedWordId(null);
      setWrongId(null);
      recordOutcome({ wordId, correct: true });

      const event = progressionEventAfterPairMatch({
        matchedCount: next.size,
        roundPairCount: currentItems.length,
        currentRoundIndex,
        totalRounds,
      });
      if (event === "stay") return;
      clearWrongTimer();
      setRoundGate(
        event === "session-complete" ? "session-complete" : "round-complete",
      );
      return;
    }

    recordOutcome({ wordId: selectedWordId, correct: false });
    setWrongId(wordId);
    clearWrongTimer();
    wrongTimerRef.current = window.setTimeout(() => {
      wrongTimerRef.current = null;
      setWrongId(null);
      setSelectedWordId(null);
    }, 700);
  };

  if (words.length === 0) return <VocabularyEmpty variant="no-words" />;
  if (deckLoading) {
    return (
      <div className="space-y-6">
        <VocabularyFiltersBar words={words} workspaceId={workspaceId} filters={filters} onFiltersChange={setFilters} />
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
        <VocabularyFiltersBar words={words} workspaceId={workspaceId} filters={filters} onFiltersChange={setFilters} />
        <div className="empty-state">
          <p className="max-w-md text-muted-foreground">
            {tFlash("recentlyAddedEmpty")}
          </p>
        </div>
      </div>
    );
  }

  if (poolItems.length < 2) {
    return (
      <div className="space-y-6">
        <VocabularyFiltersBar words={words} workspaceId={workspaceId} filters={filters} onFiltersChange={setFilters} />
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

  return (
    <div className="space-y-6">
      <div id="match-pairs-set-top" className="scroll-mt-24" />
      <VocabularyFiltersBar words={words} workspaceId={workspaceId} filters={filters} onFiltersChange={setFilters} />
      {sessionComplete ? (
        <SessionCompleteCard
          title={t("complete")}
          questions={totalPairs}
          correct={totalPairs}
          tryAgainLabel={tSession("tryAgain")}
          onTryAgain={startSession}
        />
      ) : (
        <>
          <ExerciseProgressHeader
            current={overallMatched}
            total={totalPairs}
            progressLabel={t("pairsProgress", {
              matched: overallMatched,
              total: totalPairs,
            })}
            scoreLabel={t("roundProgress", {
              current: totalRounds ? currentRoundIndex + 1 : 0,
              total: totalRounds,
            })}
          />
          <MatchPairsStage
            key={`${currentRoundIndex}-${currentItems.map((item) => item.wordId).join("-")}`}
            roundKey={`${currentRoundIndex}-${currentItems.map((item) => item.wordId).join("-")}`}
            wordColumn={wordColumn}
            meaningColumn={meaningColumn}
            selectedWordId={selectedWordId}
            matchedIds={matchedIds}
            wrongId={wrongId}
            roundLocked={roundGate !== "playing"}
            onWordClick={handleWordClick}
            onMeaningClick={handleMeaningClick}
          />

          {roundGate !== "playing" ? (
            <div className="flex justify-center">
              <Button
                type="button"
                className="h-11 w-full bg-(--exercise-accent) text-background hover:opacity-90 sm:h-9 sm:w-auto"
                onClick={advanceFromGate}
              >
                {roundGate === "session-complete"
                  ? tSession("viewResults")
                  : t("continueRound")}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={startSession}
                className="text-muted-foreground"
              >
                <RotateCcw className="size-4" />
                {tSession("tryAgain")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
