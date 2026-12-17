import { describe, expect, it } from "vitest";
import { normalizePackagingIdentity } from "./packagingCostDatabase";

describe("normalizePackagingIdentity", () => {
  it("collapses repeated and invisible whitespace in database identity fields", () => {
    expect(normalizePackagingIdentity("  Finished  Good\tLabels\n")).toBe("Finished Good Labels");
  });

  it("keeps ordinary identity values unchanged", () => {
    expect(normalizePackagingIdentity("Cases/Cartons")).toBe("Cases/Cartons");
  });
});
