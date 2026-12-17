import QuoteApprovalBar from '@/components/project/QuoteApprovalBar';
import type {ReactNode} from 'react';
import {useWorkflowStage} from '@/components/design-system/WorkflowStage';
import OutstandingInputs from '@/components/design-system/OutstandingInputs';
import {customerMissingInputs} from '@/lib/missingQuoteInputs';
import {assortmentActive,standardAssortment,coPackingAssortment} from "@/lib/rawMaterialAssortment";
import {TextMorph} from "@/components/motion-primitives/text-morph";
import {WorksheetTable,TextInput} from "@/components/design-system/controls";
import {readQuoteNames} from "@/lib/quoteReads";
import {fetchApi} from "@/lib/readCache";
import { isDistributionRow } from "@/lib/distributionCharges";
import { Fragment, useRef, useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect } from "react";
import Navbar from "@/components/navbar/Navbar";
import { useProject } from "@/lib/ProjectContext";
import { QuotePreview, buildQuotePreviews, buildCustomQtyPreview } from "@/lib/generateQuotePDF";
import { generateCoPackingExcel } from "@/lib/generateCoPackingExcel";
import PdfPreviewModal from "@/components/quote/PdfPreviewModal";
import { CustomerInfo } from "@/lib/generateQuotePDF";
import excelLogo     from "@/assets/excel.png";
import { generateQuoteXLSX } from "@/lib/generateQuoteXLSX";
import XlsxMoqModal from "@/components/quote/XlsxMoqModal";
import { computePricingTiers } from "@/lib/coPackingCalculations";
import { buildQuoteBaseName, buildVersionedQuoteName, nextQuoteRevisionVersion, quoteFamilyKey, resolveUpdatedQuoteIdentity } from "@/lib/quoteVersioning";
import { useSectionRequired } from "@/lib/SectionRequiredContext";
import { toGrams } from "@/lib/weightUnits";
import { applyAdjustedRevenueToProjectCostRows, baseDeliverableUnits, buildProjectCostRows, calculateProjectProcessCosts, moqDeliverableUnits, packagingLevelPpuOptions, ProjectCostRow, validatePriceAdjustment } from "@/lib/projectCostRows";
import { replaceCurrentUrlWithSavedQuote } from "@/lib/quoteShareLinks";
import { buildLeadTimeSchedule } from "@/lib/leadTime";
import LeadTimeSection from "@/components/project/LeadTimeSection";
import InvalidPriceAdjustmentAlert from "@/components/project/InvalidPriceAdjustmentAlert";
import { apiUrl } from "@/lib/api";

const fmt        = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD" });
const fmtPct     = (v: number) => `${v.toFixed(1)}%`;
const calcMargin = (price: number, cost: number) => price > 0 ? ((price - cost) / price) * 100 : 0;
const QUOTES_API = apiUrl("/quotes");
const CRM_PUSH_API = apiUrl("/crm/push-quote");
const CRM_PDF_UPLOAD_API = apiUrl("/crm/upload-quote-pdf");
const REVISION_SOURCE_STORAGE_KEY = "jdi_revision_source";
const blobToBase64 = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

const labelCls = "text-[0.6rem] font-semibold text-zinc-600  mb-0.5";
const isPackagingCostRow = (label: string) =>
  label !== "Setup / QA Fee" &&
  label !== "Materials" &&
  !isDistributionRow(label) &&
  !label.startsWith("Testing");
type OverviewRow = { rowIdx: number; desc: string; qty: number | null; total: number; ourCost: number; summaryLabel: string; levelIdx: number | null };

