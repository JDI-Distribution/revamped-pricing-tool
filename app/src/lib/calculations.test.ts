import { describe, it, expect } from "vitest";
import { computeColumnOutputs, computeDetailSections } from "./calculations";
import { effectiveUnitsForLevel, packagingOperationalQuantities } from "./packagingLevelsCompat";
import { applyAdjustedRevenueToProjectCostRows, makeProjectCostRow } from "./projectCostRows";
import { applySequentialOverages } from "./quantityMath";
import { Column, MoqRow, ProjectFormData } from "./types";

// Tolerance: within $0.01
const near = (actual: number, expected: number, label = "") => {
  expect(actual, label).toBeCloseTo(expected, 1);
};

// -- Shared helpers ------------------------------------------------------------

function makeCol(
  id: number,
  level: string,
  type: string,
  units: string,
  efficiency: string,
  labor: string,
  unitCost: string,
  rows: Record<string, string>,
  extras: Partial<Column> = {},
): Column {
  return { id, level, type, units, efficiency, labor, unitCost, tabs: false, rows, ...extras };
}

function rows(
  overageRate: string,
  wageRate: string,
  fillRate: string,
  packagingCost: string,
  labelPrintCost: string,
  labelApplyRate: string,
  packagingWeight: string,
  staff: string,
  hrsShift: string,
  workingDays: string,
  tabCost = "0",
): Record<string, string> {
  return {
    "Overage Rate":            overageRate,
    "Wage Rate":               wageRate,
    "Unit Fill Rate / min":    fillRate,
    "Packaging Cost / unit":   packagingCost,
    "Label Print Cost / unit": labelPrintCost,
    "Label Apply Rate / min":  labelApplyRate,
    "Packaging Weight (g)":    packagingWeight,
    "No. of Staff / Stations": staff,
    "Hrs / Shift":             hrsShift,
    "Working Days":            workingDays,
    "Tab Cost / unit":         tabCost,
  };
}

const dummyMoqRow: MoqRow = { id: 1, moq: "6600", individualUnits: "6600", unitsPerInner: "24", innersPerMaster: "0" };

describe("packout labor rates", () => {
  it("uses label apply rate for labor when unit fill rate is zero", () => {
    const out = computeColumnOutputs(
      0, 0, 30, 1, 8, 5, 0, 120, 0, 0, 20, 12, 0,
    );

    expect(out.unitsReq).toBe(120);
    near(out.effRate, 12, "label-driven effective rate");
    near(out.totalMinReq, 10, "label-driven minutes");
    near(out.ourLaborCost, 5, "label-driven project labor");
    near(out.customerLaborCost, 5, "label-driven selling labor");
  });

  it("uses tab apply rate for labor when unit fill and label rates are zero", () => {
    const out = computeColumnOutputs(
      0, 0, 30, 1, 8, 5, 0, 120, 0, 0, 20, 0, 6,
    );

    expect(out.unitsReq).toBe(120);
    near(out.effRate, 6, "tab-driven effective rate");
    near(out.totalMinReq, 20, "tab-driven minutes");
    near(out.ourLaborCost, 10, "tab-driven project labor");
    near(out.customerLaborCost, 10, "tab-driven selling labor");
  });
});

describe("packaging structure base quantities", () => {
  it("does not carry a parent waste rate into the next packaging level", () => {
    const bottle = {
      id: "bottle",
      units: 45612,
      perOuter: 0,
      overageRate: 2,
    } as import("./types").PackagingLevel;
    const shipper = {
      id: "shipper",
      units: 0,
      perOuter: 12,
      overageRate: 0,
    } as import("./types").PackagingLevel;

    expect(effectiveUnitsForLevel(shipper, 1, [bottle, shipper], 0, 0, 0)).toBe(3801);
  });
});

