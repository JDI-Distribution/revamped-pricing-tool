import { describe, expect, it } from "vitest";
import { computeColumnOutputs } from "./calculations";

describe("post-production completion speed", () => {
  it("reconciles label-only time with sequential handling and efficiency, independently of staffing", () => {
    const output = computeColumnOutputs(12, 20, 26, 3, 7, 5, 0, 5_000, 2, 0, 0, 20);
    expect(output.unitsReq).toBe(5_100);
    expect(output.labelingHours).toBeCloseTo(4.25);
    expect(output.handlingHours).toBeCloseTo(7.0833333333);
    expect(output.nominalHours).toBeCloseTo(11.3333333333);
    expect(output.efficiencyHours).toBeCloseTo(2.8333333333);
    expect(output.totalHrsReq).toBeCloseTo(14.1666666667);
    expect(output.ourLaborCost).toBeCloseTo(14.1666666667 * 26);
    expect(output.leadTimeDays).toBeCloseTo(output.totalHrsReq / (3 * 7));
  });
  it("keeps waste units but adds no time or labor when all operation speeds are zero", () => {
    const output = computeColumnOutputs(
      0, 20, 26, 1, 7, 5, 0,
      1_000, 5, 0, 35, 0, 0,
    );

    expect(output.unitsReq).toBe(1_050);
    expect(output.effRate).toBe(0);
    expect(output.totalMinReq).toBe(0);
    expect(output.ourLaborCost).toBe(0);
    expect(output.leadTimeDays).toBe(0);
  });

  it("still times an explicitly configured label operation", () => {
    const output = computeColumnOutputs(
      0, 20, 26, 1, 7, 5, 0,
      1_000, 5, 0, 35, 5, 0,
    );

    expect(output.unitsReq).toBe(1_050);
    expect(output.effRate).toBe(4);
    expect(output.totalMinReq).toBe(262.5);
  });
});
