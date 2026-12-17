"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  GripVertical,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  CapitalizedInput,
  CapitalizedTextarea,
} from "@/components/form/capitalized-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { composerStyles } from "@/components/vocabulary/vocabulary-composer";
import { useFocusNewItem } from "@/hooks/use-focus-new-item";
import { useMounted } from "@/hooks/use-mounted";
import { mx } from "@/lib/css-module";
import { cn } from "@/lib/utils";

export type ExampleItem = {
  id: string;
  /** Null / undefined = word-level (unassigned) example. */
  meaningId?: string | null;
  sentence: string;
  meaning: string;
  notes: string;
  sortOrder: number;
};

type ExamplePatch = Partial<
  Pick<ExampleItem, "sentence" | "meaning" | "notes" | "meaningId">
>;

export type ExampleMeaningOption = {
  id: string;
  meaning: string;
  isPrimary?: boolean;
};

type SortableExamplesProps = {
  examples: ExampleItem[];
  onChange: (examples: ExampleItem[]) => void;
  /** Stamp new examples with this sense id (null = unassigned). */
  meaningId?: string | null;
  /** Available meanings to assign/move an example to. */
  meaningOptions?: ExampleMeaningOption[];
  onAssignMeaning?: (exampleId: string, meaningId: string | null) => void;
  /** When true, examples participate in a parent DndContext instead of creating their own. */
  sharedDnd?: boolean;
  /** Allow zero examples (nested under a meaning). */
  allowEmpty?: boolean;
  /** Compact nested layout without the large section chrome. */
  compact?: boolean;
  /** Hide the section title (e.g. unassigned board already has its own heading). */
  hideTitle?: boolean;
  title?: string;
  emptyLabel?: string;
  dndId?: string;
};