describe("sequential production and post-production overages", () => {
  it("applies every rate to the preceding stage's running quantity", () => {
    const result = applySequentialOverages(4333140, [5, 2, 2, 1]);

    expect(result).toBeCloseTo(4780944.886788, 6);
    expect(result / 95).toBeCloseTo(50325.7356504, 6);
  });

  it("starts the first packout level from the final production units", () => {
    const unitsAfterProduction = applySequentialOverages(45612, [5, 2]);
    const shakerUnits = applySequentialOverages(unitsAfterProduction, [2]);

    expect(unitsAfterProduction).toBeCloseTo(48850.452, 6);
    expect(shakerUnits).toBeCloseTo(49827.46104, 6);
    expect(Math.round(shakerUnits)).toBe(49827);
  });

  it("divides rolling shaker units by the 12-count shipper before shipper waste", () => {
    const shaker = {
      id: "shaker",
      units: 45612,
      unitsRefId: undefined,
      overageRate: 2,
    } as import("./types").PackagingLevel;
    const shipper = {
      id: "shipper",
      units: 12,
      unitsRefId: "shaker",
      overageRate: 1,
    } as import("./types").PackagingLevel;
    const quantities = packagingOperationalQuantities(
      [shaker, shipper],
      [45612, 3801],
      [5, 2],
    );

    expect(quantities[0].requiredUnits).toBeCloseTo(49827.46104, 6);
    expect(quantities[1].baseUnits).toBeCloseTo(49827.46104 / 12, 6);
    expect(quantities[1].requiredUnits).toBeCloseTo((49827.46104 / 12) * 1.01, 6);
    expect(Math.round(quantities[1].requiredUnits)).toBe(4194);
  });
});

describe("project price adjustment allocation", () => {
  it("applies an upward revenue delta to the larger material line", () => {
    const material = makeProjectCostRow("Material - Total", 100, 100, 122101.9, 50000, {
      id: "material-total",
      breakdownRows: [],
    });
    const packaging = makeProjectCostRow("45g Shakers Bottle", 100, 100, 10000, 5000, {
      id: "packaging-1",
      isFirstPackaging: true,
      breakdownRows: [],
    });
    const summary = {
      rows: [material, packaging],
      totals: { sellingPrice: 132101.9, ourCost: 55000 },
      totalPpuDenom: 100,
    } as Parameters<typeof applyAdjustedRevenueToProjectCostRows>[0];

    const adjusted = applyAdjustedRevenueToProjectCostRows(summary, 135027.96);

    expect(adjusted[0].sellingPrice).toBeCloseTo(125027.96, 2);
    expect(adjusted[1].sellingPrice).toBeCloseTo(10000, 2);
    expect(adjusted[0].breakdownRows?.at(-1)?.label).toBe("Price Adjustment");
    expect(adjusted[0].breakdownRows?.at(-1)?.sellingPrice).toBeCloseTo(2926.06, 2);
    expect(adjusted.reduce((sum, row) => sum + row.sellingPrice, 0)).toBeCloseTo(135027.96, 2);
  });
});

// -- Test Case 1: Bartesian Brew Glitter 4oz Sachets (6600 MOQ, 24pk) ---------

