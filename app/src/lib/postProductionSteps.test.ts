import { describe, expect, it } from "vitest";
import type { PackagingLevel } from "./types";
import { packagingStepProcesses } from "./postProductionSteps";

const level = (overrides: Partial<PackagingLevel> = {}) => ({ labelEnabled: false, tabsEnabled: false, fillRatePerMin: 12, ...overrides } as PackagingLevel);
describe("processes belonging to a packaging step", () => {
  it("starts with label application, then tabs, without inventing a unit preparation action", () => {
    const saved = level({ labelsSelected: true, decorationMethod: "applied_label", tabsEnabled: true });
    expect(packagingStepProcesses(saved, 0).map(p => [p.key, p.speedField])).toEqual([["label", "labelApplyRate"], ["tab", "tabApplyRate"]]);
    expect(saved.fillRatePerMin).toBe(12);
  });
  it("keeps subsequent assembly separate and last, including zero-speed steps", () => {
    expect(packagingStepProcesses(level({ fillRatePerMin: 0, labelEnabled: true }), 1).map(p => p.speedField)).toEqual(["labelApplyRate", "fillRatePerMin"]);
    expect(packagingStepProcesses(level({ customLevelName: "Carton" }), 0)[0].key).toBe("packing");
  });
  it("uses the component's label and tab descriptions", () => {
    expect(packagingStepProcesses(level({ labelEnabled: true, tabsEnabled: true, labelTypeName: "Pump label", tabTypeName: "Security tab" }), 0).map(p => p.description)).toEqual(["Pump label", "Security tab"]);
  });
  it("does not invent application labor for custom artwork or unselected labels", () => {
    expect(packagingStepProcesses(level({ labelsSelected: true, labelEnabled: true, decorationMethod: "custom_artwork" }), 0)).toEqual([]);
    expect(packagingStepProcesses(level({ labelsSelected: false, labelEnabled: true, decorationMethod: "applied_label" }), 0)).toEqual([]);
  });
});