function ExampleRowShell({
  item,
  index,
  onUpdate,
  onRemove,
  canRemove,
  placeholder,
  dragHandle,
  expanded,
  onToggleExpanded,
  detailsOpen,
  onToggleDetails,
  inputRef,
  meaningOptions,
  onAssignMeaning,
}: {
  item: ExampleItem;
  index: number;
  onUpdate: (id: string, patch: ExamplePatch) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
  placeholder: string;
  dragHandle: ReactNode;
  expanded: boolean;
  onToggleExpanded: () => void;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  inputRef?: (node: HTMLInputElement | null) => void;
  meaningOptions?: ExampleMeaningOption[];
  onAssignMeaning?: (exampleId: string, meaningId: string | null) => void;
}) {
  const t = useTranslations("vocabulary");
  const hasDetails = Boolean(item.meaning.trim() || item.notes.trim());
  const preview = item.sentence.trim() || placeholder;
  const currentMeaningId = item.meaningId?.trim() ? item.meaningId.trim() : null;
  const isUnassigned = currentMeaningId === null;
  const canAssign = Boolean(
    onAssignMeaning && meaningOptions && meaningOptions.length > 0,
  );

  return (
    <div className={mx(composerStyles, "vocab-composer-item")}>
      <div
        className={cn(
          mx(composerStyles, "vocab-example-toolbar"),
          "p-3.5 sm:p-4",
          !expanded && "items-center",
        )}
      >
        <div className={mx(composerStyles, "vocab-example-toolbar-meta")}>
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
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            aria-label={expanded ? t("collapseExample") : t("expandExample")}
            className={mx(composerStyles, "vocab-composer-icon-btn shrink-0")}
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                expanded ? "rotate-0" : "-rotate-90",
              )}
            />
          </Button>
        </div>
        {expanded ? (
          <CapitalizedInput
            ref={inputRef}
            value={item.sentence}
            onChange={(event) =>
              onUpdate(item.id, { sentence: event.target.value })
            }
            placeholder={placeholder}
            className={mx(composerStyles, "vocab-composer-field min-w-0 flex-1")}
            aria-label={`${t("examples")} ${index + 1}`}
          />
        ) : (
          <button
            type="button"
            onClick={onToggleExpanded}
            className="min-w-0 flex-1 truncate rounded-md px-1 py-1.5 text-left text-sm text-ink hover:bg-surface-hover/40"
            title={preview}
          >
            <span
              className={cn(
                "block truncate",
                !item.sentence.trim() && "text-muted-foreground",
              )}
            >
              {preview}
            </span>
          </button>
        )}
        <div className={mx(composerStyles, "vocab-example-toolbar-actions")}>
          {canAssign ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                type="button"
                aria-label={t("assignExampleMeaning")}
                title={t("assignExampleMeaning")}
                className={cn(
                  mx(composerStyles, "vocab-composer-icon-btn"),
                  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md",
                )}
              >
                <ArrowRightLeft className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="w-auto min-w-56 max-w-[min(22rem,calc(100dvw-1.5rem))]"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    {t("assignExampleMeaning")}
                  </DropdownMenuLabel>
                  {meaningOptions!.map((option, optionIndex) => {
                    const isCurrent = currentMeaningId === option.id;
                    const label =
                      option.meaning.trim() || t("meaningPlaceholder");
                    return (
                      <DropdownMenuItem
                        key={option.id}
                        disabled={isCurrent}
                        onClick={() => onAssignMeaning!(item.id, option.id)}
                        className="gap-2"
                      >
                        <span
                          className={mx(
                            composerStyles,
                            "vocab-composer-index shrink-0",
                          )}
                          aria-hidden
                        >
                          {optionIndex + 1}
                        </span>
                        {option.isPrimary ? (
                          <Star
                            className="size-3.5 shrink-0 fill-current text-amber-500"
                            aria-hidden
                          />
                        ) : null}
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        {isCurrent ? (
                          <Check
                            className="ml-auto size-4 shrink-0"
                            aria-hidden
                          />
                        ) : null}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuGroup>
                {!isUnassigned ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onAssignMeaning!(item.id, null)}
                      className="text-muted-foreground"
                    >
                      {t("unassignedExamples")}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemove(item.id)}
            disabled={!canRemove}
            aria-label={t("removeExample")}
            className={mx(
              composerStyles,
              "vocab-composer-icon-btn vocab-composer-icon-btn-danger shrink-0",
            )}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {expanded ? (
        <>
          <div className="flex px-3.5 pb-3.5 sm:px-4 sm:pb-4">
            <button
              type="button"
              onClick={onToggleDetails}
              className={mx(composerStyles, "vocab-composer-details-toggle")}
              aria-expanded={detailsOpen}
            >
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  detailsOpen ? "rotate-0" : "-rotate-90",
                )}
              />
              {t("exampleDetails")}
              {hasDetails && !detailsOpen ? (
                <span
                  className={mx(composerStyles, "vocab-composer-details-badge")}
                >
                  {t("exampleDetailsFilled")}
                </span>
              ) : null}
            </button>
          </div>

          {detailsOpen ? (
            <div
              className={mx(
                composerStyles,
                "vocab-composer-details space-y-3 px-3 py-3",
              )}
            >
              <div className="space-y-1.5">
                <Label
                  htmlFor={`example-meaning-${item.id}`}
                  className={mx(
                    composerStyles,
                    "vocab-composer-kicker text-[0.8rem] font-semibold tracking-[0.14em] uppercase",
                  )}
                >
                  {t("exampleMeaning")}{" "}
                  <span className="font-normal tracking-normal text-muted-foreground normal-case">
                    ({t("optional")})
                  </span>
                </Label>
                <CapitalizedTextarea
                  id={`example-meaning-${item.id}`}
                  value={item.meaning}
                  onChange={(event) =>
                    onUpdate(item.id, { meaning: event.target.value })
                  }
                  placeholder={t("exampleMeaningPlaceholder")}
                  className={mx(composerStyles, "vocab-composer-field min-h-16")}
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor={`example-notes-${item.id}`}
                  className={mx(
                    composerStyles,
                    "vocab-composer-kicker text-[0.8rem] font-semibold tracking-[0.14em] uppercase",
                  )}
                >
                  {t("exampleNotes")}{" "}
                  <span className="font-normal tracking-normal text-muted-foreground normal-case">
                    ({t("optional")})
                  </span>
                </Label>
                <CapitalizedTextarea
                  id={`example-notes-${item.id}`}
                  value={item.notes}
                  onChange={(event) =>
                    onUpdate(item.id, { notes: event.target.value })
                  }
                  placeholder={t("exampleNotesPlaceholder")}
                  className={mx(composerStyles, "vocab-composer-field min-h-14")}
                />
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function ExampleDragOverlay({
  item,
  placeholder,
}: {
  item: ExampleItem;
  placeholder: string;
}) {
  const preview = item.sentence.trim() || placeholder;
  return (
    <div className="flex max-w-sm cursor-grabbing items-center gap-2.5 rounded-xl border border-page-accent-border bg-card px-3.5 py-2.5 shadow-lg">
      <GripVertical className="size-4 shrink-0 text-muted-foreground" />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm text-ink",
          !item.sentence.trim() && "text-muted-foreground",
        )}
      >
        {preview}
      </span>
    </div>
  );
}

function SortableExampleRow({
  item,
  index,
  onUpdate,
  onRemove,
  canRemove,
  placeholder,
  expanded,
  onToggleExpanded,
  detailsOpen,
  onToggleDetails,
  inputRef,
  meaningOptions,
  onAssignMeaning,
  sharedDnd,
}: {
  item: ExampleItem;
  index: number;
  onUpdate: (id: string, patch: ExamplePatch) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
  placeholder: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  inputRef?: (node: HTMLInputElement | null) => void;
  meaningOptions?: ExampleMeaningOption[];
  onAssignMeaning?: (exampleId: string, meaningId: string | null) => void;
  sharedDnd: boolean;
}) {
  const normalizedMeaningId = item.meaningId?.trim()
    ? item.meaningId.trim()
    : null;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: { type: "example", meaningId: normalizedMeaningId },
  });

  return (
    <div
      ref={setNodeRef}
      style={
        sharedDnd && isDragging
          ? undefined
          : {
              transform: CSS.Translate.toString(transform),
              transition,
            }
      }
      className={cn(
        "min-w-0",
        isDragging &&
          (sharedDnd ? "opacity-35" : "relative z-20 opacity-80 shadow-md"),
      )}
    >
      <ExampleRowShell
        item={item}
        index={index}
        onUpdate={onUpdate}
        onRemove={onRemove}
        canRemove={canRemove}
        placeholder={placeholder}
        expanded={expanded}
        onToggleExpanded={onToggleExpanded}
        detailsOpen={detailsOpen}
        onToggleDetails={onToggleDetails}
        inputRef={inputRef}
        meaningOptions={meaningOptions}
        onAssignMeaning={onAssignMeaning}
        dragHandle={
          <button
            type="button"
            className={mx(
              composerStyles,
              "vocab-composer-drag mt-1 cursor-grab touch-none p-1.5 active:cursor-grabbing sm:mt-0",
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

export function SortableExamples({
  examples,
  onChange,
  meaningId = null,
  meaningOptions,
  onAssignMeaning,
  sharedDnd = false,
  allowEmpty = false,
  compact = false,
  hideTitle = false,
  title,
  emptyLabel,
  dndId = "vocabulary-examples",
}: SortableExamplesProps) {
  const mounted = useMounted();
  const t = useTranslations("vocabulary");
  const { requestFocus, bindRef } = useFocusNewItem<HTMLInputElement>();
  const [expandedById, setExpandedById] = useState<Record<string, boolean>>(
    () => Object.fromEntries(examples.map((item) => [item.id, true])),
  );
  const [openDetails, setOpenDetails] = useState<Record<string, boolean>>(
    () => Object.fromEntries(examples.map((item) => [item.id, true])),
  );
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = examples.findIndex((item) => item.id === active.id);
    const newIndex = examples.findIndex((item) => item.id === over.id);
    onChange(
      arrayMove(examples, oldIndex, newIndex).map((item, index) => ({
        ...item,
        sortOrder: index,
      })),
    );
  }

  function addExample() {
    const id = crypto.randomUUID();
    requestFocus(id);
    onChange([
      ...examples,
      {
        id,
        meaningId: meaningId ?? null,
        sentence: "",
        meaning: "",
        notes: "",
        sortOrder: examples.length,
      },
    ]);
    setExpandedById((current) => ({ ...current, [id]: true }));
    setOpenDetails((current) => ({ ...current, [id]: true }));
  }

  function updateExample(id: string, patch: ExamplePatch) {
    onChange(
      examples.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    );
  }

  function removeExample(id: string) {
    if (!allowEmpty && examples.length <= 1) {
      return;
    }

    onChange(
      examples
        .filter((item) => item.id !== id)
        .map((item, index) => ({ ...item, sortOrder: index })),
    );
    setExpandedById((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setOpenDetails((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function toggleExpanded(id: string) {
    setExpandedById((current) => ({
      ...current,
      [id]: current[id] === false,
    }));
  }

  function toggleDetails(id: string) {
    setOpenDetails((current) => ({
      ...current,
      [id]: current[id] === false,
    }));
  }

  const canRemove = allowEmpty ? examples.length > 0 : examples.length > 1;

  const list = (
    <div className={cn("space-y-3.5", compact && "space-y-2.5")}>
      {examples.length === 0 && emptyLabel ? (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      ) : null}
      {examples.map((item, index) => {
        const expanded = expandedById[item.id] !== false;
        const detailsOpen = openDetails[item.id] !== false;
        return mounted ? (
          <SortableExampleRow
            key={item.id}
            item={item}
            index={index}
            onUpdate={updateExample}
            onRemove={removeExample}
            canRemove={canRemove}
            placeholder={t("examplePlaceholder")}
            expanded={expanded}
            onToggleExpanded={() => toggleExpanded(item.id)}
            detailsOpen={detailsOpen}
            onToggleDetails={() => toggleDetails(item.id)}
            inputRef={bindRef(item.id)}
            meaningOptions={meaningOptions}
            onAssignMeaning={onAssignMeaning}
            sharedDnd={sharedDnd}
          />
        ) : (
          <ExampleRowShell
            key={item.id}
            item={item}
            index={index}
            onUpdate={updateExample}
            onRemove={removeExample}
            canRemove={canRemove}
            placeholder={t("examplePlaceholder")}
            expanded={expanded}
            onToggleExpanded={() => toggleExpanded(item.id)}
            detailsOpen={detailsOpen}
            onToggleDetails={() => toggleDetails(item.id)}
            inputRef={bindRef(item.id)}
            meaningOptions={meaningOptions}
            onAssignMeaning={onAssignMeaning}
            dragHandle={
              <span
                className={mx(
                  composerStyles,
                  "vocab-composer-drag mt-1 p-1.5 sm:mt-0",
                )}
              >
                <GripVertical className="size-4" />
              </span>
            }
          />
        );
      })}
    </div>
  );

  const addButton = (
    <Button
      type="button"
      variant={compact ? "ghost" : "outline"}
      size="sm"
      onClick={addExample}
      className={cn(
        mx(
          composerStyles,
          "vocab-composer-add",
          compact && "vocab-composer-add-nested",
        ),
        compact ? "w-full justify-start sm:w-auto" : hideTitle && "ml-auto",
      )}
    >
      <Plus className="size-4" />
      {t("addExample")}
    </Button>
  );

  const sortableList = (
    <SortableContext
      items={examples.map((item) => item.id)}
      strategy={verticalListSortingStrategy}
    >
      {list}
    </SortableContext>
  );

  const examplesList = mounted ? (
    sharedDnd ? (
      sortableList
    ) : (
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        {sortableList}
      </DndContext>
    )
  ) : (
    list
  );

  return (
    <div
      className={mx(
        composerStyles,
        compact ? "vocab-composer-examples-nested" : "vocab-composer-block",
      )}
    >
      {compact ? (
        <>
          {hideTitle ? (
            <span className="sr-only">{title ?? t("examples")}</span>
          ) : (
            <h3
              className={mx(
                composerStyles,
                "mb-2 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase",
              )}
            >
              {title ?? t("examples")}
            </h3>
          )}
          {examplesList}
          <div className="mt-2">{addButton}</div>
        </>
      ) : (
        <>
          <div className={mx(composerStyles, "vocab-composer-section-head")}>
            {hideTitle ? (
              <span className="sr-only">{title ?? t("examples")}</span>
            ) : (
              <div className={mx(composerStyles, "vocab-composer-section-copy")}>
                <h3
                  className={mx(composerStyles, "vocab-composer-section-title")}
                >
                  {title ?? t("examples")}
                </h3>
              </div>
            )}
            {addButton}
          </div>
          {examplesList}
        </>
      )}
    </div>
  );
}