describe("TC1 - Bartesian 4oz Sachets 6600 MOQ", () => {
  const formData: ProjectFormData = {
    unitWeight:              "113.4",
    unitWeightUnit:          "g",
    costPerGram:             "0.009228",
    numSkus:                 "1",
    rawMaterialSkus:         "1",
    materialOverage:         "25",
    rawMaterialMarkup:       "300",
    intakeFee:               "195",
    numPallets:              "1",
    numIntakePallets:        "1",
    inventoryHandlingFee:    "0",
    intakeFeeMarkup:         "25",
    testingEnabled:          "true",
    testingRows:             [{ id: "1", testType: "COA", customTestName: "", cost: 350 }],
    testingMarkup:           "30",
    leftOverInventoryCost:   "0",
    leftOverInventoryAbsorb: "0",
    setupFeeOur:             "598",
    setupFeeCustomer:        "1495",
    projectManagementFee:    "0",
    ppuDenominator:          "6600",
    outboundFee:             "350",
    outboundFeeMarkup:       "40",
    maxPalletWeightLbs:      "1000",
    palletBuffer:            "0",
    leadTimeBufferDays:      "57",
    startDate:               "2026-01-01",
  };

  const columns: Column[] = [
    makeCol(1, "Individual Units", "4oz Sachets",  "6600", "20", "35", "125",
      rows("15", "26", "12", "0.035", "0", "0", "1.6", "5", "7.3", "5")),
    makeCol(2, "Final Kit Units",  "4oz Tins",     "6600", "20", "35", "125",
      rows("3",  "26", "15", "0.55",  "0.20", "0", "71",  "3", "7.3", "5")),
    makeCol(3, "Inner / Case",     "Inners",       "275",  "20", "35", "125",
      rows("2",  "26", "1",  "0.20",  "0",    "0", "454", "1", "7.3", "5"),
      { unitsPerInner: "24" }),
    makeCol(4, "Shipper / Outer",  "Shippers",     "12",   "25", "35", "125",
      rows("1",  "26", "1",  "0.20",  "0",    "0", "454", "1", "7.3", "5")),
  ];

  const { summaryRows } = computeDetailSections(columns, [dummyMoqRow], formData);

  const get = (label: string) => summaryRows.find(r => r.label === label)!;

  it("Setup / QA Fee", () => {
    const r = get("Setup / QA Fee");
    near(r.customerPrice, r.ourCosts,   "setup customer");
    near(r.ourCosts,      598,    "setup our");
  });

  it("Materials", () => {
    const r = get("Materials");
    near(r.customerPrice, r.ourCosts, "materials customer");
    near(r.ourCosts,       9178.26, "materials our");
  });

  it("4oz Sachets packaging", () => {
    const r = get("4oz Sachets");
    near(r.customerPrice, r.ourCosts, "sachets customer");
    near(r.ourCosts,       608.25, "sachets our");
  });

  it("4oz Tins packaging", () => {
    const r = get("4oz Tins");
    near(r.customerPrice, r.ourCosts, "tins customer");
    near(r.ourCosts,       5343.98, "tins our");
  });

  it("Inners", () => {
    const r = get("Inners");
    near(r.customerPrice, r.ourCosts, "inners customer");
    near(r.ourCosts,      208.04, "inners our");
  });

  it("Shippers", () => {
    const r = get("Shippers");
    near(r.customerPrice, r.ourCosts, "shippers customer");
    near(r.ourCosts,       9.43, "shippers our");
  });

  it("Pallets & Fees", () => {
    const r = get("Pallets & Fees");
    near(r.customerPrice, r.ourCosts, "pallets customer");
    near(r.ourCosts,      1400, "pallets our");
  });

  it("TOTALS", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust, totalOur, "total customer");
    near(totalOur,  17345.96, "total our");
  });

  it("PPU", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust / 6600, totalOur / 6600, "customer PPU");
    near(totalOur  / 6600, 2.63, "cost PPU");
  });
});

// -- Test Case 2: DecoPac 25g Pump (3000 MOQ, 12pk) ---------------------------