export default function QuotePage({ headlessCrmSync = false,embedded=false,approvalBar }: { headlessCrmSync?: boolean;embedded?:boolean;approvalBar?:ReactNode }) {
  const {stage}=useWorkflowStage();
  const {
    projectType,
    coPackingState,
    coPackingResults, coPackingTotals,
    coPackingProcesses,
    summaryRows, summaryTableRows, detailSections, ppuUnits,
    allMoqResults, perMoqSummaryRows, computeForQty,
    formData, moqRows, columns, hasMoqErrors,
    customer, selectedBrand,
    whatIfPpus,
    moqMargins, moqPpuInputs, moqLastEdited, costPpuOverrides,
    packagingLevels,
    selectedPpuLevelId,
    additionalFees,
    quoteApproval, setQuoteApproval,
    currentUser,
    activeMoqId,
    scenarioA: _scenarioA, scenarioB: _scenarioB, saveScenario: _saveScenario, clearScenarios: _clearScenarios,
    crmAccountId, crmDealId, crmDealName, crmContactId,
    saveState,
    markSaved,
  } = useProject();

  const [generating,      setGenerating]      = useState(false);
  const [previews,        setPreviews]        = useState<QuotePreview[] | null>(null);
  const [activeSummaryMoq, setActiveSummaryMoq] = useState<number>(() => activeMoqId || moqRows[0]?.id || 0);
  const [customPreviewing, setCustomPreviewing] = useState(false);
  const [xlsxModalOpen,   setXlsxModalOpen]   = useState(false);
  const [xlsxGenerating,  setXlsxGenerating]  = useState(false);
  const [cpXlsxGenerating, setCpXlsxGenerating] = useState(false);
  // CRM push state
  const [crmStatus, setCrmStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const autoCrmSendStarted = useRef(false);
  const [crmError, setCrmError] = useState("");
  // PDF editor regenerate mode
  const [pdfMode, setPdfMode] = useState<"standard" | "copacking" | "custom">("standard");
  // Overview table: expanded rows and process inclusion checkboxes
  const [overviewExpanded, setOverviewExpanded] = useState<Record<number, boolean>>({});
  // "total" = folded into Level 1, "line" = separate line item, "exclude" = not shown
  const [processIncluded, setProcessIncluded] = useState<Record<string, "total" | "line" | "exclude">>({});
  const { notRequired } = useSectionRequired();
  const includeSetup = !notRequired["section-cpo"];
  const includeRawMaterials = !notRequired["section-raw-materials"];
  const includeTesting = !notRequired["section-testing"];
  const includeProcesses = !notRequired["section-processes"];
  const includePackaging = !notRequired["section-packaging-summary"];
  const includePalletization = !notRequired["section-palletization"];
  const includeAdditionalFees = !notRequired["section-additional-costs"];
  const includeSummaryRow = (label: string) => {
    if (label === "Setup / QA Fee") return includeSetup;
    if (label === "Materials") return includeRawMaterials;
    if (isDistributionRow(label)) return includePalletization;
    if (label.startsWith("Testing")) return includeTesting;
    if (isPackagingCostRow(label)) return includePackaging;
    return true;
  };

  // Addition 5  -- Pricing tiers (computed live)
  const tierResults = coPackingState.tiersEnabled ? computePricingTiers(coPackingState, coPackingProcesses) : [];

  // Co-packing totals
  const cpNaturalTotal   = (() => {
    const minCharge  = 0;
    const minApplies = minCharge > 0 && coPackingTotals.totalCustomer < minCharge;
    return minApplies ? minCharge : coPackingTotals.totalCustomer;
  })();
  // Read adjusted PPU from the main page's Price Adjustment section (whatIfPpus[0] for co-packing / no-MOQ mode)
  const cpUnits      = coPackingState.unitsDelivered;
  const cpAdjPpuStr  = whatIfPpus[0];
  const cpAdjPpuVal  = cpAdjPpuStr !== undefined && cpAdjPpuStr !== "" ? parseFloat(cpAdjPpuStr) : 0;
  const cpNaturalPPU = cpUnits > 0 ? cpNaturalTotal / cpUnits : 0;
  const cpHasAdj     = cpAdjPpuVal > 0 && Math.abs(cpAdjPpuVal - cpNaturalPPU) > 0.00001;
  void (cpHasAdj ? cpAdjPpuVal * cpUnits : cpNaturalTotal); // cpAdjRevenue  -- no longer used for PDF routing

  // -- Interstitial pricing --------------------------------------------------
  const [customQty,        setCustomQty]        = useState("");
  const [customPack,       setCustomPack]        = useState("");
  const [customMargin,     setCustomMargin]      = useState("");
  const [customPpuInput,   setCustomPpuInput]    = useState("");
  const [customLastEdited, setCustomLastEdited]  = useState<"margin" | "ppu">("margin");

  const rawActiveSummaryRows = perMoqSummaryRows.get(activeSummaryMoq) ?? summaryRows;
  const activeSummaryRows = rawActiveSummaryRows.filter(row => includeSummaryRow(row.label));
  const activeSummaryTableRows = summaryTableRows.filter(row => row.isLeadTimeSummary || includeSummaryRow(row.label));
  const activeMoqResult   = allMoqResults.find(r => r.moqRow.id === activeSummaryMoq);
  const overviewPpuDenominator = (() => {
    const projectBaseUnits = baseDeliverableUnits(formData, packagingLevels) || ppuUnits;
    return activeMoqResult
      ? moqDeliverableUnits(activeMoqResult.moqRow, projectBaseUnits)
      : projectBaseUnits;
  })();
  const selectedPpuLevel = packagingLevelPpuOptions(packagingLevels, overviewPpuDenominator)
    .find(option => option.id === selectedPpuLevelId && option.quantity > 0);

  useEffect(() => {
    if (activeMoqId && activeMoqId !== activeSummaryMoq) setActiveSummaryMoq(activeMoqId);
  }, [activeMoqId, activeSummaryMoq]);

  const totalCustomerPrice = activeSummaryRows.reduce((s, r) => s + r.customerPrice, 0);

  // Adjusted customer PPU for the active MOQ  -- Price Adjustment (whatIfPpus) takes priority,
  // then MOQ Pricing Table (resolvedMoqMargins), then unadjusted.
  const activeMoqAdjPPU = (() => {
    if (!activeMoqResult) return 0;
    // 1. Price Adjustment section (whatIfPpus)
    const wiStr = whatIfPpus[activeMoqResult.moqRow.id];
    if (wiStr !== undefined && wiStr !== "") {
      const wiPpu = parseFloat(wiStr);
      if (!isNaN(wiPpu) && wiPpu > 0) return wiPpu;
    }
    return 0; // no adjustment
  })();

  // Adjusted revenue  -- MOQ adj PPU takes priority, then no-MOQ whatIfPpus[0], then unadjusted
  const adjustedRevenue = (() => {
    if (activeMoqAdjPPU > 0 && activeMoqResult) return activeMoqAdjPPU * overviewPpuDenominator;
    // No-MOQ mode: keep the quote/PDF denominator aligned with Total Project Costs.
    const wiStr0 = whatIfPpus[0];
    if (wiStr0 !== undefined && wiStr0 !== "" && overviewPpuDenominator > 0) {
      const wiPpu = parseFloat(wiStr0);
      if (!isNaN(wiPpu) && wiPpu > 0) return wiPpu * overviewPpuDenominator;
    }
    return totalCustomerPrice;
  })();
  const hasPdfPriceAdjustment = (() => {
    if (activeMoqAdjPPU > 0 && activeMoqResult) return true;
    const wiStr0 = whatIfPpus[0];
    if (wiStr0 === undefined || wiStr0 === "" || overviewPpuDenominator <= 0) return false;
    const wiPpu = parseFloat(wiStr0);
    return !isNaN(wiPpu) && wiPpu > 0;
  })();

  // -- Interstitial calc --------------------------------------------------------
  const parsedQty    = parseInt(customQty)  || 0;
  const parsedPack   = parseInt(customPack) || (moqRows[0] ? parseInt(moqRows[0].unitsPerInner) || 24 : 24);
  const parsedMargin = parseFloat(customMargin);
  const hasMargin    = customMargin !== "" && !isNaN(parsedMargin) && parsedMargin < 100;

  const sortedMoqs = [...allMoqResults]
    .filter(r => parseInt(r.moqRow.unitsPerInner) === parsedPack || parsedPack === 0)
    .sort((a, b) => parseInt(a.moqRow.moq) - parseInt(b.moqRow.moq));

  const lowerTier = sortedMoqs.filter(r => parseInt(r.moqRow.moq) <= parsedQty).at(-1) ?? null;
  const upperTier = sortedMoqs.find(r => parseInt(r.moqRow.moq) > parsedQty) ?? null;
  const isExact   = sortedMoqs.some(r => parseInt(r.moqRow.moq) === parsedQty);
  const belowMin  = parsedQty > 0 && sortedMoqs.length > 0 && parseInt(sortedMoqs[0].moqRow.moq) > parsedQty;

  const interstitialResult = parsedQty > 0 ? computeForQty(parsedQty, parsedPack) : null;

  const customPpuVal = parseFloat(customPpuInput);
  const hasPpuAdj    = customPpuInput !== "" && !isNaN(customPpuVal) && customPpuVal > 0;
  const custPPU = interstitialResult
    ? customLastEdited === "ppu" && hasPpuAdj
      ? customPpuVal
      : customLastEdited === "margin" && hasMargin
        ? interstitialResult.ppuCost / (1 - parsedMargin / 100)
        : interstitialResult.ppuCustomer
    : 0;
  const custMarginPct = custPPU > 0 && interstitialResult
    ? ((custPPU - interstitialResult.ppuCost) / custPPU) * 100
    : 0;
  const custTotal    = custPPU * (parsedQty || 1);
  const hasCustomAdj = hasMargin || hasPpuAdj;

  // Compute delivered qtys and primary product name for PDF/Excel exports
  const colItems = activeSummaryTableRows.filter(str =>
    !str.isLeadTimeSummary &&
    isPackagingCostRow(str.label) &&
    includeSummaryRow(str.label)
  );
  const deliveredQtys = colItems.map((col, index) => {
    const level = packagingLevels[index];
    return level?.cpoRequiredQty != null && level.cpoRequiredQty > 0
      ? level.cpoRequiredQty
      : level?.units || col.totalUnits || 0;
  });
  const primaryLevel = packagingLevels[0];
  const primaryProductName = (primaryLevel
    ? (primaryLevel.packagingType === "custom_mode" ? primaryLevel.customTypeName : primaryLevel.packagingType)
    : "") || customer.productName || "";

  const quoteCostProcesses = includeProcesses
    ? coPackingProcesses.filter(proc => (processIncluded[proc.id] ?? "total") !== "exclude")
    : [];
  const quoteUnitWeightG = toGrams(parseFloat(formData.unitWeight) || 0, formData.unitWeightUnit || "g");
  const quoteProcessCostSummary = calculateProjectProcessCosts(quoteCostProcesses, quoteUnitWeightG);
  const quoteProjectCostSummary = buildProjectCostRows({
    formData,
    summaryRows: activeSummaryRows,
    summaryTableRows: activeSummaryTableRows,
    packagingLevels,
    processes: quoteCostProcesses,
    processRows: quoteProcessCostSummary.rows,
    processCostTotals: quoteProcessCostSummary.totals,
    additionalFees: includeAdditionalFees ? additionalFees : [],
    notRequired,
  });
  const quoteProjectCostRows = applyAdjustedRevenueToProjectCostRows(
    quoteProjectCostSummary,
    hasPdfPriceAdjustment ? adjustedRevenue : undefined,
  );
  const priceAdjustmentValidation = validatePriceAdjustment(
    quoteProjectCostSummary,
    hasPdfPriceAdjustment ? adjustedRevenue : undefined,
  );
  const invalidPriceAdjustment = priceAdjustmentValidation?.invalid ? priceAdjustmentValidation : null;

  const overviewRows = (() => {
    const packagingLabels = activeSummaryTableRows
      .filter(row => !row.isLeadTimeSummary && isPackagingCostRow(row.label))
      .map(row => row.label);
    const levelIdxFor = (row: ProjectCostRow) => packagingLabels.indexOf(row.label);
    const levelNameFor = (levelIdx: number, row: ProjectCostRow) => {
      const lvl = packagingLevels[levelIdx];
      return lvl ? (lvl.customLevelName?.trim() || lvl.packagingLevel || lvl.packagingType || row.label) : row.label;
    };
    const descFor = (row: ProjectCostRow, levelIdx: number | null) => {
      if (row.label === "Setup / QA Fee") return "Project Setup, Line Dial-In & Quality Assurance";
      if (row.label === "Material - Total") return "Material - Total";
      if (row.label === "Pallets & Fees") return "Shipment Preparation";
      if (levelIdx === 0) return `Product Filling, Handling, & Intake (receiving, inspection, staging)  -- ${levelNameFor(levelIdx, row)}`;
      if (levelIdx === 1) return `Secondary Packout  -- ${levelNameFor(levelIdx, row)}`;
      return levelIdx != null ? levelNameFor(levelIdx, row) : row.label;
    };
    const isInternalFoldedRow = (row: ProjectCostRow) =>
      row.label === "Project Mgmt Fee" ||
      row.id.startsWith("additional-fee-");
    const foldedIntoSetup = quoteProjectCostRows.filter(row => row.label === "Project Mgmt Fee");
    const foldedIntoLevel1 = quoteProjectCostRows.filter(row =>
      isInternalFoldedRow(row) && row.label !== "Project Mgmt Fee"
    );
    const rows: OverviewRow[] = [];
    let rowIdx = 0;

    quoteProjectCostRows.forEach(row => {
      if (isInternalFoldedRow(row)) return;
      const levelIdx = levelIdxFor(row);
      const isPackagingRow = levelIdx >= 0;
      const setupExtras = row.label === "Setup / QA Fee" ? foldedIntoSetup : [];
      const level1Extras = isPackagingRow && levelIdx === 0 ? foldedIntoLevel1 : [];
      const extras = [...setupExtras, ...level1Extras];
      rows.push({
        rowIdx: rowIdx++,
        desc: descFor(row, isPackagingRow ? levelIdx : null),
        qty: row.deliverableQty ?? row.intakeQty,
        total: row.sellingPrice + extras.reduce((sum, extra) => sum + extra.sellingPrice, 0),
        ourCost: row.ourCost + extras.reduce((sum, extra) => sum + extra.ourCost, 0),
        summaryLabel: row.label,
        levelIdx: isPackagingRow ? levelIdx : null,
      });
    });

    return rows;
  })();

  const overviewLineItems = overviewRows.map(row => ({
    desc: row.desc,
    qty: row.qty,
    total: row.total,
  }));

  const crmProductCodeForDescription = (description: string) => {
    const desc = description.toLowerCase();
    if (desc.includes("project setup") || desc.includes("quality assurance")) return "SETUP";
    if (desc.includes("palletization") || desc.includes("outbound")) return "OUTBOUND-PALLET";
    if (desc.startsWith("product filling") || desc.includes("intake")) return "COPACK-PRIMARY";
    if (desc.startsWith("secondary packout")) return "COPACK-SECONDARY";
    if (desc.includes("inner") || desc.includes("case pack")) return "COPACK-INNERS";
    if (desc.includes("shipper")) return "COPACK-SHIPPERS";
    return "PROCESS";
  };

  const crmLineItems = overviewLineItems.map(item => {
    const qty = item.qty && item.qty > 0 ? item.qty : 1;
    return {
      description: item.desc,
      productCode: crmProductCodeForDescription(item.desc),
      quantity: qty,
      unitPrice: qty > 0 ? item.total / qty : item.total,
      total: item.total,
    };
  });

  const adjPPUforPdf = hasPdfPriceAdjustment && overviewPpuDenominator > 0 ? adjustedRevenue / overviewPpuDenominator : undefined;
  const pdfFileBaseName = saveState.savedQuoteName && !saveState.hasUnsavedChanges
    ? saveState.savedQuoteName
    : buildQuoteBaseName({
      formData,
      customer,
      ppuDenominator: overviewPpuDenominator,
      productNameFallback: primaryProductName,
    });

  const excludedLeadTimeProcessIds = new Set(
    coPackingProcesses
      .filter((process) => (processIncluded[process.id] ?? "total") === "exclude")
      .map((process) => process.id),
  );
  const leadTimeSchedule = buildLeadTimeSchedule({
    formData,
    processes: coPackingProcesses,
    summaryTableRows: activeSummaryTableRows,
    includeProcesses,
    includePackaging,
    excludedProcessIds: excludedLeadTimeProcessIds,
  });
  const leadTimeScheduleRows = leadTimeSchedule.rows;
  const finalLeadTimeRow = leadTimeScheduleRows.find((row) => row.kind === "total");

  const quoteArgs = {
    rawMaterialIncluded:!notRequired["section-raw-materials"],
    brandId: selectedBrand, moqResults: allMoqResults, moqMargins: {},
    whatIfPpus, deliveredQtys, primaryProductName,
    summaryRows: activeSummaryRows, summaryTableRows: activeSummaryTableRows, formData, customer,
    overviewLineItems,
    adjustedRevenue: hasPdfPriceAdjustment ? adjustedRevenue : undefined,
    adjustedPPU: adjPPUforPdf,
    ppuDenominator: overviewPpuDenominator,
    leadTimeDaysOverride: finalLeadTimeRow?.days,
    leadTimeWeeksOverride: finalLeadTimeRow?.weeks,
    quoteIdOverride: saveState.crmQuoteNumber || undefined,
    pdfFileBaseName,
    packagingLevels,
    ppuLevelId: selectedPpuLevel?.id,
  };

  // -- CRM push: derive totals/lead-time for the active MOQ (standard mode) --
  const crmGrandOurCost = quoteProjectCostSummary.totals.ourCost;
  const crmGrandCustomer = quoteProjectCostRows.reduce((total, row) => total + row.sellingPrice, 0);
  const crmMarginPercent = calcMargin(crmGrandCustomer, crmGrandOurCost);
  const crmLeadTimeWeeks = finalLeadTimeRow?.weeks ?? activeSummaryTableRows.find(r => r.label === "Estimated Total Lead Time")?.leadTimeWeeks ?? 0;
  const quoteApprovalBy = currentUser?.name || quoteApproval.decidedBy || customer.salesRep || customer.name || "Current user";
  const quoteApprovalByEmail = currentUser?.email || quoteApproval.decidedByEmail || "";
  const updateQuoteApproval = (status: "Draft" | "Final Review" | "Approved" | "Rejected") => {
    setQuoteApproval(status === "Draft"
      ? { status, decidedAt: "", decidedBy: "", decidedByEmail: "", decidedByCrmUserId: "" }
      : { status, decidedAt: new Date().toISOString(), decidedBy: quoteApprovalBy, decidedByEmail: quoteApprovalByEmail, decidedByCrmUserId: "" });
  };


  const currentUserName = currentUser?.name || currentUser?.email || "";
  const buildLocalQuoteData = (meta: Record<string, unknown> = {}) => JSON.stringify({
    moqRows, columns, formData, customer, selectedBrand, crmAccountId, crmDealId, crmDealName, crmContactId,
    packagingLevels, selectedPpuLevelId, projectType, coPackingState, coPackingProcesses, additionalFees,
    quoteApproval, moqMargins, moqPpuInputs, moqLastEdited, whatIfPpus, costPpuOverrides,
    createdBy: currentUserName,
    modifiedBy: currentUserName,
    savedBy: currentUserName,
    ...meta,
  });
  const fetchExistingQuoteNames = async () => {
    const data=await readQuoteNames(true);
    return Array.isArray(data) ? data.map(q => q.quote_name) : [];
  };
  const ensureCurrentSavedVersion = async (preferredQuoteId?: string) => {
    const baseName = buildQuoteBaseName({
      formData,
      customer,
      ppuDenominator: overviewPpuDenominator,
      productNameFallback: primaryProductName,
    });
    const familyKey = quoteFamilyKey(baseName, crmDealId || crmAccountId);
    const currentSavedQuoteId = preferredQuoteId || saveState.savedQuoteId;
    if (currentSavedQuoteId) {
      const currentRes = await fetchApi(`${QUOTES_API}/${currentSavedQuoteId}`);
      const currentRecord = await currentRes.json().catch(() => ({}));
      if (!currentRes.ok) throw new Error(currentRecord.error || `Server error ${currentRes.status}`);
      const currentData = typeof currentRecord.quote_data === "string" ? JSON.parse(currentRecord.quote_data) : currentRecord.quote_data;
      const persistedQuoteName = String(currentRecord.quote_name || saveState.savedQuoteName).trim();
      const hasExplicitRename = Array.isArray(currentData?.quoteAuditLog) && currentData.quoteAuditLog.some((entry: { changes?: unknown }) =>
        Array.isArray(entry?.changes) && entry.changes.includes("Quote name")
      );
      const identity = resolveUpdatedQuoteIdentity({
        currentName: persistedQuoteName,
        previousBaseName: currentData?.quoteBaseName,
        storedVersion: currentData?.quoteVersion,
        nameMode: currentData?.quoteNameMode,
        manuallyRenamed: currentData?.quoteNameManuallyRenamed && hasExplicitRename,
        customSuffix: currentData?.quoteNameSuffix,
        formData,
        customer,
        ppuDenominator: overviewPpuDenominator,
        productNameFallback: primaryProductName,
        dealId: crmDealId || crmAccountId,
      });
      if (saveState.hasUnsavedChanges || identity.name !== persistedQuoteName) {
        const quoteAuditLog = Array.isArray(currentData?.quoteAuditLog) ? currentData.quoteAuditLog : [];
        const updateRes = await fetchApi(`${QUOTES_API}/${currentSavedQuoteId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quote_name: identity.name,
            quote_data: buildLocalQuoteData({
              createdBy: currentData?.createdBy || currentUserName,
              crmQuoteId: currentData?.crmQuoteId || saveState.crmQuoteId || "",
              crmQuoteNumber: currentData?.crmQuoteNumber || saveState.crmQuoteNumber || "",
              sentToCrm: !!currentData?.sentToCrm,
              quoteVersion: identity.version,
              quoteBaseName: identity.baseName,
              quoteFamilyKey: identity.familyKey,
              quoteNameMode: identity.nameMode,
              quoteNameManuallyRenamed: identity.manuallyRenamed,
              quoteNameSuffix: identity.customSuffix,
              quoteAuditLog: [...quoteAuditLog, {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                action: "updated",
                timestamp: new Date().toISOString(),
                user: currentUserName,
              }],
            }),
          }),
        });
        if (!updateRes.ok) throw new Error(`Server error ${updateRes.status}`);
        markSaved(currentSavedQuoteId, identity.name, {
          crmQuoteId: currentData?.crmQuoteId || saveState.crmQuoteId || "",
          crmQuoteNumber: currentData?.crmQuoteNumber || saveState.crmQuoteNumber || "",
        });
      }
      return {
        id: currentSavedQuoteId,
        name: identity.name,
        version: identity.version,
        baseName: identity.baseName,
        familyKey: identity.familyKey,
        customSuffix: identity.customSuffix,
        crmQuoteId: currentData?.crmQuoteId || saveState.crmQuoteId || "",
        crmQuoteNumber: currentData?.crmQuoteNumber || saveState.crmQuoteNumber || "",
      };
    }
    const version = nextQuoteRevisionVersion(baseName, await fetchExistingQuoteNames(), null);
    const name = buildVersionedQuoteName(baseName, version);
    const res = await fetchApi(QUOTES_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quote_name: name,
        quote_data: buildLocalQuoteData({
          quoteVersion: version,
          quoteBaseName: baseName,
          quoteFamilyKey: familyKey,
          quoteNameMode: "auto",
          quoteNameManuallyRenamed: false,
          quoteNameSuffix: "",
          crmDealId,
          crmQuoteId: "",
          crmQuoteNumber: "",
          sentToCrm: false,
          quoteAuditLog: [{
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            action: "created",
            timestamp: new Date().toISOString(),
            user: currentUserName,
          }],
        }),
      }),
    });
    if (res.status === 409) throw new Error("A quote with this generated name already exists");
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const saved: { id: string } = await res.json();
    markSaved(saved.id, name, { crmQuoteId: "", crmQuoteNumber: "" });
    replaceCurrentUrlWithSavedQuote(saved.id);
    return { id: saved.id, name, version, baseName, familyKey, customSuffix: "", crmQuoteId: "", crmQuoteNumber: "" };
  };

  const handlePushToCrm = async (notifyGlobal = false, preferredQuoteId?: string) => {
    if (!crmDealId) {
      setCrmStatus("error");
      setCrmError("Associate a CRM deal with this quote before sending it to CRM.");
      return;
    }
    setCrmStatus("sending");
    setCrmError("");
    try {
      if(!notRequired['section-raw-materials']){
        const assortment=projectType==='copacking'?(coPackingState.rawMaterialSource==='jdi'&&assortmentActive(coPackingState.rawMaterialAssortment)?coPackingAssortment(coPackingState):null):((formData.rawMaterialProvider||'customer')!=='customer'&&assortmentActive(formData.rawMaterialAssortment)?standardAssortment(formData,packagingLevels):null);
        if(assortment&&!assortment.complete)throw new Error('Complete the raw material assortment before sending a customer quote to CRM. '+assortment.errors.join(' '));
      }
      const revisionSource = (() => {
        try {
          return JSON.parse(localStorage.getItem(REVISION_SOURCE_STORAGE_KEY) || "null") as {
            crmQuoteId?: string;
            crmQuoteNumber?: string;
            sourceSavedQuoteId?: string;
            sourceSavedQuoteName?: string;
            sourceQuoteVersion?: string | number;
          } | null;
        } catch {
          return null;
        }
      })();
      const localQuote = await ensureCurrentSavedVersion(preferredQuoteId);
      const res = await fetchApi(CRM_PUSH_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customer.customer,
          contactName:  customer.name,
          phone:        customer.phone,
          email:        customer.email,
          crmAccountId, crmContactId,
          crmDealId,
          crmQuoteId: localQuote.crmQuoteId || saveState.crmQuoteId || "",
          quoteId: localQuote.id,
          quoteName: localQuote.name,
          quoteVersion: localQuote.version,
          quoteFamilyKey: localQuote.familyKey,
          productName: customer.productName || primaryProductName,
          productSku: customer.productSku || "",
          salesRepresentative: customer.salesRep || "Justin Jordan",
          brand: selectedBrand,
          projectType,
          lineItems: crmLineItems,
          ppuDenominator: overviewPpuDenominator,
          pdfDownloadUrlFieldApiName: "PDF_Download_URL",
          approvalStatus: quoteApproval.status,
          approvalChangeRequested: quoteApproval.syncPending === true,
          approvalDate: quoteApproval.decidedAt,
          approvalBy: quoteApproval.decidedBy,
          approvalByEmail: quoteApproval.decidedByEmail,
          approvalByCrmUserId: quoteApproval.decidedByCrmUserId,
          totalRevenue: crmGrandCustomer,
          adjustedRevenue: hasPdfPriceAdjustment ? adjustedRevenue : undefined,
          ourCost: crmGrandOurCost,
          marginPercent: crmMarginPercent,
          leadTimeWeeks: crmLeadTimeWeeks,
          revisionOfCrmQuoteId: revisionSource?.crmQuoteId || "",
          revisionOfCrmQuoteNumber: revisionSource?.crmQuoteNumber || "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to push to CRM");
      if(json.approval)setQuoteApproval(previous=>({...previous,...json.approval,syncPending:false}));
      const crmAction = json.operation === "updated" ? "updated" : "created";
      const crmQuoteNumber = String(json.quoteNumber || json.quoteId || "CRM-QUOTE");

      // Persist the CRM identity immediately. PDF or approval follow-up failures must
      // never leave the app quote unlinked and cause the next Save to create a duplicate.
      const identityRecordRes = await fetchApi(`${QUOTES_API}/${localQuote.id}`);
      if (identityRecordRes.ok) {
        const identityRecord = await identityRecordRes.json();
        const identityData = typeof identityRecord.quote_data === "string"
          ? JSON.parse(identityRecord.quote_data)
          : identityRecord.quote_data;
        const identitySaveRes = await fetchApi(`${QUOTES_API}/${localQuote.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quote_name: localQuote.name,
            quote_data: JSON.stringify({
              ...(identityData || {}),
              crmQuoteId: json.quoteId,
              crmQuoteNumber,
              sentToCrm: true,
            }),
          }),
        });
        if (!identitySaveRes.ok) throw new Error("CRM Quote was saved, but its identity could not be linked back to the pricing quote.");
      }
      markSaved(localQuote.id, localQuote.name, { crmQuoteId: json.quoteId, crmQuoteNumber });

      if (json.operation !== "updated" && json.quoteEventType === "First Quote" && json.dealStageUpdate && !json.dealStageUpdate.success) {
        const detail = json.dealStageUpdate.message
          || json.dealStageUpdate.error
          || json.dealStageUpdate.reason
          || json.dealStageUpdate.details?.data?.[0]?.message
          || "";
        throw new Error(`CRM Quote ${crmAction}, but Deal stage did not update to Quote Created${detail ? `: ${detail}` : ""}`);
      }
      if (json.approvalStatusUpdate && !json.approvalStatusUpdate.success) {
        const failedAttempt = Array.isArray(json.approvalStatusUpdate.attempts)
          ? json.approvalStatusUpdate.attempts.find((attempt: { success?: boolean }) => !attempt.success)
          : null;
        const detail = json.approvalStatusUpdate.message
          || json.approvalStatusUpdate.error
          || (failedAttempt ? `${failedAttempt.label}: ${failedAttempt.message || "CRM rejected the field value"}` : "")
          || json.approvalStatusUpdate.details?.data?.[0]?.message
          || "";
        throw new Error(`CRM Quote ${crmAction}, but approval fields did not update${detail ? `: ${detail}` : ""}`);
      }

      const [crmPdfPreview] = await buildQuotePreviews({
        ...quoteArgs,
        quoteIdOverride: crmQuoteNumber,
        moqResults: activeMoqResult ? [activeMoqResult] : quoteArgs.moqResults,
      });
      const crmPdfBlob = crmPdfPreview?.doc.output("blob");
      if (crmPdfBlob) {
        const pdfUploadRes = await fetchApi(CRM_PDF_UPLOAD_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quoteId: json.quoteId,
            quoteNumber: crmQuoteNumber,
            productName: customer.productName || primaryProductName,
            productSku: customer.productSku || "",
            customerName: customer.customer,
            pdfDownloadUrlFieldApiName: "PDF_Download_URL",
            quotePdf: {
              filename: crmPdfPreview.filename,
              contentType: "application/pdf",
              base64: await blobToBase64(crmPdfBlob),
              fieldApiName: "Quote_PDF",
            },
          }),
        });
        const pdfJson = await pdfUploadRes.json();
        if (!pdfUploadRes.ok || !pdfJson.success) {
          const detail = pdfJson.quotePdfAttachment?.message
            || pdfJson.quotePdfUpload?.message
            || pdfJson.error
            || "";
          throw new Error(`CRM Quote ${crmAction}, but PDF upload failed${detail ? `: ${detail}` : ""}`);
        }
      }

      const savedRecordRes = await fetchApi(`${QUOTES_API}/${localQuote.id}`);
      const savedRecord = savedRecordRes.ok ? await savedRecordRes.json() : null;
      const savedRecordData = savedRecord
        ? (typeof savedRecord.quote_data === "string" ? JSON.parse(savedRecord.quote_data) : savedRecord.quote_data)
        : null;
      const quoteAuditLog = Array.isArray(savedRecordData?.quoteAuditLog) ? savedRecordData.quoteAuditLog : [];
      const quoteData = buildLocalQuoteData({
        quoteApproval: json.approval ? {...quoteApproval,...json.approval,syncPending:false} : quoteApproval,
        createdBy: savedRecordData?.createdBy || currentUserName,
        crmQuoteId: json.quoteId,
        crmQuoteNumber,
        quoteVersion: localQuote.version,
        quoteBaseName: localQuote.baseName,
        quoteFamilyKey: localQuote.familyKey,
        quoteNameMode: "auto",
        quoteNameManuallyRenamed: false,
        quoteNameSuffix: localQuote.customSuffix,
        crmDealId,
        sentToCrm: true,
        revisionOfCrmQuoteId: revisionSource?.crmQuoteId || "",
        revisionOfCrmQuoteNumber: revisionSource?.crmQuoteNumber || "",
        revisionSourceSavedQuoteId: revisionSource?.sourceSavedQuoteId || "",
        revisionSourceSavedQuoteName: revisionSource?.sourceSavedQuoteName || "",
        quoteAuditLog: [...quoteAuditLog, {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          action: json.operation === "updated" ? "crm_updated" : "sent_to_crm",
          timestamp: new Date().toISOString(),
          user: currentUserName,
          crmQuoteId: json.quoteId,
          crmQuoteNumber,
        }],
      });
      const saveRes = await fetchApi(`${QUOTES_API}/${localQuote.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quote_name: localQuote.name, quote_data: quoteData }),
      });
      if (saveRes.ok) {
        markSaved(localQuote.id, localQuote.name, { crmQuoteId: json.quoteId, crmQuoteNumber });
        replaceCurrentUrlWithSavedQuote(localQuote.id);
        try {
          const draft = JSON.parse(localStorage.getItem("jdi_draft_v1") || "{}");
          localStorage.setItem("jdi_draft_v1", JSON.stringify({
            ...draft,
            crmQuoteId: json.quoteId,
            crmQuoteNumber,
            saveState: {
              ...(draft.saveState || {}),
              savedQuoteId: localQuote.id,
              savedQuoteName: localQuote.name,
              crmQuoteId: json.quoteId,
              crmQuoteNumber,
              lastSavedAt: new Date().toISOString(),
            },
          }));
        } catch {
          // Draft persistence is best-effort; the saved quote still contains CRM metadata.
        }
      }
      localStorage.removeItem(REVISION_SOURCE_STORAGE_KEY);
      setCrmStatus("success");
      if (notifyGlobal) {
        window.dispatchEvent(new CustomEvent("jdi:crm-sync-result", {
          detail: { success: true, operation: json.operation, quoteId: json.quoteId, quoteNumber: crmQuoteNumber },
        }));
      }
      setTimeout(() => setCrmStatus("idle"), 3000);
    } catch (err) {
      setCrmStatus("error");
      const message = err instanceof Error ? err.message : "Failed to push to CRM";
      setCrmError(message);
      if (notifyGlobal) {
        window.dispatchEvent(new CustomEvent("jdi:crm-sync-result", { detail: { success: false, error: message } }));
      }
    }
  };

  useEffect(() => {
    const handleSyncRequest = (event: Event) => {
      const quoteId = (event as CustomEvent<{ quoteId?: string }>).detail?.quoteId;
      void handlePushToCrm(true, quoteId);
    };
    window.addEventListener("jdi:crm-sync-request", handleSyncRequest);
    return () => window.removeEventListener("jdi:crm-sync-request", handleSyncRequest);
  });

  useEffect(() => {
    const hash = window.location.hash || "";
    const query = hash.includes("?") ? hash.split("?")[1] : "";
    const params = new URLSearchParams(query);
    if (params.get("sendToCrm") !== "1" || autoCrmSendStarted.current) return;
    if (!crmDealId) return;

    autoCrmSendStarted.current = true;
    params.delete("sendToCrm");
    const route = hash.split("?")[0] || "#/quote";
    const nextHash = params.toString() ? `${route}?${params.toString()}` : route;
    window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}${nextHash}`);
    void handlePushToCrm();
  }, [crmDealId]);


  const handlePreview = async () => {
    setPdfMode("standard");
    setGenerating(true);
    try {
      setPreviews(await buildQuotePreviews(quoteArgs));
    } finally { setGenerating(false); }
  };

  const handleCustomPreview = async () => {
    if (!interstitialResult || parsedQty <= 0) return;
    setPdfMode("custom");
    setCustomPreviewing(true);
    try {
      setPreviews([await buildCustomQtyPreview({
        packagingLevels, rawMaterialIncluded:!notRequired["section-raw-materials"],
        brandId: selectedBrand, qty: parsedQty, unitsPerInner: parsedPack,
        ppuCost: interstitialResult.ppuCost, custPPU,
        summaryRows: interstitialResult.summaryRows,
        summaryTableRows: interstitialResult.summaryTableRows,
        formData: { ...formData, ppuDenominator: String(parsedQty) },
        customer,
      })]);
    } finally { setCustomPreviewing(false); }
  };

  // Called from inside PdfPreviewModal when user edits text and hits Apply
  const handleRegenerate = async (overrides: CustomerInfo, idx: number) => {
    if (pdfMode === "custom") {
      if (!interstitialResult || parsedQty <= 0) return;
      const preview = await buildCustomQtyPreview({
        packagingLevels, rawMaterialIncluded:!notRequired["section-raw-materials"],
        brandId: selectedBrand, qty: parsedQty, unitsPerInner: parsedPack,
        ppuCost: interstitialResult.ppuCost, custPPU,
        summaryRows: interstitialResult.summaryRows,
        summaryTableRows: interstitialResult.summaryTableRows,
        formData: { ...formData, ppuDenominator: String(parsedQty) },
        customer: overrides,
      });
      setPreviews([preview]);
    } else {
      const results = await buildQuotePreviews({ ...quoteArgs, customer: overrides });
      setPreviews(results);
    }
    void idx; // idx could be used for per-tab regeneration in future
  };

  const th  = "py-2 px-3 text-left text-[0.6rem] font-semibold text-zinc-600  border-b border-zinc-200";
  const thr = "py-2 px-3 text-right text-[0.6rem] font-semibold text-zinc-600  border-b border-zinc-200";
  const td  = "py-2 px-3 text-xs text-zinc-800";
  const tdr = "py-2 px-3 text-xs text-right text-zinc-800";

  const marginColor = (pct: number) =>
    pct >= 65 ? "text-green-700" : pct >= 50 ? "text-amber-600" : "text-red-600";

  useEffect(()=>{if(!headlessCrmSync&&stage==='proposal')void handlePreview();},[stage,headlessCrmSync]);
  if(headlessCrmSync)return null;
  return (
    <main className="customer-quote-review min-h-screen flex flex-col bg-white">
      {!embedded&&<Navbar />}
      {previews && (
        <PdfPreviewModal
          previews={previews}
          onClose={() => setPreviews(null)}
          onRegenerate={handleRegenerate}
          initialCustomer={customer}
        />
      )}
      {xlsxModalOpen && (
        <XlsxMoqModal
          moqResults={allMoqResults.map(result => {
            const units = moqDeliverableUnits(result.moqRow, result.ppuDenominator);
            const our = result.moqRow.id === activeSummaryMoq ? quoteProjectCostSummary.totals.ourCost : result.totalOurCost;
            const entered = Number(whatIfPpus[result.moqRow.id] ?? whatIfPpus[0]);
            const ppu = entered > 0 ? entered : units > 0 ? our / units : 0;
            const total = ppu * units;
            return { ...result, totalOurCost: our, totalCustomerPrice: total, ppuCost: units > 0 ? our / units : 0, ppu, marginDollars: total - our, marginPct: total > 0 ? (1 - our / total) * 100 : 0 };
          })}
          defaultMoqId={activeSummaryMoq}
          generating={xlsxGenerating}
          onClose={() => setXlsxModalOpen(false)}
          onConfirm={async (selectedMoq) => {
            setXlsxGenerating(true);
            try {
              await generateQuoteXLSX({ packagingLevels, rawMaterialWasteRates:[...quoteCostProcesses.map(p=>p.overageRate),...(!notRequired["section-packaging-summary"]?packagingLevels.map(l=>l.overageRate):[])], formData: { ...formData, distributionCharges: includePalletization ? formData.distributionCharges : [], ...(includePalletization ? {} : { outboundFee: "0" }) }, columns, allMoqResults, perMoqSummaryRows: new Map([...perMoqSummaryRows].map(([id, rows]) => [id, rows.filter(row => includeSummaryRow(row.label))])), customer, selectedBrand, moqMargins: {}, whatIfPpus, adjustedRevenue: selectedMoq.moqRow.id === activeSummaryMoq ? (hasPdfPriceAdjustment ? adjustedRevenue : quoteProjectCostSummary.totals.sellingPrice) : undefined, projectCost: selectedMoq.moqRow.id === activeSummaryMoq ? quoteProjectCostSummary.totals.ourCost : undefined, projectRows: selectedMoq.moqRow.id === activeSummaryMoq ? quoteProjectCostRows : undefined, selectedMoq, primaryProductName, primaryDelivQty: deliveredQtys[0] ?? 0 });
              setXlsxModalOpen(false);
            } finally {
              setXlsxGenerating(false);
            }
          }}
        />
      )}

      <div className="flex-1 overflow-auto px-6 py-6 w-full">

        <div className="mb-4">{approvalBar||<QuoteApprovalBar internal={quoteApproval} onInternalChange={updateQuoteApproval} customerStatus="Not available in this view"/>}</div>
        {/* -- Page header -- */}
        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              
              <div>
                <h1 className="text-[22px] font-semibold text-zinc-950 tracking-tight leading-tight">{stage==='proposal'?'Customer Proposal':'Executive Review'}</h1>
                <p className="mt-1 text-xs text-muted-foreground">Internal commercial review | proposed pricing</p>
              </div>
            </div>
          </div>
          {crmStatus === "error" && (
            <div className="mt-3 flex items-start justify-between gap-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-2 rounded-lg shadow-sm">
              <span>{crmError || "Failed to push to CRM"}</span>
              <button type="button" onClick={() => setCrmStatus("idle")} className="text-red-400 hover:text-red-700 text-sm leading-none">x</button>
            </div>
          )}
          {invalidPriceAdjustment && (
            <div className="mt-3 overflow-hidden rounded-lg border border-red-300 shadow-sm">
              <InvalidPriceAdjustmentAlert validation={invalidPriceAdjustment} />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 flex-wrap">
            {projectType === "standard" && hasMoqErrors && (
              <span className="text-[0.6rem] text-red-500 font-medium">
                Fix MOQ configuration errors to enable exports
              </span>
            )}
            <button
              type="button"
              onClick={handlePreview}
              disabled={generating || (projectType === "standard" && hasMoqErrors)}
              title={hasMoqErrors ? "Fix MOQ configuration errors before exporting" : undefined}
              className="flex items-center gap-2 bg-[#e8473f] hover:bg-[#d43f37] disabled:opacity-50 text-white text-xs font-semibold px-4 h-7 rounded-lg transition-colors"
            >
              <FileText size={12} />
              {generating ? "Generating..." : projectType === "copacking" ? "Preview & Export" : allMoqResults.length > 0 ? `Preview & Export (${allMoqResults.length})` : "Preview & Export"}
            </button>
            {projectType === "standard" && (
              <button
                type="button"
                onClick={() => {
                  if (allMoqResults.length === 0) {
                    // No MOQ rows  -- export directly with a synthetic base-quote row
                    const totalCustomer = activeSummaryRows.reduce((s, r) => s + r.customerPrice, 0);
                    const totalOur      = activeSummaryRows.reduce((s, r) => s + r.ourCosts, 0);
                    const denom         = parseFloat(formData.ppuDenominator) || 1;
                    const baseRow = {
                      moqRow: { id: 0, moq: "Base", individualUnits: String(denom), unitsPerInner: "0", innersPerMaster: "0" },
                      casePack: " --", totalCustomerPrice: totalCustomer, totalOurCost: totalOur,
                      ppuDenominator: denom, ppu: totalCustomer / denom, ppuCost: totalOur / denom,
                      marginDollars: totalCustomer - totalOur,
                      marginPct: totalCustomer > 0 ? ((totalCustomer - totalOur) / totalCustomer) * 100 : 0,
                    };
                    const syntheticMap = new Map([[baseRow.moqRow.id, activeSummaryRows]]);
                    setXlsxGenerating(true);
                    generateQuoteXLSX({ packagingLevels, rawMaterialWasteRates:[...quoteCostProcesses.map(p=>p.overageRate),...(!notRequired["section-packaging-summary"]?packagingLevels.map(l=>l.overageRate):[])], formData: { ...formData, distributionCharges: includePalletization ? formData.distributionCharges : [], ...(includePalletization ? {} : { outboundFee: "0" }) }, columns, allMoqResults: [baseRow], perMoqSummaryRows: syntheticMap, customer, selectedBrand, moqMargins: {}, whatIfPpus, adjustedRevenue: hasPdfPriceAdjustment ? adjustedRevenue : quoteProjectCostSummary.totals.sellingPrice, projectCost: quoteProjectCostSummary.totals.ourCost, projectRows: quoteProjectCostRows, selectedMoq: baseRow, primaryProductName, primaryDelivQty: deliveredQtys[0] ?? 0 })
                      .finally(() => setXlsxGenerating(false));
                  } else {
                    setXlsxModalOpen(true);
                  }
                }}
                disabled={xlsxGenerating || hasMoqErrors}
                title={hasMoqErrors ? "Fix MOQ configuration errors before exporting" : undefined}
                className="flex items-center gap-1.5 border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 text-zinc-700 text-xs font-medium px-3 h-7 rounded-lg transition-colors"
              >
                <img src={excelLogo} alt="Excel" className="w-3 h-3 object-contain" />
                {xlsxGenerating ? "..." : ".xlsx"}
              </button>
            )}
            {projectType === "copacking" && (
              <button
                type="button"
                onClick={async () => {
                  setCpXlsxGenerating(true);
                  try {
                    await generateCoPackingExcel({
                      brandId: selectedBrand, customer,
                      coPackingState, coPackingResults, projectRows: quoteProjectCostRows,
                      distributionCharges: includePalletization ? formData.distributionCharges : [],
                      distributionUnits: overviewPpuDenominator,
                    });
                  } finally { setCpXlsxGenerating(false); }
                }}
                disabled={cpXlsxGenerating || coPackingResults.length === 0}
                className="flex items-center gap-1.5 border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 text-zinc-700 text-xs font-medium px-3 h-7 rounded-lg transition-colors"
              >
                <img src={excelLogo} alt="Excel" className="w-3 h-3 object-contain" />
                {cpXlsxGenerating ? "Generating..." : ".xlsx"}
              </button>
            )}

          </div>
        </div>

        <dl className="executive-snapshot" aria-label="Commercial snapshot">{[
          ['Proposed project price',fmt(crmGrandCustomer)],['Known project cost',fmt(crmGrandOurCost)],['Gross profit',fmt(crmGrandCustomer-crmGrandOurCost)],['Gross margin',fmtPct(crmMarginPercent)],
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd data-negative={value.startsWith('-')&&/[0-9]/.test(value)}>{value}</dd></div>)}</dl>
        <p className="mb-4 text-xs text-muted-foreground">{customer.customer||'Customer not set'} | {customer.productName||'Product not set'} | {overviewPpuDenominator.toLocaleString()} finished units | {crmLeadTimeWeeks.toLocaleString()} weeks. Current proposed pricing; previously approved pricing is not available.</p>
        <OutstandingInputs items={customerMissingInputs({form:formData,customer,levels:packagingLevels,processes:coPackingProcesses,fees:additionalFees,notRequired})}/>
        {/* -- Overview Table -- */}
        {activeSummaryRows.length > 0 && (() => {
          const fmtPPU2 = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 8 });
          const fmtQty0 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });

          // summaryTableRows lookup for qty/units
          const strByLabel = (label: string) => activeSummaryTableRows.find(s => !s.isLeadTimeSummary && s.label === label);

          // Packaging level rows (everything not Setup/Materials/Testing/Pallets)
          const levelRows = activeSummaryRows.filter(r =>
            r.label !== "Setup / QA Fee" && r.label !== "Materials" && !isDistributionRow(r.label)
            && !r.label.startsWith("Testing")
          );

          // Detail sections and manual charges
          const detailForLabel = (label: string) => detailSections.find(s => s.title === label);
          const manualChargesForLevelIdx = (lvlIdx: number) => {
            const lvl = packagingLevels[lvlIdx];
            if (!lvl?.manualCharges?.length) return [];
            const str = strByLabel(levelRows[lvlIdx]?.label ?? "");
            const baseUnits = str?.totalUnits ?? 0;
            return lvl.manualCharges.map(c => ({
              label: c.name || "Manual Charge",
              amount: c.basis === "per_unit" ? c.amount * baseUnits : c.amount,
            }));
          };

          const rows = overviewRows;
          const grandTotal = rows.reduce((s, r) => s + r.total, 0);
          const includedProcesses = quoteCostProcesses;
          const procCosts = quoteProcessCostSummary.rows.map(row => ({
            ourCost: row.laborOur,
            custCost: row.laborCust,
            hrsRequired: row.laborOur > 0 ? row.laborOur / ((quoteCostProcesses[quoteProcessCostSummary.rows.indexOf(row)]?.laborRate || 1) * (quoteCostProcesses[quoteProcessCostSummary.rows.indexOf(row)]?.numStaff || 1)) : 0,
          }));
          const hasProcesses = includedProcesses.length > 0;

          return (
            <div className="border border-gray-100 rounded-sm overflow-x-auto mb-4">
              <div className="bg-gray-50 border-b border-gray-100 px-3 py-2">
                <span className="text-xs font-semibold text-black ">Overview</span>
              </div>
              <WorksheetTable className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className={th} style={{ width: 28 }} />
                    <th className={th}>Description</th>
                    <th className={thr}>Delivered Qty</th>
                    <th className={thr}>PPU</th>
                    <th className={thr}>Total</th>
                    <th className={thr}>Project Cost</th>
                    <th className={thr}>Margin $</th>
                    <th className={thr}>Margin %</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const showsPpu = row.summaryLabel !== "Setup / QA Fee" && row.summaryLabel !== "Pallets & Fees";
                    const ppu = overviewPpuDenominator > 0
                      ? row.total / overviewPpuDenominator
                      : row.total;
                    const marginDollars = row.total - row.ourCost;
                    const marginPct = row.total > 0 ? (marginDollars / row.total) * 100 : 0;
                    const isExpanded = !!overviewExpanded[row.rowIdx];
                    const detail = row.levelIdx !== null ? detailForLabel(row.summaryLabel) : null;
                    const charges = row.levelIdx !== null ? manualChargesForLevelIdx(row.levelIdx) : [];
                    const isLevel1 = row.levelIdx === 0;
                    const hasDetail = !!(detail || charges.length > 0 || (isLevel1 && hasProcesses));

                    return (
                      <Fragment key={row.rowIdx}>
                        <tr key={row.rowIdx} className="border-b border-gray-100 hover:bg-gray-50/50">
                          <td className="px-2 py-2 text-center">
                            {hasDetail && (
                              <button type="button"
                                onClick={() => setOverviewExpanded(e => ({ ...e, [row.rowIdx]: !e[row.rowIdx] }))}
                                className="text-zinc-600 hover:text-zinc-800 transition-colors text-[0.65rem]">
                                {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                            )}
                          </td>
                          <td className={td + " font-medium"}>{row.desc}</td>
                          <td className={tdr}><TextMorph>{row.qty != null ? fmtQty0(row.qty) : " --"}</TextMorph></td>
                          <td className={tdr}><TextMorph>{showsPpu && ppu > 0 ? fmtPPU2(ppu) : " --"}</TextMorph></td>
                          <td className={tdr}><TextMorph>{fmt(row.total)}</TextMorph></td>
                          <td className={tdr}><TextMorph>{fmt(row.ourCost)}</TextMorph></td>
                          <td className={`${tdr} ${marginDollars >= 0 ? "text-green-700" : "text-red-500"}`}><TextMorph>{fmt(marginDollars)}</TextMorph></td>
                          <td className={`${tdr} ${marginPct >= 0 ? "text-green-700" : "text-red-500"}`}><TextMorph>{fmtPct(marginPct)}</TextMorph></td>
                        </tr>

                        {/* -- Breakdown dropdown -- */}
                        {isExpanded && hasDetail && (
                          <tr key={`${row.rowIdx}-detail`} className="border-b border-gray-100">
                            <td />
                            <td colSpan={7} className="px-4 py-2 bg-gray-50/60">
                              <div className="space-y-1">

                                {/* Detail section rows (packaging cost breakdown) */}
                                {detail?.rows.filter(dr => dr.isCurrency && (dr.projectDetails ?? 0) > 0).map((dr, di) => (
                                  <div key={di} className="flex items-center justify-between text-[0.68rem] text-zinc-700">
                                    <span className="text-zinc-600"><TextMorph>{dr.label}</TextMorph></span>
                                    <div className="flex gap-6 tabular-nums">
                                      {dr.projectCosts != null && dr.projectCosts > 0 && (
                                        <span className="text-zinc-600">Our: <TextMorph>{fmt(dr.projectCosts)}</TextMorph></span>
                                      )}
                                      {dr.projectDetails != null && <span className="font-semibold text-zinc-900"><TextMorph>{fmt(dr.projectDetails)}</TextMorph></span>}
                                    </div>
                                  </div>
                                ))}

                                {/* Processes (Level 1 only) */}
                                {isLevel1 && hasProcesses && (
                                  <>
                                    <div className="border-t border-gray-200 my-1.5" />
                                    <div className="text-[0.58rem] font-bold text-zinc-600  mb-1.5">Production/Manufacturing</div>
                                    {/* Header */}
                                    <div className="grid text-[0.58rem] font-semibold text-zinc-600  mb-1 pr-1" style={{ gridTemplateColumns: "1fr 80px 80px 80px auto" }}>
                                      <span>Name</span>
                                      <span className="text-right">Hrs</span>
                                      <span className="text-right">Project Cost</span>
                                      <span className="text-right">Customer</span>
                                      <span className="text-center">Include As</span>
                                    </div>
                                    {includedProcesses.map((proc, pi) => {
                                      const pc = procCosts[pi];
                                      const mode = processIncluded[proc.id] ?? `total`;
                                      const procOpts = [
                                        { val: "total",   label: "Total",   title: "Fold into Level 1 total" },
                                        { val: "line",    label: "Line",    title: "Show as separate line item" },
                                        { val: "exclude", label: "Exclude", title: "Do not include in quote" },
                                      ];
                                      return (
                                        <div key={proc.id} className="grid items-center gap-1 py-1 border-b border-gray-100 last:border-0 pr-1" style={{ gridTemplateColumns: "1fr 80px 80px 80px auto" }}>
                                          <span className={`text-[0.7rem] font-medium truncate ${mode === "exclude" ? "text-zinc-600 line-through" : "text-zinc-800"}`}>
                                            {proc.name || `Process ${pi + 1}`}
                                          </span>
                                          <span className="text-[0.68rem] text-right tabular-nums text-zinc-600"><TextMorph>{pc.hrsRequired > 0 ? pc.hrsRequired.toFixed(1) : "--"}</TextMorph></span>
                                          <span className="text-[0.68rem] text-right tabular-nums text-zinc-700"><TextMorph>{pc.ourCost > 0 ? fmt(pc.ourCost) : "--"}</TextMorph></span>
                                          <span className="text-[0.68rem] text-right tabular-nums font-semibold text-zinc-900"><TextMorph>{pc.custCost > 0 ? fmt(pc.custCost) : "--"}</TextMorph></span>
                                          <div className="flex items-center gap-0 border border-gray-200 rounded overflow-hidden">
                                            {procOpts.map(opt => (
                                              <button key={opt.val} type="button" title={opt.title}
                                                onClick={() => setProcessIncluded(prev => ({ ...prev, [proc.id]: opt.val } as Record<string, "total" | "line" | "exclude">))}
                                                className={`px-1.5 py-0.5 text-[0.58rem] font-semibold transition-colors border-r border-gray-100 last:border-r-0 ${
                                                  mode === opt.val
                                                    ? opt.val === "exclude" ? "bg-gray-500 text-white" : "bg-[#e8473f] text-white"
                                                    : "text-zinc-600 hover:text-zinc-800 bg-white"
                                                }`}>
                                                <TextMorph>{opt.label}</TextMorph>
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </>
                                )}

                                {/* Manual charges */}
                                {charges.length > 0 && (
                                  <>
                                    <div className="border-t border-gray-200 my-1.5" />
                                    <div className="text-[0.58rem] font-bold text-zinc-600  mb-1">Manual Charges</div>
                                    {charges.map((c, ci) => (
                                      <div key={ci} className="flex items-center justify-between text-[0.68rem] text-zinc-700">
                                        <span className="text-zinc-600"><TextMorph>{c.label}</TextMorph></span>
                                        <span className="font-semibold text-zinc-900 tabular-nums"><TextMorph>{fmt(c.amount)}</TextMorph></span>
                                      </div>
                                    ))}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-bold">
                    <td />
                    <td className={`${td} font-bold italic`}>TOTAL</td>
                    <td /><td />
                    <td className={`${tdr} font-bold`}><TextMorph>{fmt(grandTotal)}</TextMorph></td>
                    <td className={`${tdr} font-bold`}><TextMorph>{fmt(rows.reduce((s, r) => s + r.ourCost, 0))}</TextMorph></td>
                    <td className={`${tdr} font-bold text-green-700`}><TextMorph>{fmt(grandTotal - rows.reduce((s, r) => s + r.ourCost, 0))}</TextMorph></td>
                    <td className={`${tdr} font-bold text-green-700`}><TextMorph>{fmtPct(grandTotal > 0 ? ((grandTotal - rows.reduce((s, r) => s + r.ourCost, 0)) / grandTotal) * 100 : 0)}</TextMorph></td>
                  </tr>
                </tbody>
              </WorksheetTable>
            </div>
          );
        })()}

        {activeSummaryRows.length > 0 && (
          <details className="mb-4 border bg-background rounded"><summary className="p-3 text-xs font-medium">Lead time and schedule assumptions</summary><LeadTimeSection
            formData={formData}
            processes={coPackingProcesses}
            summaryTableRows={activeSummaryTableRows}
            includeProcesses={includeProcesses}
            includePackaging={includePackaging}
            excludedProcessIds={excludedLeadTimeProcessIds}
            editable={false}
          /></details>
        )}

        {/* -- Tiers + Scenario -- */}
        {(<>

          {/* -- Addition 5  -- Pricing Tiers comparison table -- */}
          {coPackingState.tiersEnabled && tierResults.length > 0 && (
            <div className="border border-gray-100 rounded-sm overflow-x-auto mb-4">
              <div className="bg-gray-50 border-b border-gray-100 px-3 py-2">
                <span className="text-xs font-semibold text-black ">Volume Pricing Scenarios</span>
              </div>
              <WorksheetTable className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className={th}>Cost Component</th>
                    {tierResults.map(tr => (
                      <th key={tr.tier.id} className={thr}><TextMorph>{tr.tier.label}</TextMorph><br /><span className="font-normal text-zinc-600"><TextMorph>{tr.tier.units.toLocaleString()}</TextMorph> units</span></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* One row per unique label across all tiers */}
                  {Array.from(new Set(tierResults.flatMap(tr => tr.results.map(r => r.label)))).map(label => (
                    <tr key={label} className="border-b border-gray-50 hover:bg-gray-50/50">
                      <td className={td}>{label}</td>
                      {tierResults.map(tr => {
                        const r = tr.results.find(r => r.label === label);
                        return <td key={tr.tier.id} className={tdr}><TextMorph>{r ? fmt(r.customerPrice) : " --"}</TextMorph></td>;
                      })}
                    </tr>
                  ))}
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-bold">
                    <td className={`${td} font-bold italic`}>Total</td>
                    {tierResults.map((tr, i) => {
                      const best = i === tierResults.reduce((bi, t, j) => t.margin > tierResults[bi].margin ? j : bi, 0);
                      return <td key={tr.tier.id} className={`${tdr} font-bold ${best ? "text-green-700" : ""}`}><TextMorph>{fmt(tr.totalCustomer)}</TextMorph></td>;
                    })}
                  </tr>
                  <tr className="bg-zinc-50">
                    <td className={`${td} font-bold italic`}>PPU</td>
                    {tierResults.map(tr => <td key={tr.tier.id} className={`${tdr} font-bold`}><TextMorph>{fmt(tr.ppu)}</TextMorph></td>)}
                  </tr>
                  <tr className="bg-zinc-50">
                    <td className={`${td} font-bold italic`}>Margin %</td>
                    {tierResults.map((tr, i) => {
                      const best = i === tierResults.reduce((bi, t, j) => t.margin > tierResults[bi].margin ? j : bi, 0);
                      return <td key={tr.tier.id} className={`${tdr} font-bold ${marginColor(tr.margin)} ${best ? "underline" : ""}`}><TextMorph>{fmtPct(tr.margin)}</TextMorph></td>;
                    })}
                  </tr>
                  {/* Savings vs pilot (first tier) */}
                  {tierResults.length > 1 && (() => {
                    const pilotPPU = tierResults[0].ppu;
                    return (
                      <tr className="bg-gray-50">
                        <td className={td}>Savings vs <TextMorph>{tierResults[0].tier.label}</TextMorph></td>
                        {tierResults.map((tr, i) => (
                          <td key={tr.tier.id} className={tdr}>
                            {i === 0 ? " --" : (
                              <span className={tr.ppu < pilotPPU ? "text-green-600 font-semibold" : "text-zinc-600"}>
                                <TextMorph>{tr.ppu < pilotPPU ? `-${fmt(pilotPPU - tr.ppu)}/unit` : " --"}</TextMorph>
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })()}
                </tbody>
              </WorksheetTable>
            </div>
          )}

        </>)}

        {/* Lead Time + Custom Quantity Pricing removed */}
        {(false as boolean) && (
          <>
            {/* MOQ switcher row */}
            {allMoqResults.length > 0 && (
              <div className="flex items-center gap-2 px-4 mb-3 flex-wrap">
                <span className="text-[0.6rem] font-semibold text-zinc-600  shrink-0">MOQ:</span>
                {allMoqResults.map((r) => (
                  <button
                    type="button"
                    key={r.moqRow.id}
                    onClick={() => setActiveSummaryMoq(r.moqRow.id)}
                    className={`h-5 px-2 text-[0.6rem] font-semibold rounded transition-colors whitespace-nowrap ${
                      r.moqRow.id === activeSummaryMoq
                        ? "bg-[#e8473f] text-white"
                        : "bg-gray-100 text-zinc-600 hover:bg-gray-200"
                    }`}
                  >
                    {r.moqRow.moq || " --"} MOQ  -  {r.casePack}pk
                  </button>
                ))}
                {activeMoqResult && (
                  <span className="ml-auto text-[0.6rem] text-zinc-600 whitespace-nowrap">
                    Cost PPU: <span className="font-semibold text-zinc-700"><TextMorph>{fmt(activeMoqResult.ppuCost)}</TextMorph></span>
                  </span>
                )}
              </div>
            )}

            {/* -- Custom Quantity Pricing -- */}
            <div className="border border-gray-100 rounded-sm overflow-hidden">
              <div className="bg-gray-50 border-b border-gray-100 px-3 py-2 flex items-center gap-2">
                <span className="text-xs font-semibold text-black ">Custom Quantity Pricing</span>
                <span className="text-[0.6rem] text-zinc-600"> -- calculate price for a quantity between MOQ breakpoints</span>
                <button
                  type="button"
                  onClick={handleCustomPreview}
                  disabled={customPreviewing || !interstitialResult || parsedQty <= 0}
                  className="ml-auto flex items-center gap-1.5 h-6 px-3 text-[0.65rem] font-semibold bg-[#e8473f] hover:bg-[#d43f37] disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileText size={11} />
                  {customPreviewing ? "Generating..." : "Preview Quote"}
                </button>
              </div>
              <div className="p-4">
                <div className="flex items-end gap-3 mb-4 flex-wrap">
                  <div>
                    <p className={labelCls}>Custom Qty</p>
                    <TextInput type="number" value={customQty} onChange={(e) => setCustomQty(e.target.value)} placeholder="e.g. 10000" className="h-8 w-36 px-3 text-xs border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition" />
                  </div>
                  <div>
                    <p className={labelCls}>Case Pack</p>
                    <TextInput type="number" value={customPack} onChange={(e) => setCustomPack(e.target.value)} placeholder={String(moqRows[0] ? parseInt(moqRows[0].unitsPerInner) || 24 : 24)} className="h-8 w-24 px-3 text-xs border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] focus:border-[#e8473f] transition" />
                  </div>
                  <div>
                    <p className={labelCls}>Adj. Margin %</p>
                    <div className="flex items-center h-8 gap-1">
                      <TextInput
                        type="number"
                        value={customLastEdited === "ppu" && hasPpuAdj ? custMarginPct.toFixed(2) : customMargin}
                        onChange={(e) => {
                          setCustomMargin(e.target.value);
                          setCustomLastEdited("margin");
                          setCustomPpuInput("");
                        }}
                        placeholder={interstitialResult ? (((interstitialResult.ppuCustomer - interstitialResult.ppuCost) / interstitialResult.ppuCustomer) * 100).toFixed(1) : "0.0"}
                        className="w-24 h-8 px-2 text-xs text-right border border-zinc-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] font-medium"
                      />
                      <span className="text-xs text-zinc-600">%</span>
                    </div>
                  </div>
                  <div>
                    <p className={labelCls}>Adj. PPU</p>
                    <div className="flex items-center h-8 gap-1">
                      <span className="text-xs text-zinc-600">$</span>
                      <TextInput
                        type="number"
                        value={customLastEdited === "margin" && hasMargin ? custPPU.toFixed(4) : customPpuInput}
                        onChange={(e) => {
                          setCustomPpuInput(e.target.value);
                          setCustomLastEdited("ppu");
                          setCustomMargin("");
                        }}
                        placeholder={interstitialResult?.ppuCustomer.toFixed(2) ?? "0.00"}
                        className="w-24 h-8 px-2 text-xs text-right border border-zinc-200 bg-white focus:outline-none focus:ring-1 focus:ring-[#e8473f] font-medium"
                      />
                    </div>
                  </div>
                  {parsedQty > 0 && (
                    <div className="flex items-center gap-2 ml-2 pb-0.5">
                      {belowMin ? (
                        <span className="text-[0.65rem] font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-1 rounded">Below minimum MOQ of {sortedMoqs[0]?.moqRow.moq}</span>
                      ) : isExact ? (
                        <span className="text-[0.65rem] font-semibold text-green-600 bg-green-50 border border-green-200 px-2 py-1 rounded">Exact MOQ match</span>
                      ) : (
                        <span className="text-[0.65rem] text-zinc-600 bg-gray-50 border border-gray-200 px-2 py-1 rounded">
                          Between <span className="font-semibold text-zinc-800">{lowerTier?.moqRow.moq ?? " --"}</span> and <span className="font-semibold text-zinc-800">{upperTier?.moqRow.moq ?? "no upper tier"}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {interstitialResult && parsedQty > 0 ? (
                  <>
                    <div className="quote-review-economics mb-4 grid grid-cols-2 gap-x-5 sm:grid-cols-3 xl:grid-cols-5">
                      <div className="border-b border-zinc-200 py-3">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-1">Cost PPU</p>
                        <p className="text-sm font-bold text-zinc-950"><TextMorph>{fmt(interstitialResult.ppuCost)}</TextMorph></p>
                      </div>
                      <div className="border-b border-zinc-200 py-3">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-1">
                          {hasCustomAdj ? "Adj. PPU" : "Customer PPU"}
                        </p>
                        <p className="text-sm font-bold text-[#e8473f]"><TextMorph>{fmt(custPPU)}</TextMorph></p>
                        {hasCustomAdj && interstitialResult.ppuCustomer > 0 && (
                          <p className="text-[0.6rem] text-zinc-600 mt-0.5">was <TextMorph>{fmt(interstitialResult.ppuCustomer)}</TextMorph></p>
                        )}
                      </div>
                      <div className="border-b border-zinc-200 py-3">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-1">Margin</p>
                        <p className={`text-sm font-bold ${custMarginPct < 0 ? "text-red-500" : "text-zinc-950"}`}><TextMorph>{fmtPct(custMarginPct)}</TextMorph></p>
                        {hasCustomAdj && (
                          <p className="text-[0.6rem] text-zinc-600 mt-0.5">
                            was <TextMorph>{fmtPct(interstitialResult.totalCustomer > 0 ? ((interstitialResult.totalCustomer - interstitialResult.totalOur) / interstitialResult.totalCustomer) * 100 : 0)}</TextMorph>
                          </p>
                        )}
                      </div>
                      <div className="border-b border-zinc-200 py-3">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-1">Î` PPU</p>
                        {hasCustomAdj ? (
                          <p className={`text-sm font-bold ${custPPU - interstitialResult.ppuCustomer > 0 ? "text-green-600" : custPPU - interstitialResult.ppuCustomer < 0 ? "text-red-500" : "text-zinc-600"}`}>
                            {custPPU - interstitialResult.ppuCustomer > 0 ? "+" : ""}<TextMorph>{fmt(custPPU - interstitialResult.ppuCustomer)}</TextMorph>
                          </p>
                        ) : <p className="text-sm font-bold text-zinc-500"> --</p>}
                      </div>
                      <div className="border-b border-zinc-200 py-3">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-1">Total Revenue</p>
                        <p className="text-sm font-bold text-zinc-950"><TextMorph>{fmt(custTotal)}</TextMorph></p>
                        {hasCustomAdj && (
                          <p className="text-[0.6rem] text-zinc-600 mt-0.5">was <TextMorph>{fmt(interstitialResult.totalCustomer)}</TextMorph></p>
                        )}
                      </div>
                    </div>
                    {(lowerTier || upperTier) && !belowMin && (
                      <div className="mb-4">
                        <p className="text-[0.6rem] font-semibold text-zinc-600  mb-2">Comparison vs MOQ Tiers</p>
                        <WorksheetTable className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="py-1.5 px-2 text-left text-[0.6rem] font-semibold text-zinc-600 ">Tier</th>
                              <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">MOQ</th>
                              <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Cost PPU</th>
                              <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">vs Custom</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              lowerTier ? { label: "Lower tier", tier: lowerTier } : null,
                              { label: `Custom (${parsedQty.toLocaleString()})`, tier: null },
                              upperTier ? { label: "Upper tier", tier: upperTier } : null,
                            ].filter(Boolean).map((row) => {
                              const tierPpuCost = row!.tier?.ppuCost ?? interstitialResult.ppuCost;
                              const diff = tierPpuCost - interstitialResult.ppuCost;
                              const isCustomRow = !row!.tier;
                              return (
                                <tr key={row!.label} className={`border-b border-gray-50 ${isCustomRow ? "bg-red-50/50 font-semibold" : ""}`}>
                                  <td className="py-1.5 px-2 text-zinc-800"><TextMorph>{row!.label}</TextMorph></td>
                                  <td className="py-1.5 px-2 text-right text-zinc-800"><TextMorph>{isCustomRow ? parsedQty.toLocaleString() : parseInt(row!.tier!.moqRow.moq).toLocaleString()}</TextMorph></td>
                                  <td className="py-1.5 px-2 text-right text-zinc-800"><TextMorph>{fmt(tierPpuCost)}</TextMorph></td>
                                  <td className="py-1.5 px-2 text-right">{isCustomRow ? <span className="text-zinc-600"> --</span> : <span className={diff > 0 ? "text-red-500" : "text-green-600"}>{diff > 0 ? "+" : ""}<TextMorph>{fmt(diff)}</TextMorph></span>}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </WorksheetTable>
                      </div>
                    )}
                    <details className="group">
                      <summary className="cursor-pointer text-[0.65rem] font-semibold text-zinc-600 hover:text-zinc-700  select-none list-none flex items-center gap-1">
                        <span className="group-open:rotate-90 transition-transform inline-block">{">"}</span>
                        Full cost breakdown (<TextMorph>{parsedQty.toLocaleString()}</TextMorph> units)
                      </summary>
                      <WorksheetTable className="w-full border-collapse mt-2">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="py-1.5 px-2 text-left text-[0.6rem] font-semibold text-zinc-600 ">Line Item</th>
                            <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Project Cost</th>
                            <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Cost PPU</th>
                            <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Customer Price</th>
                            <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Cust. PPU</th>
                            <th className="py-1.5 px-2 text-right text-[0.6rem] font-semibold text-zinc-600 ">Margin %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {interstitialResult.summaryRows.map((row) => (
                            <tr key={row.label} className="border-b border-gray-50 hover:bg-gray-50/50">
                              <td className="py-1.5 px-2 text-xs text-zinc-800">{row.label}</td>
                              <td className="py-1.5 px-2 text-right text-xs text-zinc-800"><TextMorph>{fmt(row.ourCosts)}</TextMorph></td>
                              <td className="py-1.5 px-2 text-right text-xs text-zinc-600"><TextMorph>{fmt(row.ourCosts / parsedQty)}</TextMorph></td>
                              <td className="py-1.5 px-2 text-right text-xs text-zinc-800"><TextMorph>{fmt(row.customerPrice)}</TextMorph></td>
                              <td className="py-1.5 px-2 text-right text-xs text-zinc-600"><TextMorph>{fmt(row.customerPrice / parsedQty)}</TextMorph></td>
                              <td className="py-1.5 px-2 text-right text-xs text-zinc-800"><TextMorph>{fmtPct(calcMargin(row.customerPrice, row.ourCosts))}</TextMorph></td>
                            </tr>
                          ))}
                          <tr className="border-t border-zinc-200 bg-zinc-50">
                            <td className="py-2 px-2 text-xs font-bold text-zinc-950 italic">TOTALS</td>
                            <td className="py-2 px-2 text-right text-xs font-bold text-zinc-950"><TextMorph>{fmt(interstitialResult.totalOur)}</TextMorph></td>
                            <td className="py-2 px-2 text-right text-xs font-bold text-zinc-950"><TextMorph>{fmt(interstitialResult.ppuCost)}</TextMorph></td>
                            <td className="py-2 px-2 text-right text-xs font-bold text-zinc-950"><TextMorph>{fmt(interstitialResult.totalCustomer)}</TextMorph></td>
                            <td className="py-2 px-2 text-right text-xs font-bold text-zinc-950"><TextMorph>{fmt(interstitialResult.ppuCustomer)}</TextMorph></td>
                            <td className="py-2 px-2 text-right text-xs font-bold text-zinc-950"><TextMorph>{fmtPct(calcMargin(interstitialResult.totalCustomer, interstitialResult.totalOur))}</TextMorph></td>
                          </tr>
                        </tbody>
                      </WorksheetTable>
                    </details>
                  </>
                ) : parsedQty > 0 ? (
                  <p className="text-xs text-zinc-600 italic">No column data available to calculate.</p>
                ) : (
                  <p className="text-xs text-zinc-600 italic">Enter a quantity above to see pricing.</p>
                )}
              </div>
            </div>
          </>
        )}

      </div>

    </main>
  );
}
