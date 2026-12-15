"use client";

import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageShell } from "@/components/layout/page-shell";
import { MultiFilterSelect } from "@/components/filters/multi-filter-select";
import { SearchModeSelect } from "@/components/search/search-mode-select";
import { VocabularyListView } from "@/components/vocabulary/vocabulary-list-view";
import { VocabularyPageLoading } from "@/components/vocabulary/vocabulary-page-loading";
import featureStyles from "@/components/style/vocabulary/lexicon.module.css";
import { mx } from "@/lib/css-module";
import { vocabularyListQueryOptions } from "@/lib/query/options";
import {
  dictionaryLetter,
  filterVocabularyWords,
  wordsForPartOfSpeech,
  type canonicalPartOfSpeech,
} from "@/lib/vocabulary/display";
import {
  PARTS_OF_SPEECH,
  getCustomTagName,
  getTagLabel,
  isCustomTagKey,
} from "@/lib/vocabulary-tags";
import {
  DEFAULT_SEARCH_MODE,
  readStoredSearchMode,
  writeStoredSearchMode,
  type SearchMode,
} from "@/lib/search/mode";
import type { VocabularyWordRow } from "@/lib/vocabulary/types";

type PosKey = NonNullable<ReturnType<typeof canonicalPartOfSpeech>>;

type VocabularyDictionaryProps = {
  pos: PosKey;
  workspaceId: string;
  workspaceName: string;
};

export function VocabularyDictionary({
  pos,
  workspaceId,
  workspaceName,
}: VocabularyDictionaryProps) {
  const t = useTranslations("vocabulary");
  const tPos = useTranslations("tags.pos");
  const tTags = useTranslations("tags");
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<SearchMode>(DEFAULT_SEARCH_MODE);
  const [tag, setTag] = useState<string | null>(null);
  const { data, isPending, isError, refetch, isFetching } = useQuery(
    vocabularyListQueryOptions(workspaceId),
  );

  useEffect(() => {
    setSearchMode(readStoredSearchMode());
  }, []);

  const posWords = useMemo(
    () => (data ? wordsForPartOfSpeech(data, pos) : []),
    [data, pos],
  );

  const tagOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const word of posWords) {
      for (const item of word.tags) {
        const value = item.tag;
        if (!value || seen.has(value)) continue;
        seen.set(
          value,
          isCustomTagKey(value) ? getCustomTagName(value) : getTagLabel(value, tTags),
        );
      }
    }
    return [...seen.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "fi", { sensitivity: "base" }));
  }, [posWords, tTags]);

  const words = useMemo(() => {
    return filterVocabularyWords(posWords, {
      search,
      partOfSpeechFilter: [],
      tagFilter: tag ? [tag] : [],
      mode: searchMode,
    });
  }, [posWords, search, searchMode, tag]);

  const sections = useMemo(() => groupByLetter(words), [words]);

  function switchPos(next: string) {
    if (!next || next === pos) return;
    router.push(`/vocabulary/pos/${next}`);
  }

  if (isPending || (!data && isFetching)) {
    return (
      <PageShell className="vocab-lexicon-shell">
        <VocabularyPageLoading />
      </PageShell>
    );
  }

  if (isError && !data) {
    return (
      <PageShell className="vocab-lexicon-shell">
      <div
        data-vocab-pos={pos}
        className={mx(featureStyles, "vocab-lexicon vocab-dict writing-atelier flex flex-col gap-8")}
      >
          <DictionaryBack label={t("dictionaryBack")} />
          <header className="writing-hero">
            <div className="writing-hero-copy">
              <p className="writing-kicker">{workspaceName}</p>
              <h1 className="writing-brand-title">{tPos(pos)}</h1>
            </div>
          </header>
          <div className="writing-empty-desk">
            <p className="writing-empty-title">{t("loadError")}</p>
            <p className="writing-brand-lede">{t("loadErrorDescription")}</p>
            <Button type="button" className="mt-4" onClick={() => void refetch()}>
              {t("retry")}
            </Button>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell className="vocab-lexicon-shell">
      <div
        data-vocab-pos={pos}
        className={mx(featureStyles, "vocab-lexicon vocab-dict writing-atelier flex flex-col gap-6")}
      >
        <DictionaryBack label={t("dictionaryBack")} />
        <header className="writing-hero">
          <div className="writing-hero-copy">
            <p className="writing-kicker">{workspaceName}</p>
            <h1 className="writing-brand-title">{tPos(pos)}</h1>
            <p className="writing-brand-lede">
              {t("dictionaryCount", { count: words.length })}
            </p>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_14rem]">
          <div className="writing-spine-search-wrap min-w-0">
            <Search className="writing-spine-search-icon" aria-hidden="true" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="writing-spine-search !pr-[5.75rem]"
            />
            <div className="absolute top-1/2 right-0 z-10 flex -translate-y-1/2 items-center">
              <SearchModeSelect
                value={searchMode}
                onChange={(mode) => {
                  setSearchMode(mode);
                  writeStoredSearchMode(mode);
                }}
              />
            </div>
          </div>
          <MultiFilterSelect
            selectionMode="single"
            includeAll={false}
            emptyLabel={tPos(pos)}
            values={[pos]}
            onChange={(next) => switchPos(next[0] ?? pos)}
            options={PARTS_OF_SPEECH.map((item) => ({
              value: item,
              label: tPos(item),
            }))}
          />
          <MultiFilterSelect
            selectionMode="single"
            emptyLabel={t("filterAll")}
            values={tag ? [tag] : []}
            onChange={(next) => setTag(next[0] ?? null)}
            options={tagOptions}
            searchable
            searchPlaceholder={t("searchPlaceholder")}
          />
        </div>

        {words.length === 0 ? (
          <div className="writing-empty-desk">
            <p className="writing-empty-title">
              {search.trim() || tag ? t("noResults") : t("dictionaryEmpty")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <section key={section.letter} className="flex flex-col gap-1.5">
                <h2 className={mx(featureStyles, "vocab-dict-letter")}>{section.letter}</h2>
                <VocabularyListView
                  words={section.words}
                  workspaceId={workspaceId}
                  onEditWord={(word) => router.push(`/vocabulary/${word.id}/edit`)}
                  indexOffset={section.offset}
                />
              </section>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}

function DictionaryBack({ label }: { label: string }) {
  return (
    <Button
      variant="ghost"
      className="text-primary -ml-2 w-fit px-2"
      render={<Link href="/vocabulary" />}
    >
      <ArrowLeft className="size-4" />
      {label}
    </Button>
  );
}

function groupByLetter(words: VocabularyWordRow[]) {
  const sections: Array<{ letter: string; words: VocabularyWordRow[]; offset: number }> = [];
  let offset = 0;
  for (const word of words) {
    const letter = dictionaryLetter(word.word);
    const current = sections[sections.length - 1];
    if (!current || current.letter !== letter) {
      sections.push({ letter, words: [word], offset });
    } else {
      current.words.push(word);
    }
    offset += 1;
  }
  return sections;
}
