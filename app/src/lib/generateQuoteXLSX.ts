import {applySequentialOverages} from "./quantityMath";
import {assortmentActive, standardAssortment} from "./rawMaterialAssortment";
import {addAssortmentWorksheet} from "./assortmentWorkbook";
import type {PackagingLevel} from "./types";
import { calculateDistributionCharges } from "./distributionCharges";
import { addDistributionChargesWorksheet } from "./distributionWorkbook";
import ExcelJS from "exceljs";
import { ProjectFormData, SummaryRow } from "./types";
import { MoqPricingRow } from "./ProjectContext";
import { Column } from "./types";
import { BrandId, CustomerInfo } from "./generateQuotePDF";

// --- helpers ------------------------------------------------------------------

const n = (s: string | undefined) => parseFloat(s || "0") || 0;

// Convert ISO date string "YYYY-MM-DD" to Excel serial number (days since 1900-01-00)
function dateToSerial(iso: string): number {
  if (!iso) return 0;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 0;
  // Excel epoch: Jan 0, 1900 = day 0; JS epoch: Jan 1, 1970
  // Excel serial = (JS ms / ms-per-day) + 25569 (days from 1900-01-01 to 1970-01-01)
  return Math.round(d.getTime() / 86400000) + 25569;
}

// --- column helpers -----------------------------------------------------------

// Find the first column of a given level in the columns array
function colByLevel(columns: Column[], level: string): Column | undefined {
  return columns.find((c) => c.level === level);
}

// --- main export -------------------------------------------------------------

export interface XlsxExportArgs {
  formData:            ProjectFormData;
  packagingLevels?: PackagingLevel[];
  rawMaterialWasteRates?: number[];
  allMoqResults:       MoqPricingRow[];
  perMoqSummaryRows:   Map<number, SummaryRow[]>;
  columns:             Column[];           // raw (base) columns from ProjectContext
  customer:            CustomerInfo;
  selectedBrand:       BrandId;
  moqMargins:          Record<number, string>; // legacy caller compatibility
  whatIfPpus?:         Record<number, string>;
  adjustedRevenue?:    number;
  projectCost?:        number;
  projectRows?:        Array<{ label: string; sellingPrice: number; ourCost: number }>;
  selectedMoq:         MoqPricingRow;     // the MOQ the user chose in the selection modal
  primaryProductName?: string;            // first packaging summary row type name
  primaryDelivQty?:    number;            // primary delivered qty (for filename)
}

