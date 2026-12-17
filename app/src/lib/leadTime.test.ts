import { describe, expect, it } from "vitest";
import { ProjectFormData, SummaryTableRow } from "./types";
import { buildLeadTimeSchedule, calculateBufferForEndDate, calculateLeadTimeEndDate, calculateRequestedLeadTimeDays, effectiveLeadTimeStartDate } from "./leadTime";

const formData = {
  unitWeight: "1",
  unitWeightUnit: "g",
  leadTimeBufferDays: "5",
  startDate: "2026-09-21",
} as unknown as ProjectFormData;

describe("lead time schedule", () => {
  it("calculates the end date in business days", () => {
    expect(calculateLeadTimeEndDate("2026-09-21", 5)).toBe("2026-09-28");
  });

  it("derives the buffer required to land on a selected end date", () => {
    expect(calculateBufferForEndDate("2026-09-21", "2026-10-02", 5)).toBe(4);
  });

  it("calculates requested lead time from the selected dates", () => {
    expect(calculateRequestedLeadTimeDays("2026-09-21", "2026-10-02")).toBe(9);
    expect(calculateRequestedLeadTimeDays("2026-10-02", "2026-09-21")).toBe(0);
  });

  it("combines operational lead time and buffer", () => {
    const summaryRows = [{ label: "Level 1", leadTimeWeeks: 2 }] as SummaryTableRow[];
    const result = buildLeadTimeSchedule({ formData, processes: [], summaryTableRows: summaryRows });
    expect(result.originalDays).toBe(10);
    expect(result.finalDays).toBe(15);
    expect(calculateLeadTimeEndDate(formData.startDate, result.finalDays)).toBe("2026-10-12");
  });

  it("uses today unless the start date was manually overridden", () => {
    const today = new Date("2026-09-26T12:00:00");
    expect(effectiveLeadTimeStartDate({ startDate: "2026-09-25", startDateManuallySet: "false" }, today)).toBe("2026-09-26");
    expect(effectiveLeadTimeStartDate({ startDate: "2026-09-25", startDateManuallySet: "true" }, today)).toBe("2026-09-25");
  });
});


describe("schedule dates for large draft process quantities",()=>{
  it("leaves an unrepresentable date blank rather than crashing the quote",()=>{
    expect(calculateLeadTimeEndDate("2026-11-16",140686419)).toBe("");
    expect(calculateLeadTimeEndDate("2026-11-16",Number.POSITIVE_INFINITY)).toBe("");
    expect(calculateLeadTimeEndDate("2026-11-16",Number.NaN)).toBe("");
  });
});
