import { describe, expect, it } from "vitest";
import { levenshteinDistance, levenshteinSimilarity } from "@/lib/search/fuzzy";
import {
  fuzzyMaxDistance,
  fuzzyThresholdForQuery,
} from "@/lib/search/mode";
import { prepareSearchQuery } from "@/lib/search/query";
import { filterVocabularyWords } from "@/lib/vocabulary/display";
import type { VocabularyWordRow } from "@/lib/vocabulary/types";

function word(
  text: string,
  meanings: string[] = [],
): VocabularyWordRow {
  return {
    id: text,
    word: text,
    partOfSpeech: "noun",
    meanings: meanings.map((meaning, index) => ({
      id: `${text}-m${index}`,
      meaning,
      sortOrder: index,
      createdAt: new Date(),
    })),
    tags: [],
    synonyms: null,
    notes: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as VocabularyWordRow;
}

const lexicon = [
  word("talo", ["house"]),
  word("talossa", ["in the house"]),
  word("talot", ["houses"]),
  word("talous", ["economy"]),
  word("kissa", ["cat"]),
  word("kissat", ["cats"]),
  word("kirja", ["book"]),
  word("kirjoittaa", ["to write"]),
  word("ystävä", ["friend"]),
  word("opiskella", ["to study"]),
];

describe("prepareSearchQuery modes", () => {
  it("defaults to contains and carries fuzzy threshold", () => {
    const prepared = prepareSearchQuery("  Talo  ");
    expect(prepared?.mode).toBe("contains");
    expect(prepared?.normalized).toBe("talo");
    expect(prepared?.like).toBe("%talo%");
    expect(prepared?.fuzzyThreshold).toBe(fuzzyThresholdForQuery("talo"));
  });

  it("accepts explicit strict mode", () => {
    expect(prepareSearchQuery("talo", "strict")?.mode).toBe("strict");
  });
});

describe("lexicon search modes", () => {
  it("strict matches only exact word or meaning phrases", () => {
    const hits = filterVocabularyWords(lexicon, {
      search: "talo",
      partOfSpeechFilter: [],
      tagFilter: [],
      mode: "strict",
    }).map((item) => item.word);
    expect(hits).toEqual(["talo"]);
    expect(
      filterVocabularyWords(lexicon, {
        search: "house",
        partOfSpeechFilter: [],
        tagFilter: [],
        mode: "strict",
      }).map((item) => item.word),
    ).toEqual(["talo"]);
  });

  it("contains matches substrings anywhere", () => {
    const hits = filterVocabularyWords(lexicon, {
      search: "talo",
      partOfSpeechFilter: [],
      tagFilter: [],
      mode: "contains",
    }).map((item) => item.word);
    expect(hits).toEqual(expect.arrayContaining(["talo", "talossa", "talot", "talous"]));
    expect(hits).not.toContain("kissa");
  });

  it("fuzzy tolerates typos and ranks exact first", () => {
    const hits = filterVocabularyWords(lexicon, {
      search: "kirjaa",
      partOfSpeechFilter: [],
      tagFilter: [],
      mode: "fuzzy",
    }).map((item) => item.word);
    expect(hits[0]).toBe("kirja");
    expect(hits).toEqual(expect.arrayContaining(["kirja"]));

    const ystava = filterVocabularyWords(lexicon, {
      search: "ystava",
      partOfSpeechFilter: [],
      tagFilter: [],
      mode: "fuzzy",
    }).map((item) => item.word);
    expect(ystava).toContain("ystävä");

    const opiskela = filterVocabularyWords(lexicon, {
      search: "opiskela",
      partOfSpeechFilter: [],
      tagFilter: [],
      mode: "fuzzy",
    }).map((item) => item.word);
    expect(opiskela).toContain("opiskella");
  });

  it("is case-insensitive and ignores surrounding whitespace", () => {
    expect(
      filterVocabularyWords(lexicon, {
        search: "  KiSSA  ",
        partOfSpeechFilter: [],
        tagFilter: [],
        mode: "strict",
      }).map((item) => item.word),
    ).toEqual(["kissa"]);
  });

  it("returns all rows for empty queries", () => {
    expect(
      filterVocabularyWords(lexicon, {
        search: "   ",
        partOfSpeechFilter: [],
        tagFilter: [],
        mode: "strict",
      }),
    ).toHaveLength(lexicon.length);
  });
});

describe("fuzzy helpers", () => {
  it("computes Levenshtein distance and similarity", () => {
    expect(levenshteinDistance("kirja", "kirjaa")).toBe(1);
    expect(levenshteinSimilarity("kirja", "kirja")).toBe(1);
    expect(fuzzyMaxDistance("ab")).toBe(0);
    expect(fuzzyMaxDistance("talo")).toBe(1);
  });
});