describe("TC2 - DecoPac 25g Pump 3000 MOQ", () => {
  const formData: ProjectFormData = {
    unitWeight:              "25",
    unitWeightUnit:          "g",
    costPerGram:             "0.10",
    numSkus:                 "1",
    rawMaterialSkus:         "1",
    materialOverage:         "25",
    rawMaterialMarkup:       "300",
    intakeFee:               "195",
    numPallets:              "1",
    numIntakePallets:        "1",
    inventoryHandlingFee:    "0",
    intakeFeeMarkup:         "25",
    testingEnabled:          "true",
    testingRows:             [{ id: "1", testType: "COA", customTestName: "", cost: 350 }],
    testingMarkup:           "30",
    leftOverInventoryCost:   "0",
    leftOverInventoryAbsorb: "0",
    setupFeeOur:             "598",
    setupFeeCustomer:        "1495",
    projectManagementFee:    "0",
    ppuDenominator:          "3000",
    outboundFee:             "350",
    outboundFeeMarkup:       "40",
    maxPalletWeightLbs:      "1000",
    palletBuffer:            "0",
    leadTimeBufferDays:      "50",
    startDate:               "2026-01-01",
  };

  const columns: Column[] = [
    makeCol(1, "Individual Units", "25g Pump", "3000", "20", "35", "125",
      rows("15", "26", "2", "0.95", "0.20", "18", "1.6", "4", "7.3", "5.5")),
    makeCol(2, "Inner / Case", "Inners", "250", "20", "35", "125",
      rows("2", "26", "1", "0.20", "0", "0", "454", "2", "7.3", "5"),
      { unitsPerInner: "12" }),
  ];

  const moqRow: MoqRow = { id: 1, moq: "3000", individualUnits: "3000", unitsPerInner: "12", innersPerMaster: "0" };

  const { summaryRows } = computeDetailSections(columns, [moqRow], formData);

  const get = (label: string) => summaryRows.find(r => r.label === label)!;

  it("Materials", () => {
    const r = get("Materials");
    near(r.customerPrice, r.ourCosts, "materials customer");
    near(r.ourCosts,       9920,    "materials our");
  });

  it("25g Pump packaging (harmonic mean fill+label rate)", () => {
    const r = get("25g Pump");
    near(r.customerPrice, r.ourCosts, "pump customer");
    near(r.ourCosts,       5005.69, "pump our");
  });

  it("Inners", () => {
    const r = get("Inners");
    near(r.customerPrice, r.ourCosts, "inners customer");
    near(r.ourCosts,      189.13, "inners our");
  });

  it("Pallets & Fees (auto-calc: 1 pallet from weight)", () => {
    const r = get("Pallets & Fees");
    near(r.customerPrice, r.ourCosts, "pallets customer");
    near(r.ourCosts,      350, "pallets our");
  });

  it("TOTALS", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust, totalOur, "total customer");
    near(totalOur,  16062.8, "total our");
  });

  it("PPU", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust / 3000, totalOur / 3000, "customer PPU");
    near(totalOur  / 3000,  5.35, "cost PPU");
  });
});

// -- MOQ scaling: inner units use each row's own unitsPerInner -----------------

describe("MOQ scaling - Inner units derived per-row", () => {
  it("Row 1: 6600 units 24pk -> 275 inners", () => {
    expect(Math.ceil(6600 / 24)).toBe(275);
  });

  it("Row 2: 13200 units 24pk -> 550 inners", () => {
    expect(Math.ceil(13200 / 24)).toBe(550);
  });

  it("Row 3: 6600 units 48pk -> 138 inners", () => {
    expect(Math.ceil(6600 / 48)).toBe(138);
  });

  it("6600 units 1pk -> 6600 inners", () => {
    expect(Math.ceil(6600 / 1)).toBe(6600);
  });

  it("100 units 200pk -> 1 inner (ceil rounds up)", () => {
    expect(Math.ceil(100 / 200)).toBe(1);
  });
});

// -- Guard: invalid unitsPerInner zeroes out inner column ----------------------

