import { describe, expect, it } from "vitest";
import { applyAdjustedRevenueToProjectCostRows, applyPpuDenominatorToProjectCostRows, baseDeliverableUnits, makeProjectCostRow, moqDeliverableUnits, packagingLevelPpuOptions, projectPpuUnits, validatePriceAdjustment, type ProjectCostRow } from "./projectCostRows";
import type { PackagingLevel } from "./types";

describe("projectPpuUnits", () => {
  it("keeps 1,000 individual units and 100 cases when the pricing denominator is 100", () => {
    const levels = [
      { id: "unit", packagingLevel: "Individual Units", units: 1000, cpoRequiredQty: 1000 },
      { id: "case", packagingLevel: "Cases", units: 10, unitsRefId: "unit" },
    ] as PackagingLevel[];
    const expected = [
      { id: "unit", label: "Individual Units", quantity: 1000 },
      { id: "case", label: "Cases", quantity: 100 },
    ];
    expect(packagingLevelPpuOptions(levels, 100)).toEqual(expected);
    expect(packagingLevelPpuOptions(levels, 1000)).toEqual(expected);
    expect(packagingLevelPpuOptions(levels.map(({ cpoRequiredQty: _, ...level }) => level) as PackagingLevel[], 100)).toEqual(expected);
  });

  it("uses the pricing denominator only when the first packaging count is missing", () => {
    const levels = [
      { id: "unit", packagingLevel: "Individual Units", units: 0 },
      { id: "case", packagingLevel: "Cases", units: 10, unitsRefId: "unit" },
    ] as PackagingLevel[];
    expect(packagingLevelPpuOptions(levels, 1000).map(option => option.quantity)).toEqual([1000, 100]);
  });
  it("derives selectable PPU denominators from the packaging chain", () => {
    const levels = [
      { id: "unit", customLevelName: "Sachets", packagingLevel: "Individual Units", units: 1_000_000 },
      { id: "carton", customLevelName: "Cartons", packagingLevel: "Cartons", units: 10, unitsRefId: "unit" },
      { id: "srd", customLevelName: "SRDs", packagingLevel: "Inner Shippers", units: 6, unitsRefId: "carton" },
      { id: "shipper", customLevelName: "Shippers", packagingLevel: "Master Shippers", units: 6, unitsRefId: "srd" },
    ] as PackagingLevel[];

    expect(packagingLevelPpuOptions(levels, 1_000_000)).toEqual([
      { id: "unit", label: "Sachets", quantity: 1_000_000 },
      { id: "carton", label: "Cartons", quantity: 100_000 },
      { id: "srd", label: "SRDs", quantity: 16_667 },
      { id: "shipper", label: "Shippers", quantity: 2_778 },
    ]);
  });

  it("uses each level's calculated required quantity when available", () => {
    const levels = [
      { id: "unit", customLevelName: "Sachets", units: 1_000_000, cpoRequiredQty: 1_000_000 },
      { id: "carton", customLevelName: "Cartons", units: 10, unitsRefId: "unit", cpoRequiredQty: 100_000 },
      { id: "shipper", customLevelName: "Shippers", units: 60, unitsRefId: "carton", cpoRequiredQty: 1_667 },
    ] as PackagingLevel[];

    expect(packagingLevelPpuOptions(levels, 1_000_000)).toEqual([
      { id: "unit", label: "Sachets", quantity: 1_000_000 },
      { id: "carton", label: "Cartons", quantity: 100_000 },
      { id: "shipper", label: "Shippers", quantity: 1_667 },
    ]);
  });

  it("uses the configured PPU denominator instead of row or process quantities", () => {
    const rows = [{ deliverableQty: 48_850.452, intakeQty: 48_850.452 }] as ProjectCostRow[];
    const denominator = projectPpuUnits(
      { ppuDenominator: "48850" },
      [{ units: 45_612, cpoRequiredQty: 45_612 }] as PackagingLevel[],
      rows,
    );

    expect(denominator).toBe(48_850);
  });

  it("applies the same PPU denominator to every row and breakdown row", () => {
    const detail = makeProjectCostRow("Packaging Cost", 1_100, 1_000, 2_000, 800);
    const parent = makeProjectCostRow("Packaging", 1_100, 1_000, 2_500, 1_000, {
      breakdownRows: [detail],
    });
    const [result] = applyPpuDenominatorToProjectCostRows([parent], 5_000);

    expect(result.sellingPpu).toBeCloseTo(0.5);
    expect(result.ourPpu).toBeCloseTo(0.2);
    expect(result.breakdownRows?.[0].sellingPpu).toBeCloseTo(0.4);
    expect(result.breakdownRows?.[0].ourPpu).toBeCloseTo(0.16);
  });

  it("falls back to the first packaging level's base required quantity", () => {
    const rows = [{ deliverableQty: 48_850.452, intakeQty: 48_850.452 }] as ProjectCostRow[];
    const denominator = projectPpuUnits(
      { ppuDenominator: "" },
      [{ units: 48_850.452, cpoRequiredQty: 45_612 }] as PackagingLevel[],
      rows,
    );

    expect(denominator).toBe(45_612);
  });

  it("starts material calculations from base units rather than processed units", () => {
    const baseUnits = baseDeliverableUnits(
      { ppuDenominator: "48850" },
      [{ units: 45_612, cpoRequiredQty: 45_612 }] as PackagingLevel[],
    );
    const materialUnitsAfterOverages = baseUnits * 1.05 * 1.02 * 1.02 * 1.01;

    expect(baseUnits).toBe(45_612);
    expect(materialUnitsAfterOverages).toBeCloseTo(50_325.74, 2);
  });

  it("calculates adjusted MOQ revenue from customer-ordered units", () => {
    const deliverableUnits = moqDeliverableUnits(
      { individualUnits: "45612", moq: "48850" },
      48_850.452,
    );

    expect(deliverableUnits).toBe(45_612);
    expect(deliverableUnits * 5.19).toBeCloseTo(236_726.28, 2);
  });

  it("allows a reduction to cascade from material into first-level packaging", () => {
    const rows = [
      makeProjectCostRow("Setup / QA Fee", 1, 1, 1_495, 598),
      makeProjectCostRow("Material - Total", 1_000_000, 1_000_000, 959_782.84, 400_000),
      makeProjectCostRow("2g Sachet", 1_000_000, 1_000_000, 30_000, 20_000, { isFirstPackaging: true }),
      makeProjectCostRow("Secondary Packout", 1_000, 1_000, 3_974.16, 2_000),
      makeProjectCostRow("Pallets & Fees", 4, 4, 3_094, 2_380),
    ];
    const validation = validatePriceAdjustment({
      rows,
      totals: { sellingPrice: rows.reduce((sum, row) => sum + row.sellingPrice, 0) },
      totalPpuDenom: 1_000_000,
    }, 590_000);

    expect(validation?.invalid).toBe(false);
    expect(validation?.minimumRevenue).toBeCloseTo(8_563.18, 2);
    expect(validation?.minimumPpu).toBeCloseTo(0.00856318, 6);
    expect(validation?.adjustedTargetPrice).toBeCloseTo(581_436.84, 2);
  });

  it("keeps both adjustable lines positive and preserves valid adjusted revenue", () => {
    const rows = [
      makeProjectCostRow("Setup / QA Fee", 1, 1, 50, 20),
      makeProjectCostRow("Material - Total", 100, 100, 100, 40),
      makeProjectCostRow("Primary Packaging", 100, 100, 80, 30, { isFirstPackaging: true }),
    ];
    const summary = {
      rows,
      totals: { sellingPrice: 230, ourCost: 90 },
      totalPpuDenom: 100,
    } as Parameters<typeof applyAdjustedRevenueToProjectCostRows>[0];

    const adjusted = applyAdjustedRevenueToProjectCostRows(summary, 90);

    expect(adjusted[1].sellingPrice).toBeCloseTo(0.01, 6);
    expect(adjusted[2].sellingPrice).toBeCloseTo(39.99, 6);
    expect(adjusted.reduce((sum, row) => sum + row.sellingPrice, 0)).toBe(90);
    expect(adjusted.reduce((sum, row) => sum + row.sellingPpu, 0)).toBeCloseTo(0.9, 6);
  });

  it("flags an adjustment below the non-adjustable line total", () => {
    const rows = [
      makeProjectCostRow("Setup / QA Fee", 1, 1, 50, 20),
      makeProjectCostRow("Material - Total", 100, 100, 100, 40),
      makeProjectCostRow("Primary Packaging", 100, 100, 80, 30, { isFirstPackaging: true }),
    ];
    const validation = validatePriceAdjustment({
      rows,
      totals: { sellingPrice: 230 },
      totalPpuDenom: 100,
    }, 40);

    expect(validation?.invalid).toBe(true);
    expect(validation?.minimumRevenue).toBeCloseTo(50.02, 6);
    expect(validation?.adjustedTargetPrice).toBeCloseTo(-10, 6);
  });
});
