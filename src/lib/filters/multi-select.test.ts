import { describe, expect, it } from "vitest";
import {
  formatMultiFilterLabel,
  matchesMultiFilter,
  matchesMultiFilterAny,
  multiFilterKey,
  nextSingleFilterValue,
  normalizeMultiFilterValue,
  toggleMultiFilterValue,
} from "@/lib/filters/multi-select";

describe("multi-select filters", () => {
  it("toggles values without replacing the selection", () => {
    expect(toggleMultiFilterValue([], "A1")).toEqual(["A1"]);
    expect(toggleMultiFilterValue(["A1"], "A2")).toEqual(["A1", "A2"]);
    expect(toggleMultiFilterValue(["A1", "A2"], "A1")).toEqual(["A2"]);
  });

  it("normalizes legacy single values and all sentinels", () => {
    expect(normalizeMultiFilterValue("all")).toEqual([]);
    expect(normalizeMultiFilterValue("A1")).toEqual(["A1"]);
    expect(normalizeMultiFilterValue(["all", "A1", ""])).toEqual(["A1"]);
  });

  it("uses OR within a filter and treats empty as all", () => {
    expect(matchesMultiFilter([], "verb")).toBe(true);
    expect(matchesMultiFilter(["verb", "noun"], "verb")).toBe(true);
    expect(matchesMultiFilter(["verb"], "noun")).toBe(false);
    expect(matchesMultiFilterAny(["a", "b"], ["c", "b"])).toBe(true);
    expect(matchesMultiFilterAny(["a"], ["c", "b"])).toBe(false);
  });

  it("matches custom tags case-insensitively and with bare names", () => {
    expect(
      matchesMultiFilterAny(["custom:Pikkusana"], ["custom:pikkusana"]),
    ).toBe(true);
    expect(matchesMultiFilterAny(["custom:Pikkusana"], ["Pikkusana"])).toBe(
      true,
    );
    expect(matchesMultiFilterAny(["Pikkusana"], ["custom:Pikkusana"])).toBe(
      true,
    );
    expect(
      matchesMultiFilterAny(["custom:Pikkusana"], ["custom:Other"]),
    ).toBe(false);
  });

  it("formats labels with truncation", () => {
    expect(
      formatMultiFilterLabel(
        ["A1", "A2"],
        (value) => value,
        "Level",
        (count) => `${count} selected`,
      ),
    ).toBe("A1, A2");
    expect(
      formatMultiFilterLabel(
        ["A1", "A2", "B1"],
        (value) => value,
        "Level",
        (count) => `${count} selected`,
      ),
    ).toBe("3 selected");
  });

  it("builds a stable key for session cache", () => {
    expect(multiFilterKey(["b", "a"])).toBe("a,b");
  });

  it("keeps the first real dropdown choice when a blank event follows", () => {
    const allowed = new Set(["noun", "verb", "custom:pikkusana"]);
    const first = nextSingleFilterValue([], "noun", allowed);
    expect(first).toEqual(["noun"]);
    expect(nextSingleFilterValue(first, "", allowed)).toEqual(["noun"]);
    expect(nextSingleFilterValue(first, null, allowed)).toEqual(["noun"]);
    expect(nextSingleFilterValue(first, "not-a-real-option", allowed)).toEqual([
      "noun",
    ]);
    expect(nextSingleFilterValue(first, "verb", allowed)).toEqual(["verb"]);
    expect(nextSingleFilterValue(first, "custom:pikkusana", allowed)).toEqual([
      "custom:pikkusana",
    ]);
    expect(nextSingleFilterValue(["verb"], "__all__", allowed)).toEqual([]);
  });
});
