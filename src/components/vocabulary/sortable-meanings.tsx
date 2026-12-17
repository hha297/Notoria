"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  closestCenter,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS, getEventCoordinates } from "@dnd-kit/utilities";
import { GripVertical, Plus, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { VocabularyAiSuggestionCard } from "@/components/vocabulary/ai-suggestion-card";
import { CapitalizedInput } from "@/components/form/capitalized-text";
import { Button } from "@/components/ui/button";
import {
  MeaningUsageChips,
  MeaningUsageTrigger,
} from "@/components/vocabulary/meaning-usage-select";
import { useFocusNewItem } from "@/hooks/use-focus-new-item";
import { useMounted } from "@/hooks/use-mounted";
import {
  countPrimaryMeanings,
  MAX_PRIMARY_MEANINGS,
} from "@/lib/vocabulary/primary-meanings";
import {
  ExampleDragOverlay,
  SortableExamples,
  type ExampleItem,
} from "@/components/vocabulary/sortable-examples";
import { composerStyles } from "@/components/vocabulary/vocabulary-composer";
import { mx } from "@/lib/css-module";
import { sanitizeMeaningSuggestions } from "@/lib/vocabulary/ai-sanitize";
import type { VocabularyMeaningResult } from "@/lib/vocabulary/ai-types";
import {
  isPartialMeaningInput,
  meaningCheckDebounceMs,
} from "@/lib/vocabulary/meaning-ready";
import type { MeaningUsageId } from "@/lib/vocabulary/meaning-usage";
import {
  assignExampleMeaning,
  moveExampleToTarget,
  replaceExamplesForMeaning,
  unassignExamplesForMeaning,
} from "@/lib/vocabulary/replace-examples-for-meaning";
import { cn } from "@/lib/utils";

const MEANING_DROP_PREFIX = "meaning-drop:";
const UNASSIGNED_DROP_ID = "examples-drop:unassigned";

const snapGripToCursor: Modifier = ({
  activatorEvent,
  draggingNodeRect,
  overlayNodeRect,
  transform,
}) => {
  if (!draggingNodeRect || !activatorEvent) return transform;

  const activatorCoordinates = getEventCoordinates(activatorEvent);
  if (!activatorCoordinates) return transform;

  const offsetX = activatorCoordinates.x - draggingNodeRect.left;
  const offsetY = activatorCoordinates.y - draggingNodeRect.top;
  const overlayHeight = overlayNodeRect?.height ?? 42;

  return {
    ...transform,
    x: transform.x + offsetX - 20,
    y: transform.y + offsetY - overlayHeight / 2,
  };
};

type ActiveDrag =
  | { type: "meaning"; id: string }
  | { type: "example"; id: string; meaningId: string | null };

function normalizeMeaningId(meaningId: string | null | undefined) {
  return meaningId && meaningId.trim() ? meaningId.trim() : null;
}

function resolveExampleDropTarget(over: DragEndEvent["over"]) {
  if (!over) return null;
  const overId = String(over.id);
  const overData = over.data.current as
    | { type?: string; meaningId?: string | null }
    | undefined;

  if (overData?.type === "example") {
    const targetMeaningId = normalizeMeaningId(overData.meaningId);
    return {
      meaningId: targetMeaningId,
      overExampleId: overId,
      targetKey: targetMeaningId ?? "unassigned",
    };
  }

  if (overId.startsWith(MEANING_DROP_PREFIX)) {
    const targetMeaningId = overId.slice(MEANING_DROP_PREFIX.length);
    return {
      meaningId: targetMeaningId,
      overExampleId: null,
      targetKey: targetMeaningId,
    };
  }

  if (overId === UNASSIGNED_DROP_ID) {
    return {
      meaningId: null,
      overExampleId: null,
      targetKey: "unassigned",
    };
  }

  return null;
}

/** Silent background meaning check — only after the learner pauses. */
const MEANING_DEBOUNCE_MS = 4_000;
const MEANING_PARTIAL_DEBOUNCE_MS = 5_500;

export type MeaningItem = {
  id: string;
  meaning: string;
  isPrimary: boolean;
  sortOrder: number;
  usageLabels: MeaningUsageId[];
};

type SortableMeaningsProps = {
  meanings: MeaningItem[];
  onChange: (meanings: MeaningItem[]) => void;
  /** Flat example list; filtered/nested under each meaning by meaningId. */
  examples?: ExampleItem[];
  onExamplesChange?: (examples: ExampleItem[]) => void;
  ai?: {
    enabled: boolean;
    word: string;
    language: string;
    partOfSpeech?: string | null;
    examples: string[];
    /** When true, apply the first suggestion without an Accept click. */
    autoApply?: boolean;
    /** When true, skip auto meaning checks (quota exhausted). */
    quotaLocked?: boolean;
  };
};

function MeaningRowShell({
  item,
  index,
  onUpdate,
  onUpdateUsageLabels,
  onBlur,
  onTogglePrimary,
  onRemove,
  canRemove,
  canMarkPrimary,
  placeholder,
  primaryLabel,
  secondaryLabel,
  dragHandle,
  inputRef,
  aiFooter,
  examplesFooter,
  isDropTarget = false,
}: {
  item: MeaningItem;
  index: number;
  onUpdate: (id: string, meaning: string) => void;
  onUpdateUsageLabels: (id: string, usageLabels: MeaningUsageId[]) => void;
  onBlur?: (id: string) => void;
  onTogglePrimary: (id: string) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
  canMarkPrimary: boolean;
  placeholder: string;
  primaryLabel: string;
  secondaryLabel: string;
  dragHandle: ReactNode;
  inputRef?: (node: HTMLInputElement | null) => void;
  aiFooter?: ReactNode;
  examplesFooter?: ReactNode;
  isDropTarget?: boolean;
}) {
  return (
    <div
      data-example-drop-target={isDropTarget ? "true" : undefined}
      className={mx(composerStyles, "vocab-composer-sortable-row")}
    >
      <div
        className={mx(
          composerStyles,
          "vocab-composer-item min-w-0 p-3.5 sm:p-4",
          item.isPrimary ? "vocab-composer-item-primary" : null,
        )}
      >
        <div className={mx(composerStyles, "vocab-meaning-toolbar")}>
          <div className={mx(composerStyles, "vocab-meaning-toolbar-meta")}>
            {dragHandle}
            <span
              className={mx(composerStyles, "vocab-composer-index")}
              aria-hidden
            >
              {index + 1}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onTogglePrimary(item.id)}
              disabled={!item.isPrimary && !canMarkPrimary}
              aria-pressed={item.isPrimary}
              aria-label={item.isPrimary ? primaryLabel : secondaryLabel}
              title={item.isPrimary ? primaryLabel : secondaryLabel}
              className={cn(
                mx(composerStyles, "vocab-composer-icon-btn"),
                "shrink-0 cursor-pointer",
                item.isPrimary &&
                  mx(composerStyles, "vocab-composer-star-primary"),
              )}
            >
              <Star
                className={cn("size-4", item.isPrimary && "fill-current")}
              />
            </Button>
          </div>
          <CapitalizedInput
            ref={inputRef}
            value={item.meaning}
            onChange={(event) => onUpdate(item.id, event.target.value)}
            onBlur={() => onBlur?.(item.id)}
            placeholder={placeholder}
            className={mx(
              composerStyles,
              "vocab-composer-field vocab-meaning-field min-w-0",
            )}
          />
          <div className={mx(composerStyles, "vocab-meaning-usage")}>
            <MeaningUsageTrigger
              value={item.usageLabels}
              onChange={(usageLabels) =>
                onUpdateUsageLabels(item.id, usageLabels)
              }
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemove(item.id)}
            disabled={!canRemove}
            aria-label="Remove meaning"
            className={mx(
              composerStyles,
              "vocab-composer-icon-btn vocab-composer-icon-btn-danger vocab-meaning-delete shrink-0 cursor-pointer",
            )}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
        <MeaningUsageChips
          value={item.usageLabels}
          onChange={(usageLabels) =>
            onUpdateUsageLabels(item.id, usageLabels)
          }
          className="mt-2"
        />
      </div>
      {aiFooter}
      {examplesFooter ? (
        <div
          className={mx(
            composerStyles,
            "vocab-composer-meaning-examples mt-3 border-t border-hairline-cloud/70 px-3 pt-3 pb-3.5 sm:px-3.5 sm:pb-4",
          )}
        >
          {examplesFooter}
        </div>
      ) : null}
    </div>
  );
}

