/**
 * "One by one" practice keeps going in rolling batches instead of stopping at a
 * fixed set size: words answered correctly are skipped, words answered wrong
 * come back in the next batch, and the run ends when the learner stops or every
 * available word has been answered correctly.
 */

export const ENDLESS_BATCH_SIZE = 20;

const ID_SUFFIX_SEPARATOR = "~";

type WithId = { id: string };

type ResultLike = { correct: boolean; unanswered: boolean };

/** Strip the `~n` suffix added when a word is asked again in the same run. */
export function baseExerciseId(id: string): string {
  const index = id.lastIndexOf(ID_SUFFIX_SEPARATOR);
  return index < 0 ? id : id.slice(0, index);
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex]!, next[index]!];
  }
  return next;
}

/**
 * Latest outcome per word for answered questions, in question order.
 * `true` = last answer correct, `false` = last answer wrong.
 */
export function collectRunOutcomes<T extends WithId>(
  items: readonly T[],
  results: Readonly<Record<string, ResultLike | undefined>>,
  getWordId: (item: T) => string,
): Map<string, boolean> {
  const outcomes = new Map<string, boolean>();
  for (const item of items) {
    const result = results[item.id];
    if (!result || result.unanswered) continue;
    outcomes.set(getWordId(item), result.correct);
  }
  return outcomes;
}

export type EndlessBatchInput<T extends WithId> = {
  /** Every question the learner could still be asked (one or more per word). */
  pool: readonly T[];
  getWordId: (item: T) => string;
  /** Latest outcome per word answered in this run. */
  outcomes: ReadonlyMap<string, boolean>;
  /** Question ids already on the list (retries get a fresh `~n` id). */
  usedIds: ReadonlySet<string>;
  /** Optional sentence/prompt key so a retry prefers a different sentence. */
  getItemKey?: (item: T) => string;
  shownKeys?: ReadonlySet<string>;
  batchSize?: number;
  random?: () => number;
};

/**
 * Next batch of an endless run. One question per word, wrong words first,
 * then words not asked yet. Words already answered correctly are skipped.
 * Returns [] when nothing is left to practice.
 */
export function pickEndlessBatch<T extends WithId>({
  pool,
  getWordId,
  outcomes,
  usedIds,
  getItemKey,
  shownKeys,
  batchSize = ENDLESS_BATCH_SIZE,
  random = Math.random,
}: EndlessBatchInput<T>): T[] {
  if (pool.length === 0 || batchSize <= 0) return [];

  const byWord = new Map<string, T[]>();
  for (const item of pool) {
    const wordId = getWordId(item);
    if (outcomes.get(wordId) === true) continue;
    const list = byWord.get(wordId);
    if (list) list.push(item);
    else byWord.set(wordId, [item]);
  }

  const wrong: T[] = [];
  const unseen: T[] = [];
  for (const [wordId, candidates] of byWord) {
    const ordered = shuffle(candidates, random);
    const fresh = getItemKey
      ? ordered.find((item) => !shownKeys?.has(getItemKey(item)))
      : undefined;
    const chosen = fresh ?? ordered[0]!;
    if (outcomes.get(wordId) === false) wrong.push(chosen);
    else unseen.push(chosen);
  }

  const picked = [
    ...shuffle(wrong, random),
    ...shuffle(unseen, random),
  ].slice(0, batchSize);

  const taken = new Set(usedIds);
  const batch = picked.map((item) => {
    let id = item.id;
    for (let attempt = 2; taken.has(id); attempt += 1) {
      id = `${item.id}${ID_SUFFIX_SEPARATOR}${attempt}`;
    }
    taken.add(id);
    return id === item.id ? item : { ...item, id };
  });

  return shuffle(batch, random);
}

/** Position inside the current batch — never the size of the whole run. */
export function endlessBatchProgress(
  batchStarts: readonly number[],
  cursor: number,
  total: number,
): { current: number; total: number } {
  if (total <= 0) return { current: 0, total: 0 };
  let start = 0;
  let end = total;
  for (let index = 0; index < batchStarts.length; index += 1) {
    const candidate = batchStarts[index]!;
    if (candidate <= cursor) {
      start = candidate;
      end = batchStarts[index + 1] ?? total;
    }
  }
  const size = Math.max(1, Math.min(end, total) - start);
  const current = Math.min(size, Math.max(1, cursor - start + 1));
  return { current, total: size };
}

/** Ids that were actually checked, in list order. */
export function checkedQuestionIds(
  ids: readonly string[],
  results: Readonly<Record<string, ResultLike | undefined>>,
): string[] {
  return ids.filter((id) => results[id] != null);
}
