import { describe, expect, it } from "vitest";
import {
  assignExampleMeaning,
  moveExampleToTarget,
  replaceExamplesForMeaning,
  unassignExamplesForMeaning,
} from "@/lib/vocabulary/replace-examples-for-meaning";

describe("replace-examples-for-meaning", () => {
  it("assigns an unassigned example to a meaning and updates sortOrder", () => {
    const examples = [
      { id: "e1", meaningId: null, sortOrder: 0 },
      { id: "e2", meaningId: "m1", sortOrder: 1 },
      { id: "e3", meaningId: "m1", sortOrder: 2 },
    ];

    const updated = assignExampleMeaning(examples, "e1", "m1");
    expect(updated).toEqual([
      { id: "e2", meaningId: "m1", sortOrder: 0 },
      { id: "e3", meaningId: "m1", sortOrder: 1 },
      { id: "e1", meaningId: "m1", sortOrder: 2 },
    ]);
  });

  it("moves an unassigned example onto a specific target example position", () => {
    const examples = [
      { id: "e1", meaningId: "m1", sortOrder: 0 },
      { id: "e2", meaningId: "m1", sortOrder: 1 },
      { id: "e3", meaningId: null, sortOrder: 2 },
    ];

    const updated = moveExampleToTarget(examples, "e3", "m1", "e1");
    expect(updated).toEqual([
      { id: "e3", meaningId: "m1", sortOrder: 0 },
      { id: "e1", meaningId: "m1", sortOrder: 1 },
      { id: "e2", meaningId: "m1", sortOrder: 2 },
    ]);
  });

  it("reorders within the same meaning when overExampleId is in the same group", () => {
    const examples = [
      { id: "e1", meaningId: "m1", sortOrder: 0 },
      { id: "e2", meaningId: "m1", sortOrder: 1 },
      { id: "e3", meaningId: "m2", sortOrder: 2 },
    ];

    const updated = moveExampleToTarget(examples, "e1", "m1", "e2");
    expect(
      updated
        .filter((item) => item.meaningId === "m1")
        .map((item) => item.id),
    ).toEqual(["e2", "e1"]);
  });

  it("moves an assigned example back to unassigned or another meaning", () => {
    const examples = [
      { id: "e1", meaningId: "m1", sortOrder: 0 },
      { id: "e2", meaningId: "m2", sortOrder: 1 },
    ];

    const movedToM2 = assignExampleMeaning(examples, "e1", "m2");
    expect(movedToM2).toEqual([
      { id: "e2", meaningId: "m2", sortOrder: 0 },
      { id: "e1", meaningId: "m2", sortOrder: 1 },
    ]);

    const unassigned = assignExampleMeaning(movedToM2, "e1", null);
    expect(unassigned).toEqual([
      { id: "e2", meaningId: "m2", sortOrder: 0 },
      { id: "e1", meaningId: null, sortOrder: 1 },
    ]);
  });

  it("returns the same array reference when target meaning is unchanged or missing", () => {
    const examples = [{ id: "e1", meaningId: "m1", sortOrder: 0 }];
    expect(assignExampleMeaning(examples, "e1", "m1")).toBe(examples);
    expect(assignExampleMeaning(examples, "missing", "m1")).toBe(examples);
  });

  it("replaces examples for one meaning without disturbing other groups", () => {
    const examples = [
      { id: "e1", meaningId: null, sortOrder: 0 },
      { id: "e2", meaningId: "m1", sortOrder: 1 },
    ];

    const updated = replaceExamplesForMeaning(examples, "m1", [
      { id: "e3", meaningId: "m1", sortOrder: 0 },
    ]);
    expect(updated).toEqual([
      { id: "e1", meaningId: null, sortOrder: 0 },
      { id: "e3", meaningId: "m1", sortOrder: 0 },
    ]);
  });

  it("unassigns all examples belonging to a removed meaning", () => {
    const examples = [
      { id: "e1", meaningId: "m1", sortOrder: 0 },
      { id: "e2", meaningId: "m2", sortOrder: 1 },
    ];

    expect(unassignExamplesForMeaning(examples, "m1")).toEqual([
      { id: "e1", meaningId: null, sortOrder: 0 },
      { id: "e2", meaningId: "m2", sortOrder: 1 },
    ]);
  });
});
