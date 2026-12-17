import { arrayMove } from "@dnd-kit/sortable";

type ExampleLike = {
  id: string;
  meaningId?: string | null;
  sortOrder: number;
};

function isUnassigned(meaningId: string | null | undefined) {
  return meaningId == null || meaningId === "";
}

function normalizeMeaningId(meaningId: string | null | undefined) {
  return meaningId && meaningId.trim() ? meaningId.trim() : null;
}

/** Replace the example subset for one sense (or unassigned) while keeping others. */
export function replaceExamplesForMeaning<T extends ExampleLike>(
  all: T[],
  meaningId: string | null,
  nextForGroup: T[],
): T[] {
  const others = all.filter((example) =>
    meaningId == null
      ? !isUnassigned(example.meaningId)
      : example.meaningId !== meaningId,
  );

  const stamped = nextForGroup.map((example, index) => ({
    ...example,
    meaningId,
    sortOrder: index,
  }));

  return [...others, ...stamped];
}

/**
 * Move an example to `targetMeaningId` (or null for unassigned), optionally
 * placing it at `overExampleId` within that target group.
 */
export function moveExampleToTarget<T extends ExampleLike>(
  all: T[],
  exampleId: string,
  targetMeaningId: string | null,
  overExampleId?: string | null,
): T[] {
  const normalizedTarget = normalizeMeaningId(targetMeaningId);
  const active = all.find((example) => example.id === exampleId);
  if (!active) return all;

  const currentMeaningId = normalizeMeaningId(active.meaningId);

  if (currentMeaningId === normalizedTarget) {
    if (!overExampleId || overExampleId === exampleId) return all;
    const group = all.filter(
      (example) => normalizeMeaningId(example.meaningId) === normalizedTarget,
    );
    const oldIndex = group.findIndex((example) => example.id === exampleId);
    const newIndex = group.findIndex((example) => example.id === overExampleId);
    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      return all;
    }
    return replaceExamplesForMeaning(
      all,
      normalizedTarget,
      arrayMove(group, oldIndex, newIndex),
    );
  }

  const remaining = all.filter((example) => example.id !== exampleId);
  const moved: T = { ...active, meaningId: normalizedTarget };

  if (overExampleId && overExampleId !== exampleId) {
    const overIndex = remaining.findIndex(
      (example) => example.id === overExampleId,
    );
    if (overIndex !== -1) {
      const next = [
        ...remaining.slice(0, overIndex),
        moved,
        ...remaining.slice(overIndex),
      ];
      return next.map((example, index) => ({ ...example, sortOrder: index }));
    }
  }

  return [...remaining, moved].map((example, index) => ({
    ...example,
    sortOrder: index,
  }));
}

export function assignExampleMeaning<T extends ExampleLike>(
  all: T[],
  exampleId: string,
  meaningId: string | null,
): T[] {
  return moveExampleToTarget(all, exampleId, meaningId);
}

export function unassignExamplesForMeaning<T extends ExampleLike>(
  all: T[],
  meaningId: string,
): T[] {
  return all.map((example) =>
    example.meaningId === meaningId
      ? { ...example, meaningId: null }
      : example,
  );
}
