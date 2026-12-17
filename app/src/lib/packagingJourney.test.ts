import { describe, expect, it } from "vitest";
import type { PackagingLevel } from "./types";
import {
  generatedPackagingActionDescription,
  packagingDepartment,
  PACKAGING_DEPARTMENTS,
  inferPackagingJourneyRole,
  normalizePackagingJourney,
  packagingActionDescription,
  packagingJourneyIssues,
} from "./packagingJourney";

describe("packaging journey", () => {
  const level = (id: string, customLevelName: string, units = 0) => ({
    id,
    customLevelName,
    packagingLevel: "",
    packagingType: "",
    units,
  } as PackagingLevel);

  it("generates real finishing actions even when additional handling speed is zero", () => {
    const pump = { ...level("pump", "Pump"), labelEnabled: true, labelTypeName: "Pump label", tabsEnabled: true, tabTypeName: "Security tab", fillRatePerMin: 0 };
    expect(generatedPackagingActionDescription([pump], 0)).toBe("Apply Pump label to Pump; then Apply Security tab to Pump");
    expect(generatedPackagingActionDescription([{ ...pump, labelsSelected: false }], 0)).toBe("Apply Security tab to Pump");
    expect(generatedPackagingActionDescription([{ ...pump, decorationMethod: "custom_artwork", tabsEnabled: false }], 0)).toBe("No label or tab application selected for Pump");
  });

  it("uses only approved departments and maps saved legacy assignments", () => {
    expect(PACKAGING_DEPARTMENTS).toEqual(["Production", "Retail Packaging", "Warehouse/Palletization", "Custom"]);
    for (const saved of ["Primary Packaging", "Secondary Packout"]) {
      expect(packagingDepartment({ ...level("pump", "Pump"), department: saved } as unknown as PackagingLevel)).toBe("Retail Packaging");
    }
    expect(packagingDepartment({ ...level("pump", "Pump"), department: "Production" })).toBe("Production");
    expect(normalizePackagingJourney([level("pump", "Pump"), level("pallet", "Pallet")]).map(l => l.department)).toEqual(["Retail Packaging", "Warehouse/Palletization"]);
  });

  it("infers common packaging roles", () => {
    expect(inferPackagingJourneyRole({ customLevelName: "0.5g Sachet", packagingType: "", packagingCategory: "", packagingSubcategory: "" })).toBe("unit");
    expect(inferPackagingJourneyRole({ customLevelName: "Retail Carton", packagingType: "", packagingCategory: "", packagingSubcategory: "" })).toBe("carton");
    expect(inferPackagingJourneyRole({ customLevelName: "SRD", packagingType: "", packagingCategory: "", packagingSubcategory: "" })).toBe("inner_shipper");
    expect(inferPackagingJourneyRole({ customLevelName: "Master Shipper", packagingType: "", packagingCategory: "", packagingSubcategory: "" })).toBe("master_shipper");
  });

  it("describes the physical transition between adjacent levels", () => {
    const unit = level("unit", "0.5g Sachet", 1);
    const carton = { ...level("carton", "Small Carton", 10), unitsRefId: unit.id };
    expect(packagingActionDescription([unit, carton], 1)).toBe("Pack 10 \u00d7 0.5g Sachet into Small Carton");
  });


  it("regenerates names when the component or pack ratio changes", () => {
    const unit = level("pump", "10 g Pump", 1000);
    const carton = { ...level("carton", "Retail Carton", 10), unitsRefId: unit.id };
    expect(generatedPackagingActionDescription([unit, carton], 0)).toBe("No label or tab application selected for 10 g Pump");
    expect(generatedPackagingActionDescription([unit, { ...carton, units: 12 }], 1)).toBe("Pack 12 \u00d7 10 g Pump into Retail Carton");
    expect(generatedPackagingActionDescription([{ ...unit, customLevelName: "20 g Pump" }, carton], 1)).toBe("Pack 10 \u00d7 20 g Pump into Retail Carton");
  });

  it("uses the referenced source rather than an unrelated adjacent component", () => {
    const unit = level("pump", "Pump", 1000);
    const insert = level("insert", "Insert", 1000);
    const carton = { ...level("carton", "Carton", 10), unitsRefId: unit.id };
    expect(generatedPackagingActionDescription([unit, insert, carton], 2)).toBe("Pack 10 \u00d7 Pump into Carton");
  });

  it("never interprets standalone project counts as pack ratios", () => {
    const unit = level("pump", "Pump", 1000);
    const carton = level("carton", "Carton", 100);
    expect(generatedPackagingActionDescription([unit, carton], 1)).toBe("Pack Pump into Carton");
    expect(generatedPackagingActionDescription([unit, { ...carton, perOuter: 10 }], 1)).toBe("Pack 10 \u00d7 Pump into Carton");
  });

  it("describes pallet work and waste-only steps from their context", () => {
    const shipper = level("shipper", "Master Shipper", 60);
    const pallet = { ...level("pallet", "Pallet", 12), unitsRefId: shipper.id, journeyRole: "pallet" as const };
    expect(generatedPackagingActionDescription([shipper, pallet], 1)).toBe("Stack 12 \u00d7 Master Shipper on Pallet and wrap");
    expect(generatedPackagingActionDescription([{ ...shipper, fillRatePerMin: 0 }], 0)).toBe("Handle Master Shipper (no packing labor)");
  });

  it("preserves manual wording until its override is cleared", () => {
    const pump = { ...level("pump", "Pump", 1000), actionDescription: "Customer-approved wording" };
    expect(packagingActionDescription([pump], 0)).toBe("Customer-approved wording");
    expect(generatedPackagingActionDescription([pump], 0)).toBe("No label or tab application selected for Pump");
    expect(packagingActionDescription([{ ...pump, actionDescription: "" }], 0)).toBe("No label or tab application selected for Pump");
  });

  it("handles custom component names and missing or invalid references", () => {
    const custom = { ...level("custom", ""), packagingType: "custom_mode", customTypeName: "Custom pouch" };
    expect(generatedPackagingActionDescription([custom], 0)).toBe("No label or tab application selected for Custom pouch");
    expect(generatedPackagingActionDescription([], 0)).toBe("");
    expect(generatedPackagingActionDescription([level("a", "Pump"), { ...level("b", "Carton", 100), unitsRefId: "missing" }], 1)).toBe("Pack Pump into Carton");
  });

  it("normalizes legacy levels and flags reverse chronology", () => {
    const shipper = { ...level("shipper", "Master Shipper"), journeyRole: undefined };
    const unit = { ...level("unit", "Pouch"), journeyRole: undefined };
    const normalized = normalizePackagingJourney([shipper, unit]);
    expect(normalized[1].unitsRefId).toBe(normalized[0].id);
    expect(packagingJourneyIssues(normalized)).toHaveLength(1);
  });
});
