"use client";

import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { LinkButton } from "@/components/ui/link-button";

type VocabularyEmptyMatch = {
  id: string;
  word: string;
};

type VocabularyEmptyProps = {
  variant:
    | "no-words"
    | "no-meanings"
    | "no-examples"
    | "no-filtered"
    | "need-more-words"
    | "filter-too-few";
  minWords?: number;
  matches?: VocabularyEmptyMatch[];
};

export function VocabularyEmpty({
  variant,
  minWords = 2,
  matches = [],
}: VocabularyEmptyProps) {
  const t = useTranslations("exercises.empty");

  if (variant === "filter-too-few") {
    return (
      <div className="empty-state">
        <p className="text-lg font-medium text-ink">{t("filterTooFewTitle")}</p>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {t("filterTooFewDescription", { count: matches.length, min: minWords })}
        </p>
        {matches.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-1.5">
            {matches.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/vocabulary/${item.id}`}
                  className="text-primary text-sm font-medium hover:underline"
                >
                  {item.word}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  if (variant === "no-filtered") {
    return (
      <div className="empty-state">
        <p className="max-w-md text-muted-foreground">{t("noFiltered")}</p>
      </div>
    );
  }

  const content = {
    "no-words": {
      title: t("noWordsTitle"),
      description: t("noWordsDescription"),
      href: "/vocabulary/new",
      label: t("addWords"),
      showPlus: true,
    },
    "no-meanings": {
      title: t("noMeaningsTitle"),
      description: t("noMeaningsDescription"),
      href: "/vocabulary",
      label: t("editVocabulary"),
      showPlus: false,
    },
    "no-examples": {
      title: t("noExamplesTitle"),
      description: t("noExamplesDescription"),
      href: "/vocabulary",
      label: t("editVocabulary"),
      showPlus: false,
    },
    "need-more-words": {
      title: t("needMoreWordsTitle"),
      description: t("needMoreWordsDescription", { count: minWords }),
      href: "/vocabulary/new",
      label: t("addWords"),
      showPlus: true,
    },
  }[variant];

  return (
    <div className="empty-state">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-page-accent-soft text-page-accent">
        <BookOpen className="size-5" strokeWidth={2} />
      </div>
      <p className="text-lg font-medium text-ink">{content.title}</p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {content.description}
      </p>
      <LinkButton href={content.href} className="mt-6">
        {content.showPlus ? <Plus className="size-4" /> : null}
        {content.label}
      </LinkButton>
    </div>
  );
}