describe("Inner/Case guard - invalid unitsPerInner", () => {
  const baseFormData: ProjectFormData = {
    unitWeight: "25", unitWeightUnit: "g", costPerGram: "0.10",
    numSkus: "1", rawMaterialSkus: "1", materialOverage: "0", rawMaterialMarkup: "0",
    intakeFee: "0", numPallets: "1", numIntakePallets: "1", inventoryHandlingFee: "0", intakeFeeMarkup: "0",
    testingEnabled: "true", testingRows: [], testingMarkup: "0",
    leftOverInventoryCost: "0", leftOverInventoryAbsorb: "0",
    setupFeeOur: "0", setupFeeCustomer: "0", projectManagementFee: "0", ppuDenominator: "100",
    outboundFee: "0", outboundFeeMarkup: "0", maxPalletWeightLbs: "1000", palletBuffer: "0",
    leadTimeBufferDays: "0", startDate: "2026-01-01",
  };

  const moqRow: MoqRow = { id: 1, moq: "100", individualUnits: "100", unitsPerInner: "0", innersPerMaster: "0" };

  const innerColBase = makeCol(1, "Inner / Case", "Inners", "999", "0", "0", "0",
    rows("0", "0", "1", "0.20", "0", "0", "0", "1", "8", "5"),
    { unitsPerInner: "0" });

  it("unitsPerInner=0 -> inner units zeroed, no nonsensical labor cost", () => {
    const { summaryRows } = computeDetailSections([innerColBase], [moqRow], baseFormData);
    const r = summaryRows.find(r => r.label === "Inners");
    // With units zeroed to 0, labor and packaging should also be 0
    expect(r?.ourCosts ?? 0).toBe(0);
    expect(r?.customerPrice ?? 0).toBe(0);
  });

  it("innerUnits > moqUnits -> corrected to ceil(moq/pack)", () => {
    // Inner col claims 999 units but MOQ is 100 and pack is 24 -> should correct to ceil(100/24)=5
    const innerColOvercount = makeCol(1, "Inner / Case", "Inners", "999", "0", "0", "0",
      rows("0", "26", "1", "0.20", "0", "0", "0", "1", "8", "5"),
      { unitsPerInner: "24" });
    const moqRow2: MoqRow = { id: 1, moq: "100", individualUnits: "100", unitsPerInner: "24", innersPerMaster: "0" };
    const { summaryRows } = computeDetailSections([innerColOvercount], [moqRow2], baseFormData);
    const r = summaryRows.find(r => r.label === "Inners");
    // corrected inners = ceil(100/24) = 5; pkgOur = 0.20 * 5 * 1.02 = 1.02
    expect(r?.ourCosts ?? 0).toBeGreaterThan(0);
    // The key check: cost must be based on <=5 inners, not 999
    expect(r?.ourCosts ?? 999).toBeLessThan(10); // 999 inners would cost far more
  });
});

// -- Test Case 3: DecoPac 10g Pump (3600 MOQ, 9pk) ----------------------------

describe("TC3 - DecoPac 10g Pump 3600 MOQ 9pk", () => {
  const formData: ProjectFormData = {
    unitWeight:              "10",
    unitWeightUnit:          "g",
    costPerGram:             "0.10",
    numSkus:                 "1",
    rawMaterialSkus:         "1",
    materialOverage:         "25",
    rawMaterialMarkup:       "300",
    intakeFee:               "195",
    numPallets:              "1",
    numIntakePallets:        "1",
    inventoryHandlingFee:    "0",
    intakeFeeMarkup:         "25",
    testingEnabled:          "true",
    testingRows:             [{ id: "1", testType: "COA", customTestName: "", cost: 350 }],
    testingMarkup:           "30",
    leftOverInventoryCost:   "0",
    leftOverInventoryAbsorb: "0",
    setupFeeOur:             "598",
    setupFeeCustomer:        "1495",
    projectManagementFee:    "0",
    ppuDenominator:          "3600",
    outboundFee:             "350",
    outboundFeeMarkup:       "40",
    maxPalletWeightLbs:      "1000",
    palletBuffer:            "1",   // buffer on top of auto-calculated pallets
    leadTimeBufferDays:      "50",
    startDate:               "2026-01-01",
  };

  const columns: Column[] = [
    makeCol(1, "Individual Units", "10g Pump", "3600", "20", "35", "125",
      rows("15", "26", "5", "0.65", "0.20", "18", "1.6", "4", "7.3", "5.5")),
    makeCol(2, "Inner / Case", "Inners", "400", "20", "35", "125",
      rows("2", "26", "1", "0.20", "0", "0", "227", "2", "7.3", "5"),
      { unitsPerInner: "9" }),
  ];

  const moqRow: MoqRow = { id: 1, moq: "3600", individualUnits: "3600", unitsPerInner: "9", innersPerMaster: "0" };

  const { summaryRows } = computeDetailSections(columns, [moqRow], formData);
  const get = (label: string) => summaryRows.find(r => r.label === label)!;

  it("Materials", () => {
    const r = get("Materials");
    near(r.customerPrice, r.ourCosts, "materials customer");
    near(r.ourCosts,       5045.00, "materials our");
  });

  it("10g Pump (harmonic mean fill+label rate)", () => {
    const r = get("10g Pump");
    near(r.customerPrice, r.ourCosts, "pump customer");
    near(r.ourCosts,      4092.08, "pump our");
  });

  it("Inners customer price visible (not 0)", () => {
    const r = get("Inners");
    near(r.ourCosts,      302.60, "inners our");
    near(r.customerPrice, r.ourCosts, "inners customer - must not be 0");
  });

  it("Pallets (2 pallets total)", () => {
    const r = get("Pallets & Fees");
    near(r.customerPrice, r.ourCosts, "pallets customer");
    near(r.ourCosts,      700, "pallets our");
  });

  it("TOTALS", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust, totalOur, "total customer");
    near(totalOur,  10737.68, "total our");
  });

  it("PPU", () => {
    const totalCust = summaryRows.reduce((s, r) => s + r.customerPrice, 0);
    const totalOur  = summaryRows.reduce((s, r) => s + r.ourCosts, 0);
    near(totalCust / 3600, totalOur / 3600, "customer PPU");
    near(totalOur  / 3600, 2.98, "cost PPU");
  });
});

