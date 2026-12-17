import {bulkTierViews} from "./bulkUom";
import { calculateBulkTier, simpleBulkLine, type BulkWorksheet } from "./bulkPricing";
export type BulkExportMode = "customer" | "preliminary";

export type BulkPdfSelection = Record<string, string[]>;
export function allBulkPdfOptions(worksheet: BulkWorksheet): BulkPdfSelection {
  return Object.fromEntries(worksheet.lines.map(line => [line.id, line.tiers.map(tier => tier.id)]));
}
export function selectedBulkPdfOptions(worksheet: BulkWorksheet): BulkPdfSelection {
  return Object.fromEntries(worksheet.lines.map(line => {
    const tier = line.tiers.find(tier => tier.id === line.selectedTierId) || line.tiers[0];
    return [line.id, tier ? [tier.id] : []];
  }));
}
export function bulkPdfRows(worksheet: BulkWorksheet, selection: BulkPdfSelection) {
  return worksheet.lines.map(simpleBulkLine).flatMap(line => line.tiers
    .filter(tier => selection[line.id]?.includes(tier.id))
    .map(tier => ({ line, tier, result: calculateBulkTier(line, tier) })));
}
export function bulkPdfErrors(worksheet: BulkWorksheet, selection: BulkPdfSelection, mode: BulkExportMode = "customer") {
  const rows = bulkPdfRows(worksheet, selection);
  if (!rows.length) return ["Choose at least one SKU and quantity tier."];
  if (mode === "preliminary") return [];
  return rows.flatMap(({line,tier,result}) => {
    const views=bulkTierViews(line,tier,worksheet.displayUom||"lb"),view=views.quantity;
    if(!view.valid||!views.sell.valid)return [`${line.product.sku||"Unnamed SKU"}: Define net fill weight in Packaging structure before exporting in ${view.unit}.`];
    return result.valid?[]:[`${line.product.sku||"Unnamed SKU"}, Quantity ${Number.isFinite(result.quantity)?view.quantity(result.quantity).toLocaleString("en-US",{maximumFractionDigits:8}):"not entered"} ${view.unit}: ${[...view.errors(result.errors),...result.pendingCosts.map(cost=>`${cost}: amount pending.`)].join(" ")}`];
  });
}