export async function generateQuoteXLSX(args: XlsxExportArgs): Promise<void> {
  const { formData, allMoqResults, perMoqSummaryRows, columns, customer, selectedMoq,
          primaryProductName = "", primaryDelivQty = 0 } = args;

  // 1. Fetch the template from /app/costing_template.xlsx
  const resp = await fetch("/app/costing_template.xlsx");
  if (!resp.ok) throw new Error(`Could not load template: ${resp.status}`);
  const arrayBuffer = await resp.arrayBuffer();

  // 2. Load into ExcelJS
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arrayBuffer);

  const ws = wb.getWorksheet("Co Packing Inputs");
  if (!ws) throw new Error("Template is missing 'Co Packing Inputs' sheet");

  // Use the user-selected MOQ for quantity/pack cells
  const firstMoq    = selectedMoq ?? allMoqResults[0];
  const moqQty      = n(firstMoq?.moqRow.moq) || n(firstMoq?.moqRow.individualUnits);
  const moqPack     = n(firstMoq?.moqRow.unitsPerInner);

  // 3. Map app columns to template sections.
  // For Inner / Case: prefer the column whose unitsPerInner matches the selected MOQ's
  // pack size so row-data (fill rate, cost/unit, etc.) is correct for that pack.
  const col1 = colByLevel(columns, "Individual Units");
  const col2 = colByLevel(columns, "Final Kit Units");
  const col3 = moqPack > 0
    ? (columns.find((c) => c.level === "Inner / Case" && n(c.unitsPerInner) === moqPack)
       ?? colByLevel(columns, "Inner / Case"))
    : colByLevel(columns, "Inner / Case");
  const col4 = colByLevel(columns, "Shipper / Outer");

  // Helper: write a value to a cell by address (e.g. "H5"), preserving style/formula
  const set = (addr: string, value: string | number) => {
    const cell = ws.getCell(addr);
    cell.value = value;
  };

  // -- G/H: Customer Project Overview inputs ---------------------------------
  set("H3",  col1?.type ?? "4oz Sachets");                       // Packaging Type 1
  set("H4",  col2?.type ?? "4oz Tins");                          // Packaging Type 2
  set("H5",  moqQty || n(col1?.units || formData.ppuDenominator)); // # of units Pkg 1
  set("H6",  moqQty || n(col2?.units || formData.ppuDenominator)); // # of units Final Kit
  set("H7",  n(formData.unitWeight));                              // Unit size (g)
  set("H8",  moqPack > 0 ? moqPack : 24);                          // Units per inner
  set("H9",  firstMoq ? n(firstMoq.moqRow.innersPerMaster) : 0);  // Inners per master
  set("H10", n(formData.setupFeeOur));                        // Setup + QA fee (customer)
  set("H12", moqQty || n(formData.ppuDenominator));               // PPU Denominator

  set("H27", n(formData.leadTimeBufferDays));                    // Lead time buffer (days)

  // H34 is Start Date - template stores as Excel serial number
  const startSerial = dateToSerial(formData.startDate);
  if (startSerial > 0) {
    const cell = ws.getCell("H34");
    cell.value = startSerial;
    // Keep whatever number format the template already has for dates
  }

  // H39: Landed price per lb - template has 4.18, not directly in our formData.
  // Derived from the active material mode, including an explicit zero.
  const tierForm={...formData,...(firstMoq?.moqRow.costPerGram!==undefined&&firstMoq.moqRow.costPerGram!==''?{rawMaterialRateOverride:firstMoq.moqRow.costPerGram}:{})};
  const assortmentBase=assortmentActive(formData.rawMaterialAssortment)?standardAssortment(tierForm,args.packagingLevels||[],undefined,n(firstMoq?.moqRow.individualUnits)||moqQty):null;
  const assortment=assortmentBase?standardAssortment(tierForm,args.packagingLevels||[],applySequentialOverages(assortmentBase.chargeableGrams,args.rawMaterialWasteRates||[]),n(firstMoq?.moqRow.individualUnits)||moqQty):null;
  const effectiveRawRate=(formData.rawMaterialProvider||'customer')==='customer'?0:assortment?(assortment.chargeableGrams>0?assortment.knownCost/assortment.chargeableGrams:assortment.effectiveRate):n(formData.costPerGram);
  const landedPricePerLb = effectiveRawRate * 453.592;
  if (landedPricePerLb >= 0) set("H39", landedPricePerLb);

  set("H44", moqQty || n(col1?.units || formData.ppuDenominator)); // Units (same as H5)
  set("H45", moqPack > 0 ? moqPack : 24);                         // Units per case pack

  // -- J/K: Raw Material inputs ----------------------------------------------
  set("K3",  n(formData.materialOverage) / 100);                 // Overage rate (decimal)
  set("K4",  n(formData.intakeFee));                             // Intake fee per pallet
  set("K5",  n(formData.numPallets));                            // # of pallets
  // K6 = # of Product SKUs (template uses K6, not K5 for SKUs based on inspection)
  set("K6",  n(formData.numSkus));                               // # of Product SKUs
  set("K7",  (formData.testingRows ?? []).reduce((sum, r) => sum + (r.cost ?? 0), 0)); // Total testing cost / SKU
  if(assortment)set("J9", "Allocated raw material cost / g (includes sample mix)");
  set("K9",  effectiveRawRate);                           // Cost per gram
  set("K10", 0);                 // Left over inventory cost
  set("K11", n(formData.leftOverInventoryAbsorb) / 100);         // Left over inventory absorb %

  // Markup section (rows 17-19)
  set("K17", 0);                 // Intake fee markup %
  set("K18", 0);                   // Testing markup %
  set("K19", 0);               // Raw material markup %

  // -- M/N: Packaging 1 (Individual Units) inputs ---------------------------
  if (col1) {
    set("N3",  n(col1.rows?.["Overage Rate"]) / 100);
    set("N4",  n(col1.rows?.["Wage Rate"]));
    set("N5",  n(col1.rows?.["Unit Fill Rate / min"]));
    set("N6",  n(col1.rows?.["Packaging Cost / unit"]));
    set("N7",  n(col1.rows?.["Label Print Cost / unit"]));
    set("N8",  n(col1.rows?.["Label Apply Rate / min"]));
    set("N9",  0);                                                // packaging weight (g) - not stored per-column in our model
    set("N10", n(col1.rows?.["No. of Staff / Stations"]));
    set("N11", n(col1.rows?.["Hrs / Shift"]));
    set("N12", n(col1.rows?.["Working Days"]) || 5);
    // Markup rows
    set("N17", n(col1.efficiency) / 100);                        // Efficiency buffer %
    set("N18", 0);                             // Labor cost markup %
    set("N19", 0);                          // Cost per unit markup %
  }

  // -- P/Q: Packaging 2 (Final Kit Units) inputs ----------------------------
  if (col2) {
    set("Q3",  n(col2.rows?.["Overage Rate"]) / 100);
    set("Q4",  n(col2.rows?.["Wage Rate"]));
    set("Q5",  n(col2.rows?.["Unit Fill Rate / min"]));
    set("Q6",  n(col2.rows?.["Packaging Cost / unit"]));
    set("Q7",  n(col2.rows?.["Label Print Cost / unit"]));
    set("Q8",  col2.tabs ? n(col2.rows?.["Tab Cost / unit"]) : 0);
    set("Q9",  n(col2.rows?.["Label Apply Rate / min"]));
    set("Q10", 0);                                                // packaging weight (g)
    set("Q11", n(col2.rows?.["No. of Staff / Stations"]));
    set("Q12", n(col2.rows?.["Hrs / Shift"]));
    set("Q13", n(col2.rows?.["Working Days"]) || 5);
    set("Q17", n(col2.efficiency) / 100);
    set("Q18", 0);
    set("Q19", 0);
  }

  // -- S/T: Packout 1 - Inners inputs ---------------------------------------
  if (col3) {
    set("T3",  n(col3.rows?.["Overage Rate"]) / 100);
    set("T4",  n(col3.rows?.["Wage Rate"]));
    set("T5",  n(col3.rows?.["Unit Fill Rate / min"]));
    set("T6",  n(col3.rows?.["Packaging Cost / unit"]));
    set("T7",  0);                                                // carton weight (g) - not in our model
    set("T8",  n(col3.rows?.["No. of Staff / Stations"]));
    set("T9",  n(col3.rows?.["Hrs / Shift"]));
    set("T10", n(col3.rows?.["Working Days"]) || 5);
    set("T17", n(col3.efficiency) / 100);
    set("T18", 0);
    set("T19", 0);
  }

  // -- V/W: Packout 2 - Shippers inputs -------------------------------------
  if (col4) {
    set("W3",  n(col4.rows?.["Overage Rate"]) / 100);
    set("W4",  n(col4.rows?.["Wage Rate"]));
    set("W5",  n(col4.rows?.["Unit Fill Rate / min"]));
    set("W6",  n(col4.rows?.["Packaging Cost / unit"]));
    set("W7",  0);                                                // carton weight (g)
    set("W8",  n(col4.rows?.["No. of Staff / Stations"]));
    set("W9",  n(col4.rows?.["Hrs / Shift"]));
    set("W10", n(col4.rows?.["Working Days"]) || 5);
    set("W17", n(col4.efficiency) / 100);
    set("W18", 0);
    set("W19", 0);
  }

  // -- Y/Z: Packout 3 - Pallets & Outbound inputs ---------------------------
  set("Z3",  n(formData.outboundFee));                           // Outbound fee per pallet
  // Z4: total pallets - derive from pallet summary row: palletOurCost / outboundFee
  const moqSRows    = perMoqSummaryRows.get(firstMoq?.moqRow.id ?? -1) ?? [];
  const palletSRow  = moqSRows.find(r => r.label === "Pallets & Fees");
  const outFeeXlsx  = n(formData.outboundFee);
  const distributionUnits = n(firstMoq?.moqRow.individualUnits) || moqQty || n(formData.ppuDenominator);
  const distributionCharges = calculateDistributionCharges(formData.distributionCharges, distributionUnits);
  const includedChargeCost = distributionCharges.filter(charge => !charge.separateLineItem).reduce((sum, charge) => sum + charge.ourCost, 0);
  const palletCount = (palletSRow && outFeeXlsx > 0)
    ? Math.round((palletSRow.ourCosts - includedChargeCost) / outFeeXlsx)
    : 0;
  set("Z4",  palletCount);
  set("Z17", 0);               // Outbound fee markup %
  set("Z18", n(formData.palletBuffer) || 1);                     // Added pallets buffer

  // -- C61: What If - Lowered Sale Price (customer PPU from selected MOQ) --
  if (firstMoq) {
    const rawPpu = args.whatIfPpus?.[firstMoq.moqRow.id] ?? args.whatIfPpus?.[0];
    const sellPpu = Number(rawPpu);
    const adjPPU = args.adjustedRevenue !== undefined && distributionUnits > 0
      ? args.adjustedRevenue / distributionUnits
      : Number.isFinite(sellPpu) && sellPpu > 0 ? sellPpu : firstMoq.ppuCost;
    if (adjPPU > 0) set("C61", adjPPU);
  }

  // Keep the fixed costing template and add an auditable charge worksheet.
  const exportedCharges = addDistributionChargesWorksheet(wb, formData.distributionCharges, distributionUnits);
  if (exportedCharges.length) {
    const lastChargeRow = exportedCharges.length + 1;
    for (const [address, column] of [["C56", "G"], ["D56", "F"]] as const) {
      const cell = ws.getCell(address);
      const existing = cell.value;
      const formula = existing && typeof existing === "object" && "formula" in existing ? existing.formula : String(existing || 0);
      cell.value = { formula: `(${formula})+SUM('Distribution Charges'!${column}2:${column}${lastChargeRow})` };
    }
  }

  // Legacy template cells stay neutral and are hidden, preserving formula references.
  for (const address of ["K17", "K18", "K19", "N18", "N19", "Q18", "Q19", "T18", "T19", "W18", "W19", "Z17"]) set(address, 0);
  ws.eachRow(row => row.eachCell(cell => {
    if (typeof cell.value === "string" && /mark\s*up|\bmkp\b/i.test(cell.value)) cell.value = null;
  }));
  // Align the template summary to the same cost/price rows used by the app and PDF.
  if (args.projectRows) {
    const rows = args.projectRows.length <= 7 ? args.projectRows : [
      ...args.projectRows.slice(0, 6),
      args.projectRows.slice(6).reduce((total, row) => ({ label: "Other project costs", sellingPrice: total.sellingPrice + row.sellingPrice, ourCost: total.ourCost + row.ourCost }), { label: "Other project costs", sellingPrice: 0, ourCost: 0 }),
    ];
    for (let index = 0; index < 7; index++) {
      const row = rows[index];
      set(`B${50 + index}`, row?.label ?? "");
      set(`C${50 + index}`, row?.sellingPrice ?? 0);
      set(`D${50 + index}`, row?.ourCost ?? 0);
    }
  }
  set("H22", n(formData.setupFeeOur));
  ws.getCell("C45").value = { formula: "H22" };
  if (args.projectCost !== undefined) set("D57", args.projectCost);
  if (args.adjustedRevenue !== undefined) set("C57", args.adjustedRevenue);

  // 4. Generate and download
  if(assortment&&(formData.rawMaterialProvider||'customer')!=='customer')addAssortmentWorksheet(wb,assortment);
  const buffer = await wb.xlsx.writeBuffer();
  const blob   = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url    = URL.createObjectURL(blob);
  const a      = document.createElement("a");

  const safeStr = (s: string) => s.trim().replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_-]/g, "");
  const dateStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const units   = primaryDelivQty > 0
    ? String(Math.round(primaryDelivQty))
    : (firstMoq?.moqRow.moq || formData.ppuDenominator || "0");
  a.href         = url;
  a.download     = [
    safeStr(primaryProductName || customer.productName || "Quote"),
    customer.productSku ? safeStr(customer.productSku) : "",
    units,
    safeStr(`${formData.unitWeight || "0"}${formData.unitWeightUnit || "g"}`),
    safeStr(customer.customer || "Customer"),
    dateStr,
  ].filter(Boolean).join("_") + ".xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