function SortableMeaningRow({
  item,
  index,
  onUpdate,
  onUpdateUsageLabels,
  onBlur,
  onTogglePrimary,
  onRemove,
  canRemove,
  canMarkPrimary,
  placeholder,
  primaryLabel,
  secondaryLabel,
  inputRef,
  aiFooter,
  examplesFooter,
  isExampleDragActive,
  isDropTarget,
}: {
  item: MeaningItem;
  index: number;
  onUpdate: (id: string, meaning: string) => void;
  onUpdateUsageLabels: (id: string, usageLabels: MeaningUsageId[]) => void;
  onBlur?: (id: string) => void;
  onTogglePrimary: (id: string) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
  canMarkPrimary: boolean;
  placeholder: string;
  primaryLabel: string;
  secondaryLabel: string;
  inputRef?: (node: HTMLInputElement | null) => void;
  aiFooter?: ReactNode;
  examplesFooter?: ReactNode;
  isExampleDragActive: boolean;
  isDropTarget: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef: setSortableNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: { type: "meaning" },
  });
  const { setNodeRef: setDropNodeRef } = useDroppable({
    id: `${MEANING_DROP_PREFIX}${item.id}`,
    data: { type: "meaning-drop", meaningId: item.id },
    disabled: !isExampleDragActive,
  });

  function setRowRef(node: HTMLDivElement | null) {
    setSortableNodeRef(node);
    setDropNodeRef(node);
  }

  return (
    <div
      ref={setRowRef}
      style={{
        // Dynamic AI content can change a row's measured height mid-drag. A
        // translate-only transform keeps dnd-kit's temporary scale correction
        // from stretching the complete card and its controls.
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={cn("min-w-0", isDragging && "relative z-20 opacity-80 shadow-md")}
    >
      <MeaningRowShell
        item={item}
        index={index}
        onUpdate={onUpdate}
        onUpdateUsageLabels={onUpdateUsageLabels}
        onBlur={onBlur}
        onTogglePrimary={onTogglePrimary}
        onRemove={onRemove}
        canRemove={canRemove}
        canMarkPrimary={canMarkPrimary}
        placeholder={placeholder}
        primaryLabel={primaryLabel}
        secondaryLabel={secondaryLabel}
        inputRef={inputRef}
        aiFooter={aiFooter}
        examplesFooter={examplesFooter}
        isDropTarget={isDropTarget}
        dragHandle={
          <button
            type="button"
            className={mx(
              composerStyles,
              "vocab-composer-drag cursor-grab touch-none p-1.5 active:cursor-grabbing",
            )}
            {...attributes}
            {...listeners}
            aria-label="Drag to reorder"
          >
            <GripVertical className="size-4" />
          </button>
        }
      />
    </div>
  );
}

export function SortableMeanings({
  meanings,
  onChange,
  examples = [],
  onExamplesChange,
  ai,
}: SortableMeaningsProps) {
  const mounted = useMounted();
  const t = useTranslations("vocabulary");
  const { requestFocus, bindRef } = useFocusNewItem<HTMLInputElement>();
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const [aiState, setAiState] = useState<
    Record<string, { checking: boolean; result: VocabularyMeaningResult | null }>
  >({});
  const meaningsRef = useRef(meanings);
  const aiRef = useRef(ai);
  const checkGeneration = useRef<Record<string, number>>({});
  const debounceTimers = useRef<Record<string, number>>({});
  const inFlightKey = useRef<Record<string, string>>({});
  const skipped = useRef(new Set<string>());
  const lastChecked = useRef(new Set<string>());
  const lastSeenText = useRef<Record<string, string>>({});
  const checkQueue = useRef<string[]>([]);
  const drainingQueue = useRef(false);
  const abortById = useRef<Record<string, AbortController>>({});
  meaningsRef.current = meanings;
  aiRef.current = ai;

  const primaryCount = countPrimaryMeanings(meanings);
  const canMarkPrimary = primaryCount < MAX_PRIMARY_MEANINGS;

  function checkKey(id: string, meaning: string, word: string) {
    const language = aiRef.current?.language ?? "";
    const partOfSpeech = aiRef.current?.partOfSpeech ?? "";
    return `${id}|${meaning.trim().toLowerCase()}|${word.trim().toLowerCase()}|${language}|${partOfSpeech}`;
  }

  function clearAi(id: string) {
    setAiState((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function cancelMeaningCheck(id: string) {
    window.clearTimeout(debounceTimers.current[id]);
    checkGeneration.current[id] = (checkGeneration.current[id] ?? 0) + 1;
    delete inFlightKey.current[id];
    checkQueue.current = checkQueue.current.filter((queuedId) => queuedId !== id);
    abortById.current[id]?.abort();
    delete abortById.current[id];
  }

  async function runMeaningCheck(id: string) {
    const aiNow = aiRef.current;
    const list = meaningsRef.current;
    const item = list.find((meaning) => meaning.id === id);
    const word = aiNow?.word.trim() ?? "";
    const meaning = item?.meaning.trim() ?? "";

    if (!aiNow?.enabled || !item || !word || meaning.length < 2) {
      clearAi(id);
      return;
    }

    const key = checkKey(id, meaning, word);
    if (skipped.current.has(key) || lastChecked.current.has(key)) {
      clearAi(id);
      return;
    }
    if (inFlightKey.current[id] === key) {
      return;
    }

    const generation = checkGeneration.current[id] ?? 0;
    inFlightKey.current[id] = key;
    abortById.current[id]?.abort();
    const controller = new AbortController();
    abortById.current[id] = controller;
    try {
      const response = await fetch("/api/ai/vocabulary/meaning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word,
          meaning,
          language: aiNow.language,
          partOfSpeech: aiNow.partOfSpeech ?? null,
          examples: aiNow.examples,
        }),
        signal: controller.signal,
      });

      if (checkGeneration.current[id] !== generation) return;

      const payload = (await response.json()) as {
        ok: boolean;
        result?: VocabularyMeaningResult;
        code?: string;
      };

      if (!payload.ok || !payload.result) {
        if (payload.code === "AI_CANCELLED") return;
        clearAi(id);
        return;
      }

      lastChecked.current.add(key);

      if (payload.result.isLikelyCorrect === true) {
        clearAi(id);
        return;
      }

      if (payload.result.isLikelyCorrect !== false) {
        clearAi(id);
        return;
      }

      const firstSuggestion = payload.result.suggestions[0]?.meaning?.trim();
      if (aiNow.autoApply && firstSuggestion) {
        lastChecked.current.add(key);
        skipped.current.add(key);
        onChange(
          meaningsRef.current.map((row) =>
            row.id === id ? { ...row, meaning: firstSuggestion } : row,
          ),
        );
        clearAi(id);
        return;
      }

      setAiState((current) => ({
        ...current,
        [id]: { checking: false, result: payload.result ?? null },
      }));
    } catch (error) {
      if (checkGeneration.current[id] !== generation) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      clearAi(id);
    } finally {
      if (abortById.current[id] === controller) {
        delete abortById.current[id];
      }
      if (
        checkGeneration.current[id] === generation &&
        inFlightKey.current[id] === key
      ) {
        delete inFlightKey.current[id];
      }
    }
  }

  const runMeaningCheckRef = useRef(runMeaningCheck);
  runMeaningCheckRef.current = runMeaningCheck;

  async function drainCheckQueue() {
    if (drainingQueue.current) return;
    drainingQueue.current = true;
    try {
      while (checkQueue.current.length > 0) {
        const id = checkQueue.current.shift();
        if (!id) continue;
        await runMeaningCheckRef.current(id);
      }
    } finally {
      drainingQueue.current = false;
      if (checkQueue.current.length > 0) {
        void drainCheckQueue();
      }
    }
  }

  function enqueueMeaningCheck(id: string) {
    if (!checkQueue.current.includes(id)) {
      checkQueue.current.push(id);
    }
    // Keep validation silent — no checking spinner/label while requests run.
    void drainCheckQueue();
  }

  function scheduleMeaningCheck(
    id: string,
    delay?: number,
    options?: { force?: boolean },
  ) {
    if (!aiRef.current?.enabled) return;
    if (aiRef.current?.quotaLocked) return;
    const item = meaningsRef.current.find((row) => row.id === id);
    const text = item?.meaning.trim() ?? "";
    if (!options?.force && isPartialMeaningInput(text)) {
      // Keep waiting while the learner types a partial token; blur forces check.
      delay =
        delay ??
        meaningCheckDebounceMs(
          text,
          MEANING_DEBOUNCE_MS,
          MEANING_PARTIAL_DEBOUNCE_MS,
        );
    } else {
      delay = delay ?? MEANING_DEBOUNCE_MS;
    }
    window.clearTimeout(debounceTimers.current[id]);
    debounceTimers.current[id] = window.setTimeout(() => {
      const latest =
        meaningsRef.current.find((row) => row.id === id)?.meaning.trim() ?? "";
      if (!options?.force && isPartialMeaningInput(latest)) {
        scheduleMeaningCheck(id);
        return;
      }
      enqueueMeaningCheck(id);
    }, delay);
  }

  useEffect(() => {
    if (!ai?.enabled || !ai.word.trim()) return;

    for (const item of meanings) {
      const text = item.meaning.trim();
      const previous = lastSeenText.current[item.id];
      if (text === previous) continue;
      lastSeenText.current[item.id] = text;

      if (text.length < 2) {
        window.clearTimeout(debounceTimers.current[item.id]);
        cancelMeaningCheck(item.id);
        continue;
      }

      const key = checkKey(item.id, text, ai.word);
      if (skipped.current.has(key) || lastChecked.current.has(key)) continue;
      // Superseded input: abort in-flight provider call for this row only.
      abortById.current[item.id]?.abort();
      delete abortById.current[item.id];
      checkGeneration.current[item.id] =
        (checkGeneration.current[item.id] ?? 0) + 1;
      scheduleMeaningCheck(item.id);
    }
  }, [meanings, ai?.enabled, ai?.word, ai?.language, ai?.partOfSpeech]);

  useEffect(() => {
    if (!ai?.enabled) return;

    const word = ai.word.trim();
    if (!word) return;

    for (const item of meaningsRef.current) {
      if (item.meaning.trim().length < 2) continue;
      const key = checkKey(item.id, item.meaning, word);
      if (skipped.current.has(key) || lastChecked.current.has(key)) continue;
      scheduleMeaningCheck(item.id);
    }
  }, [ai?.enabled, ai?.word, ai?.language, ai?.partOfSpeech]);

  function updateMeaning(id: string, meaning: string) {
    cancelMeaningCheck(id);
    clearAi(id);
    onChange(
      meanings.map((item) =>
        item.id === id ? { ...item, meaning } : item,
      ),
    );
    scheduleMeaningCheck(id);
  }

  function updateUsageLabels(id: string, usageLabels: MeaningUsageId[]) {
    onChange(
      meanings.map((item) =>
        item.id === id ? { ...item, usageLabels } : item,
      ),
    );
  }

  function handleMeaningBlur(id: string) {
    scheduleMeaningCheck(id, 150, { force: true });
  }

  useEffect(() => {
    return () => {
      for (const id of Object.keys(abortById.current)) {
        abortById.current[id]?.abort();
      }
      abortById.current = {};
    };
  }, []);

  function skipAi(id: string, meaning: string) {
    skipped.current.add(checkKey(id, meaning, ai?.word ?? ""));
    cancelMeaningCheck(id);
    clearAi(id);
  }

  function acceptAi(id: string, nextMeaning: string) {
    skipped.current.add(checkKey(id, nextMeaning, ai?.word ?? ""));
    lastChecked.current.add(checkKey(id, nextMeaning, ai?.word ?? ""));
    cancelMeaningCheck(id);
    clearAi(id);
    onChange(
      meanings.map((item) =>
        item.id === id ? { ...item, meaning: nextMeaning } : item,
      ),
    );
  }

  function meaningAiFooter(item: MeaningItem) {
    const state = aiState[item.id];
    if (!ai?.enabled) return null;
    if (!state?.result || state.result.isLikelyCorrect !== false) return null;

    const suggestion = sanitizeMeaningSuggestions(
      ai.word,
      item.meaning,
      state.result.suggestions,
      {
        wordLanguage: state.result.wordLanguage,
        meaningLanguage: state.result.meaningLanguage,
      },
    )[0];

    return (
      <VocabularyAiSuggestionCard
        body={
          state.result.explanation?.trim() ||
          t("aiMeaningMismatch", {
            meaning: item.meaning.trim(),
            word: ai.word.trim(),
          })
        }
        suggestionLabel={suggestion?.meaning}
        acceptLabel={
          suggestion
            ? t("aiUseWord", { word: suggestion.meaning })
            : undefined
        }
        onAccept={
          suggestion
            ? () => acceptAi(item.id, suggestion.meaning)
            : undefined
        }
        onSkip={() => skipAi(item.id, item.meaning)}
      />
    );
  }

  const collisionDetection: CollisionDetection = (args) => {
    const activeType = (args.active.data.current as { type?: string } | undefined)
      ?.type;
    const meaningIds = new Set(meanings.map((item) => item.id));

    if (activeType === "meaning") {
      const meaningContainers = args.droppableContainers.filter((container) =>
        meaningIds.has(String(container.id)),
      );
      return closestCenter({
        ...args,
        droppableContainers: meaningContainers,
      });
    }

    if (activeType === "example") {
      const exampleAndZoneContainers = args.droppableContainers.filter(
        (container) => !meaningIds.has(String(container.id)),
      );
      if (!args.pointerCoordinates) {
        return closestCorners({
          ...args,
          droppableContainers: exampleAndZoneContainers,
        });
      }
      const pointerHits = pointerWithin({
        ...args,
        droppableContainers: exampleAndZoneContainers,
      });
      if (pointerHits.length === 0) return [];
      const exampleIds = new Set(examples.map((item) => item.id));
      const exampleHits = pointerHits.filter((hit) =>
        exampleIds.has(String(hit.id)),
      );
      return exampleHits.length > 0 ? exampleHits : pointerHits;
    }

    return closestCenter(args);
  };

  function handleDragStart(event: DragStartEvent) {
    const data = event.active.data.current as
      | { type?: string; meaningId?: string | null }
      | undefined;
    if (data?.type === "example") {
      setActiveDrag({
        type: "example",
        id: String(event.active.id),
        meaningId: normalizeMeaningId(data.meaningId),
      });
    } else {
      setActiveDrag({
        type: "meaning",
        id: String(event.active.id),
      });
    }
    setDropTargetKey(null);
  }

  function handleDragOver(event: DragOverEvent) {
    if (activeDrag?.type !== "example") {
      if (dropTargetKey !== null) setDropTargetKey(null);
      return;
    }

    const target = resolveExampleDropTarget(event.over);
    if (!target || target.meaningId === activeDrag.meaningId) {
      if (dropTargetKey !== null) setDropTargetKey(null);
      return;
    }

    if (dropTargetKey !== target.targetKey) {
      setDropTargetKey(target.targetKey);
    }
  }

  function handleDragCancel() {
    setActiveDrag(null);
    setDropTargetKey(null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const currentDrag = activeDrag;
    setActiveDrag(null);
    setDropTargetKey(null);

    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current as { type?: string } | undefined;
    if (activeData?.type === "example" || currentDrag?.type === "example") {
      if (!onExamplesChange) return;
      const target = resolveExampleDropTarget(over);
      if (!target) return;
      onExamplesChange(
        moveExampleToTarget(
          examples,
          String(active.id),
          target.meaningId,
          target.overExampleId,
        ),
      );
      return;
    }

    if (active.id === over.id) return;
    const oldIndex = meanings.findIndex((item) => item.id === active.id);
    const newIndex = meanings.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(meanings, oldIndex, newIndex).map(
      (item, index) => ({
        ...item,
        sortOrder: index,
      }),
    );

    onChange(reordered);
  }

  function addMeaning() {
    const id = crypto.randomUUID();
    requestFocus(id);
    onChange([
      ...meanings,
      {
        id,
        meaning: "",
        isPrimary: primaryCount === 0,
        sortOrder: meanings.length,
        usageLabels: [],
      },
    ]);
  }

  function togglePrimary(id: string) {
    const target = meanings.find((item) => item.id === id);
    if (!target) return;

    if (target.isPrimary) {
      if (primaryCount <= 1) {
        toast.error(t("primaryMeaningRequired"));
        return;
      }
      onChange(
        meanings.map((item) =>
          item.id === id ? { ...item, isPrimary: false } : item,
        ),
      );
      return;
    }

    if (!canMarkPrimary) {
      toast.error(t("primaryMeaningLimit", { max: MAX_PRIMARY_MEANINGS }));
      return;
    }

    onChange(
      meanings.map((item) =>
        item.id === id ? { ...item, isPrimary: true } : item,
      ),
    );
  }

  function removeMeaning(id: string) {
    const remaining = meanings.filter((item) => item.id !== id);
    if (
      remaining.length > 0 &&
      countPrimaryMeanings(remaining) === 0
    ) {
      remaining[0] = { ...remaining[0]!, isPrimary: true };
    }

    onChange(
      remaining.map((item, index) => ({ ...item, sortOrder: index })),
    );
    if (onExamplesChange) {
      onExamplesChange(unassignExamplesForMeaning(examples, id));
    }
  }

  const meaningOptions = meanings.map((item) => ({
    id: item.id,
    meaning: item.meaning,
    isPrimary: item.isPrimary,
  }));

  function handleAssignExampleMeaning(
    exampleId: string,
    targetMeaningId: string | null,
  ) {
    if (!onExamplesChange) return;
    onExamplesChange(
      assignExampleMeaning(examples, exampleId, targetMeaningId),
    );
  }

  function examplesFooterFor(meaningId: string) {
    if (!onExamplesChange) return null;
    const group = examples.filter((example) => example.meaningId === meaningId);
    return (
      <SortableExamples
        compact
        sharedDnd
        allowEmpty
        meaningId={meaningId}
        meaningOptions={meaningOptions}
        onAssignMeaning={handleAssignExampleMeaning}
        dndId={`vocabulary-examples-${meaningId}`}
        title={t("examples")}
        emptyLabel={t("noExamplesForMeaning")}
        examples={group}
        onChange={(next) =>
          onExamplesChange(
            replaceExamplesForMeaning(examples, meaningId, next),
          )
        }
      />
    );
  }

  const unassignedExamples = examples.filter(
    (example) => example.meaningId == null || example.meaningId === "",
  );
  const isExampleDragActive = activeDrag?.type === "example";
  const activeDraggedExample =
    activeDrag?.type === "example"
      ? (examples.find((item) => item.id === activeDrag.id) ?? null)
      : null;

  const { setNodeRef: setUnassignedDropRef } = useDroppable({
    id: UNASSIGNED_DROP_ID,
    data: { type: "unassigned-drop" },
    disabled: !isExampleDragActive || unassignedExamples.length === 0,
  });

  const list = (
    <div className="space-y-3">
      {meanings.map((item, index) =>
        mounted ? (
          <SortableMeaningRow
            key={item.id}
            item={item}
            index={index}
            onUpdate={updateMeaning}
            onUpdateUsageLabels={updateUsageLabels}
            onBlur={handleMeaningBlur}
            onTogglePrimary={togglePrimary}
            onRemove={removeMeaning}
            canRemove={meanings.length > 1}
            canMarkPrimary={canMarkPrimary}
            placeholder={t("meaningPlaceholder")}
            primaryLabel={t("primaryMeaning")}
            secondaryLabel={t("markAsPrimary")}
            inputRef={bindRef(item.id)}
            aiFooter={meaningAiFooter(item)}
            examplesFooter={examplesFooterFor(item.id)}
            isExampleDragActive={isExampleDragActive}
            isDropTarget={dropTargetKey === item.id}
          />
        ) : (
          <MeaningRowShell
            key={item.id}
            item={item}
            index={index}
            onUpdate={updateMeaning}
            onUpdateUsageLabels={updateUsageLabels}
            onBlur={handleMeaningBlur}
            onTogglePrimary={togglePrimary}
            onRemove={removeMeaning}
            canRemove={meanings.length > 1}
            canMarkPrimary={canMarkPrimary}
            placeholder={t("meaningPlaceholder")}
            primaryLabel={t("primaryMeaning")}
            secondaryLabel={t("markAsPrimary")}
            inputRef={bindRef(item.id)}
            aiFooter={meaningAiFooter(item)}
            examplesFooter={examplesFooterFor(item.id)}
            dragHandle={
              <span
                className={mx(composerStyles, "vocab-composer-drag p-1.5")}
              >
                <GripVertical className="size-4" />
              </span>
            }
          />
        ),
      )}
    </div>
  );

  const unassignedSection =
    onExamplesChange && unassignedExamples.length > 0 ? (
      <div
        ref={mounted ? setUnassignedDropRef : undefined}
        data-example-drop-target={
          dropTargetKey === "unassigned" ? "true" : undefined
        }
        className={cn(
          mx(composerStyles, "vocab-unassigned-board"),
          "mt-5 rounded-xl border border-dashed border-hairline-cloud/90 p-3.5 sm:p-4",
        )}
      >
        <p className="mb-1 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          {t("unassignedExamples")}
        </p>
        <p className="mb-3 text-sm text-muted-foreground">
          {t("unassignedExamplesHint")}
        </p>
        <SortableExamples
          compact
          sharedDnd
          hideTitle
          allowEmpty
          meaningId={null}
          meaningOptions={meaningOptions}
          onAssignMeaning={handleAssignExampleMeaning}
          dndId="vocabulary-examples-unassigned"
          examples={unassignedExamples}
          onChange={(next) =>
            onExamplesChange(replaceExamplesForMeaning(examples, null, next))
          }
        />
      </div>
    ) : null;

  return (
    <div className={mx(composerStyles, "vocab-composer-block")}>
      <div className={mx(composerStyles, "vocab-composer-section-head")}>
        <div className={mx(composerStyles, "vocab-composer-section-copy")}>
          <h3 className={mx(composerStyles, "vocab-composer-section-title")}>
            {t("meanings")}
          </h3>
          <p className={mx(composerStyles, "vocab-composer-section-hint")}>
            {t("primaryMeaningHint", { max: MAX_PRIMARY_MEANINGS })}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={addMeaning}
          className={mx(
            composerStyles,
            "vocab-composer-add vocab-composer-add-nested",
          )}
        >
          <Plus className="size-4" />
          {t("addMeaning")}
        </Button>
      </div>

      {mounted ? (
        <DndContext
          id="vocabulary-meanings"
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <SortableContext
            items={meanings.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            {list}
          </SortableContext>
          {unassignedSection}
          {createPortal(
            <DragOverlay
              zIndex={100}
              dropAnimation={null}
              modifiers={[snapGripToCursor]}
            >
              {activeDraggedExample ? (
                <ExampleDragOverlay
                  item={activeDraggedExample}
                  placeholder={t("examplePlaceholder")}
                />
              ) : null}
            </DragOverlay>,
            document.body,
          )}
        </DndContext>
      ) : (
        <>
          {list}
          {unassignedSection}
        </>
      )}
    </div>
  );
}
