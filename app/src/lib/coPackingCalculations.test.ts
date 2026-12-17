import { describe, expect, it } from "vitest";
import {
  calculateProcessElapsedHours,
  calculateProcessLaborHours,
  processCapacityMultiplier,
} from "./coPackingCalculations";
import type { CoPackingProcess } from "./types";

const process = (numStaff: number, numMachines: number) => ({
  processSpeedValue: 100,
  processSpeedUnit: "units / hr",
  batchSizeValue: 0,
  efficiencyBuffer: 0,
  minLaborHrs: 0,
  numStaff,
  numMachines,
} as CoPackingProcess);

describe("production labor and elapsed time", () => {
  it("keeps labor hours at the one-operator, one-machine baseline", () => {
    const proc = process(4, 1);

    expect(calculateProcessLaborHours(proc, 20_000, 10)).toBe(20);
    expect(calculateProcessElapsedHours(proc, 20_000, 10)).toBe(5);
  });

  it("uses both operators and machines as elapsed-time capacity", () => {
    const proc = process(4, 2);

    expect(processCapacityMultiplier(proc)).toBe(8);
    expect(calculateProcessLaborHours(proc, 20_000, 10)).toBe(20);
    expect(calculateProcessElapsedHours(proc, 20_000, 10)).toBe(2.5);
  });

  it("normalizes weight speed units before calculating hours", () => {
    const grams = { ...process(1, 1), processSpeedValue: 1_000, processSpeedUnit: "g / hr" };
    const kilograms = { ...grams, processSpeedValue: 1, processSpeedUnit: "kg / hr" };
    const pounds = { ...grams, processSpeedValue: 2.20462442, processSpeedUnit: "lbs / hr" };

    expect(calculateProcessLaborHours(grams, 10_000)).toBeCloseTo(10, 6);
    expect(calculateProcessLaborHours(kilograms, 10_000)).toBeCloseTo(10, 6);
    expect(calculateProcessLaborHours(pounds, 10_000)).toBeCloseTo(10, 5);
  });

  it("normalizes batch size units against the canonical gram quantity", () => {
    const grams = {
      ...process(1, 1),
      processSpeedValue: 2,
      processSpeedUnit: "batches / hr",
      batchSizeValue: 1_000,
      batchSizeUnit: "g",
    };
    const kilograms = { ...grams, batchSizeValue: 1, batchSizeUnit: "kg" };
    const units = { ...grams, batchSizeValue: 100, batchSizeUnit: "units" };

    expect(calculateProcessLaborHours(grams, 10_000, 10)).toBe(5);
    expect(calculateProcessLaborHours(kilograms, 10_000, 10)).toBe(5);
    expect(calculateProcessLaborHours(units, 10_000, 10)).toBe(5);
  });
});
