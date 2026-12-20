import { describe, expect, it } from "vitest";
import {
  baseExerciseId,
  checkedQuestionIds,
  collectRunOutcomes,
  endlessBatchProgress,
  pickEndlessBatch,
} from "@/lib/exercises/endless-run";

type Item = { id: string; wordId: string; key?: string };

const pool: Item[] = Array.from({ length: 50 }, (_, index) => ({
  id: `w${index}-q`,
  wordId: `w${index}`,
}));

describe("pickEndlessBatch", () => {
  it("returns a full batch of unseen words, one per word", () => {
    const batch = pickEndlessBatch({
      pool,
      getWordId: (item) => item.wordId,
      outcomes: new Map(),
      usedIds: new Set(),
    });
    expect(batch).toHaveLength(20);
    expect(new Set(batch.map((item) => item.wordId)).size).toBe(20);
  });

  it("skips words answered correctly and brings wrong words back first", () => {
    const outcomes = new Map<string, boolean>([
      ["w0", true],
      ["w1", false],
    ]);
    const batch = pickEndlessBatch({
      pool: pool.slice(0, 3),
      getWordId: (item) => item.wordId,
      outcomes,
      usedIds: new Set(["w0-q", "w1-q"]),
    });
    expect(batch.map((item) => item.wordId).sort()).toEqual(["w1", "w2"]);
    const retry = batch.find((item) => item.wordId === "w1")!;
    expect(retry.id).toBe("w1-q~2");
    expect(baseExerciseId(retry.id)).toBe("w1-q");
  });

  it("gives a unique id to every repeat of the same question", () => {
    const batch = pickEndlessBatch({
      pool: [{ id: "a", wordId: "a" }],
      getWordId: (item) => item.wordId,
      outcomes: new Map([["a", false]]),
      usedIds: new Set(["a", "a~2"]),
    });
    expect(batch.map((item) => item.id)).toEqual(["a~3"]);
  });

  it("ends when every word is already correct", () => {
    const outcomes = new Map(pool.map((item) => [item.wordId, true] as const));
    expect(
      pickEndlessBatch({
        pool,
        getWordId: (item) => item.wordId,
        outcomes,
        usedIds: new Set(),
      }),
    ).toEqual([]);
  });

  it("prefers a sentence that was not shown yet for a repeated word", () => {
    const sentences: Item[] = [
      { id: "w-0", wordId: "w", key: "one" },
      { id: "w-1", wordId: "w", key: "two" },
    ];
    for (let run = 0; run < 20; run += 1) {
      const [picked] = pickEndlessBatch({
        pool: sentences,
        getWordId: (item) => item.wordId,
        outcomes: new Map([["w", false]]),
        usedIds: new Set(["w-0"]),
        getItemKey: (item) => item.key!,
        shownKeys: new Set(["one"]),
      });
      expect(picked!.key).toBe("two");
    }
  });
});

describe("collectRunOutcomes", () => {
  it("keeps the latest outcome per word and ignores unanswered", () => {
    const items = [
      { id: "a1", wordId: "a" },
      { id: "a2", wordId: "a" },
      { id: "b1", wordId: "b" },
    ];
    const outcomes = collectRunOutcomes(
      items,
      {
        a1: { correct: false, unanswered: false },
        a2: { correct: true, unanswered: false },
        b1: { correct: false, unanswered: true },
      },
      (item) => item.wordId,
    );
    expect(outcomes.get("a")).toBe(true);
    expect(outcomes.has("b")).toBe(false);
  });
});

describe("endlessBatchProgress", () => {
  it("counts inside the current batch only", () => {
    expect(endlessBatchProgress([0], 0, 20)).toEqual({ current: 1, total: 20 });
    expect(endlessBatchProgress([0, 20], 20, 40)).toEqual({
      current: 1,
      total: 20,
    });
    expect(endlessBatchProgress([0, 20, 40], 45, 47)).toEqual({
      current: 6,
      total: 7,
    });
  });
});

describe("checkedQuestionIds", () => {
  it("keeps only checked questions", () => {
    expect(
      checkedQuestionIds(["a", "b", "c"], {
        a: { correct: true, unanswered: false },
        c: { correct: false, unanswered: false },
      }),
    ).toEqual(["a", "c"]);
  });
});
