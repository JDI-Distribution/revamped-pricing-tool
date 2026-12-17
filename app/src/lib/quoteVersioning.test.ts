import { describe, expect, it } from "vitest";
import { ProjectFormData } from "./types";
import { CustomerInfo } from "./generateQuotePDF";
import { resolveUpdatedQuoteIdentity } from "./quoteVersioning";

const formData = {
  ppuDenominator: 500,
  unitWeight: 154,
  unitWeightUnit: "g",
} as unknown as ProjectFormData;

const customer = {
  customer: "test",
  productName: "Level 1",
  productSku: "SKU-42",
} as unknown as CustomerInfo;

describe("quote name updates", () => {
  it("refreshes an automatic name while retaining its date and version", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "10,000_1g_Level 1_test_2026-09-23_v1",
      previousBaseName: "10,000_1g_Level 1_test_2026-09-23",
      storedVersion: 1,
      formData,
      customer,
      ppuDenominator: 500,
    });

    expect(result.name).toBe("Level 1_SKU-42_500_154g_test_2026-09-23_v1");
    expect(result.nameMode).toBe("auto");
  });

  it("does not replace a manually renamed quote", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "Customer-approved option",
      previousBaseName: "10,000_1g_Level 1_test_2026-09-23",
      storedVersion: 1,
      nameMode: "manual",
      formData,
      customer,
      ppuDenominator: 500,
    });

    expect(result.name).toBe("Customer-approved option");
    expect(result.nameMode).toBe("manual");
  });

  it("migrates a legacy generated name even when its stored base metadata is missing", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "10,000_1g_Level 1_test_2026-09-23_v1",
      nameMode: "manual",
      formData,
      customer,
      ppuDenominator: 500,
    });

    expect(result.name).toBe("Level 1_SKU-42_500_154g_test_2026-09-23_v1");
    expect(result.manuallyRenamed).toBe(false);
  });

  it("updates a legacy automatic name that has no version suffix", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "200_154g_Level 1_test_2026-09-23",
      nameMode: "manual",
      manuallyRenamed: false,
      formData: { ...formData, unitWeight: 5 } as unknown as ProjectFormData,
      customer,
      ppuDenominator: 1_000,
    });

    expect(result.name).toBe("Level 1_SKU-42_1,000_5g_test_2026-09-23_v1");
    expect(result.nameMode).toBe("auto");
    expect(result.manuallyRenamed).toBe(false);
  });

  it("preserves a custom final suffix while updating generated quantities", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "200_154g_Level 1_test_2026-09-23_final",
      previousBaseName: "200_154g_Level 1_test_2026-09-23",
      storedVersion: 2,
      nameMode: "manual",
      manuallyRenamed: true,
      formData: { ...formData, unitWeight: 5 } as unknown as ProjectFormData,
      customer,
      ppuDenominator: 1_000,
    });

    expect(result.name).toBe("Level 1_SKU-42_1,000_5g_test_2026-09-23_final");
    expect(result.customSuffix).toBe("final");
    expect(result.nameMode).toBe("auto");
  });

  it("places a manual SKU directly after the product name", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "10,000_1g_Level 1_test_2026-09-23_v1",
      storedVersion: 1,
      formData,
      customer,
      ppuDenominator: 500,
    });

    expect(result.name.startsWith("Level 1_SKU-42_")).toBe(true);
  });

  it("preserves an explicitly renamed quote even when it resembles a generated name", () => {
    const result = resolveUpdatedQuoteIdentity({
      currentName: "10,000_1g_Custom_Name_2026-09-23_v1",
      nameMode: "manual",
      manuallyRenamed: true,
      formData,
      customer,
      ppuDenominator: 500,
    });

    expect(result.name).toBe("10,000_1g_Custom_Name_2026-09-23_v1");
    expect(result.manuallyRenamed).toBe(true);
  });
});
