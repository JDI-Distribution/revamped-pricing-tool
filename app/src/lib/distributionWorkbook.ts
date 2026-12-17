import type ExcelJS from "exceljs";
import { calculateDistributionCharges } from "./distributionCharges";
import type { DistributionCharge } from "./types";

export function addDistributionChargesWorksheet(workbook: ExcelJS.Workbook, charges: DistributionCharge[] | undefined, units: number) {
  const results = calculateDistributionCharges(charges, units);
  if (!results.length) return results;
  const sheet = workbook.addWorksheet("Distribution Charges");
  sheet.columns = [
    { header: "Description", width: 36 }, { header: "Charge Basis", width: 22 },
    { header: "Display As", width: 25 }, { header: "Cost Amount", width: 16 },
    { header: "Quantity", width: 16 },
    { header: "Total Cost", width: 18 }, { header: "Selling Price", width: 18 },
    { header: "Cost PPU", width: 18 }, { header: "Selling PPU", width: 18 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const result of results) {
    const row = sheet.addRow([
      result.description || "Manual Charge", result.basis === "per_unit" ? "Per finished unit" : "Fixed project cost",
      result.separateLineItem ? "Own line item" : "Included in Distribution", result.amount,
      result.quantity, result.ourCost, result.sellingPrice,
      units > 0 ? result.ourCost / units : 0, units > 0 ? result.sellingPrice / units : 0,
    ]);
    for (const column of [4, 6, 7, 8, 9]) row.getCell(column).numFmt = '"$"#,##0.0000';
  }
  workbook.calcProperties.fullCalcOnLoad = true;
  return results;
}