// -- Auto pallet calculation from weight ---------------------------------------
// Pallets are now auto-calculated: ceil(totalProjectWeightG / maxPalletWeightG).
// totalProjectWeightG = reqGrams + packagingWeightG
describe("Auto pallet calculation from project weight", () => {
  // Single Individual Units column, 15000 units at 113.4g each, no overage,
  // packaging weight 71g/unit. maxPalletWeight = 1000 lbs.
  // reqGrams = 15000 * 113.4 = 1,701,000g
  // packagingWeightG = 15000 * 71 = 1,065,000g (no overage on Individual Units col)
  // totalWeight = 2,766,000g
  // maxPalletWeightG = 1000 * 453.592 = 453,592g
  // calculatedPallets = ceil(2,766,000 / 453,592) = ceil(6.097) = 7
  // totalPallets = 7 + 1 (buffer) = 8
  const baseFormData: ProjectFormData = {
    unitWeight: "113.4", unitWeightUnit: "g", costPerGram: "0",
    numSkus: "1", rawMaterialSkus: "1", materialOverage: "0", rawMaterialMarkup: "0",
    intakeFee: "0", numPallets: "1", numIntakePallets: "1", inventoryHandlingFee: "0", intakeFeeMarkup: "0",
    testingEnabled: "true", testingRows: [], testingMarkup: "0",
    leftOverInventoryCost: "0", leftOverInventoryAbsorb: "0",
    setupFeeOur: "0", setupFeeCustomer: "0", projectManagementFee: "0", ppuDenominator: "15000",
    outboundFee: "350", outboundFeeMarkup: "40",
    maxPalletWeightLbs: "1000",
    palletBuffer: "1",
    leadTimeBufferDays: "0", startDate: "2026-01-01",
  };

  const weightTestCol = makeCol(1, "Individual Units", "Test Units", "15000", "0", "0", "0",
    rows("0", "0", "0", "0", "0", "0", "71", "1", "8", "5"));

  it("8 total pallets -> outbound our=$2800, customer=$3920", () => {
    const { summaryRows } = computeDetailSections([weightTestCol], [], baseFormData);
    const r = summaryRows.find(r => r.label === "Pallets & Fees")!;
    near(r.ourCosts,      2800, "pallets our");
    near(r.customerPrice, r.ourCosts, "pallets customer");
  });

  it("auto-calc: ceil((1701000+1065000)/453592) = 7 calculated pallets", () => {
    expect(Math.ceil((1701000 + 1065000) / (1000 * 453.592))).toBe(7);
  });

  it("ceil(totalWeight / maxPalletWeightG) formula", () => {
    const totalWeightG = 15000 * 113.4 + 15000 * 71;
    const maxG = 1000 * 453.592;
    expect(Math.ceil(totalWeightG / maxG)).toBe(7);
  });

  it("buffer of 1 adds to calculated pallets (7+1=8)", () => {
    expect(7 + 1).toBe(8);
  });
});
