

import { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef, ReactNode } from "react";
import { MoqRow, Column, PackagingLevel, ProjectFormData, SummaryRow, SummaryTableRow, DetailSection, ProjectType, CoPackingState, CoPackingResult, AdditionalFeeRow, CoPackingScenario, CoPackingPackagingSummaryRow, CoPackingColumn, TestingRow, CoPackingProcess } from "./types";
import { computeDetailSections } from "./calculations";
import { computeCoPackingResults, computeCoPackingTotals } from "./coPackingCalculations";
import { packagingLevelsToColumns, packagingOperationalQuantities } from "./packagingLevelsCompat";
import type { DistributionCharge } from "./types";
import { apiUrl } from "./api";
import { isFreshCrmCreateLaunch } from "./crmLaunch";

import { BrandId, CustomerInfo } from "./generateQuotePDF";

const initialMoqRows: MoqRow[] = [];
const todayIso = () => new Date().toISOString().slice(0, 10);

const initialFormData: ProjectFormData = {
  recipeId: "",
  recipeName: "",
  distributionCharges: [],
  unitWeight:              "113.4",
  costPerGram:             "0.00922737306843267",
  rawMaterialCostUnit:     "g",
  rawMaterialDensityGPerMl:"1",
  rawMaterialDensityUnit:  "g/mL",
  numSkus:                 "1",
  rawMaterialSkus:         "1",
  leftOverInventoryCost:   "0",
  leftOverInventoryAbsorb: "0",
  intakeFee:               "195",
  numPallets:              "1",
  numIntakePallets:        "",
  inventoryHandlingFee:    "595",
  numShipments:            "1",
  intakePalletWeightValue: "",
  intakePalletWeightUom:   "lbs",
  outboundFee:             "595",
  outboundFeeMarkup:       "0",
  maxPalletWeightLbs:      "2000",
  maxPalletWeightUom:      "lbs",
  palletBuffer:            "0",
  testingEnabled:          "true",
  testingRows: [
    { id: "1", testType: "FSQ, Administration, and Testing Documents", customTestName: "", cost: 350 },
  ],
  testingMarkup:           "0",
  setupFeeOur:             "598",
  setupFeeCustomer:        "598",
  projectManagementFee:    "0",
  ppuDenominator:          "6600",
  customerSamplesQty:      "0",
  customerSamplesUom:      "units",
  fsqRetainedSamplesQty:   "0",
  fsqRetainedSamplesUom:   "units",
  fsqRetainedSamplesMethod:"fixed",
  fsqRetainedSamplesPercentage: "0",
  fsqRetainedSamplesMin:   "0",
  fsqRetainedSamplesMax:   "0",
  photographyBulkTestingSamplesQty: "0",
  photographyBulkTestingSamplesUom: "units",
  laboratoryPreShipmentSamplesQty: "0",
  laboratoryPreShipmentSamplesUom: "units",
  mockCasesQty:            "0",
  mockCasesUom:            "cases",
  manufacturingMoqQty:     "",
  manufacturingMoqUom:     "kg",
  manufacturingMoqNetFillG:"",
  manufacturingMoqReservePct: "0",
  manufacturingMoqReserveUnits: "0",
  manufacturingMoqRoundingMode: "down",
  manufacturingMoqRoundingIncrement: "1000",
  manufacturingMoqApplyToPpu: "false",
  leadTimeBufferDays:      "0",
  startDate:               todayIso(),
  startDateManuallySet:    "false",
  endDateOverride:         "",
  rawMaterialProvider:     "customer",
  materialOverage:         "0",
  productionSampleRate:    "1",
  rawMaterialMarkup:       "0",
  intakeFeeMarkup:         "0",
  unitWeightUnit:          "g",
  // Co-packing extras (inactive in standard mode)
  rawMaterialSource:       "customer",
  blendingEnabled:         "false",
  blendingDescription:     "",
  blendingUnits:           "1",
  blendingOverage:         "0",
  blendingUnitsPerMin:     "1",
  blendingEfficiencyBuffer:"0.15",
  blendingWageRate:        "30",
  blendingLaborMarkup:     "0",
  blendingMinLaborHrs:     "0",
};


import { defaultPackagingLevel } from "@/components/project/PackagingLevels";
import { normalizePackagingJourney } from "@/lib/packagingJourney";

const n = (s: string | undefined) => parseFloat(s || "0") || 0;

const initialPackagingLevels: PackagingLevel[] = [
  {
    ...defaultPackagingLevel(),
    customLevelName: "Individual Units",
    packagingType: "4oz Sachets",
    units: 6600, isAutoUnits: false,
    overageRate: 15, efficiencyBuffer: 20, laborMarkup: 0, unitCostMarkup: 0,
    wageRate: 26, fillRatePerMin: 12, packagingWeightG: 1.6,
    numStaff: 5, hrsPerShift: 7.3, workingDays: 5,
    costPerUnit: 0.035,
  },
  {
    ...defaultPackagingLevel(),
    customLevelName: "Final Kit Units",
    packagingType: "4oz Tins",
    units: 6600, isAutoUnits: false,
    overageRate: 3, efficiencyBuffer: 20, laborMarkup: 0, unitCostMarkup: 0,
    wageRate: 26, fillRatePerMin: 15, packagingWeightG: 71,
    numStaff: 3, hrsPerShift: 7.3, workingDays: 5,
    costPerUnit: 0.55, labelEnabled: true, labelPrintCost: 0.2,
  },
  {
    ...defaultPackagingLevel(),
    customLevelName: "Inners",
    packagingType: "Inners",
    units: 275, isAutoUnits: false,
    overageRate: 2, efficiencyBuffer: 20, laborMarkup: 0, unitCostMarkup: 0,
    wageRate: 26, fillRatePerMin: 1, packagingWeightG: 454,
    numStaff: 1, hrsPerShift: 7.3, workingDays: 5,
    costPerUnit: 0.2,
  },
  {
    ...defaultPackagingLevel(),
    customLevelName: "Shippers",
    packagingType: "Shippers",
    units: 12, isAutoUnits: false,
    overageRate: 1, efficiencyBuffer: 25, laborMarkup: 0, unitCostMarkup: 0,
    wageRate: 26, fillRatePerMin: 1, packagingWeightG: 454,
    numStaff: 1, hrsPerShift: 7.3, workingDays: 5,
    costPerUnit: 0.2,
  },
];

export interface MoqPricingRow {
  moqRow:            MoqRow;
  casePack:          string;   // "unitsPerInner x innersPerMaster" or just unitsPerInner
  totalCustomerPrice: number;
  totalOurCost:      number;
  ppuDenominator:    number;
  ppu:               number;   // totalCustomerPrice / ppuDenominator
  ppuCost:           number;   // totalOurCost / ppuDenominator
  marginDollars:     number;
  marginPct:         number;
}

export interface MoqRowError {
  rowId:           number;
  unitsPerInner?:  string;   // error message for units-per-inner field
  innersPerMaster?: string;  // error message for inners-per-master field
}

export interface SaveState {
  savedQuoteId:    string | null;
  savedQuoteName:  string | null;
  crmQuoteId?:     string;
  crmQuoteNumber?: string;
  hasUnsavedChanges: boolean;
  lastSavedAt:     Date | null;
}

export type QuoteApprovalStatus = "Draft" | "Final Review" | "Approved" | "Rejected";

export interface QuoteApprovalState {
  status: QuoteApprovalStatus;
  decidedAt: string;
  decidedBy: string;
  decidedByEmail?: string;
  decidedByCrmUserId?: string;
  syncPending?: boolean;
}

export interface CatalystAppUser {
  isAdmin?: boolean;
  authenticated: boolean;
  userId: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  domainAllowed: boolean;
  appAccessAllowed?: boolean;
  packagingDatabaseAccessAllowed?: boolean;
}

const initialCoPackingPackagingSummaryRows: CoPackingPackagingSummaryRow[] = [
  { id: "default-1", packagingLevel: "Individual Units", packagingType: "", units: 75000, isAutoUnits: false, costPerUnit: 0 },
];

const initialCoPackingColumns: CoPackingColumn[] = [
  {
    id: "default-1",
    efficiencyBuffer: 0.20, laborMarkup: 0, unitCostMarkup: 0,
    level: "Individual Units", type: "",
    labelEnabled: false, labelPrintCost: 0, labelApplyRate: 0,
    tabsEnabled: false, tabCostPerUnit: 0,
    overageRate: 0.15, wageRate: 26, fillRatePerMin: 12,
    packagingWeightG: 2, numStaff: 1, hrsPerShift: 7, workingDays: 5,
  },
];

const initialQuoteApproval: QuoteApprovalState = {
  status: "Draft",
  decidedAt: "",
  decidedBy: "",
  decidedByEmail: "",
  decidedByCrmUserId: "",
};

const initialCoPackingState: CoPackingState = {
  // Project Overview
  unitsDelivered:    75000,
  sachetSizeG:       5,
  unitSizeUnit:      "g",
  sachetsPerInner:   30,
  innersPerMaster:   20,
  rawMaterialSource: "customer",
  setupFeeCustomer:  700,
  setupFeeOurCost:   700,
  setupFeeMargin:    0.80,
  // Blending
  blendingEnabled:            false,
  blendingDescription:        "",
  blendingUnits:              1,
  blendingOverage:            0,
  blendingUnitsPerMin:        1,
  blendingEfficiencyBuffer:   0.15,
  blendingWageRate:           30,
  blendingLaborMarkup:        0,
  blendingBatchSize:          0,
  blendingBatchSizeUnit:      "kg",
  // Inbound
  inboundOverage:    0.15,
  intakeFeePerPallet:    595,
  inboundPallets:        5,
  intakePalletWeightLbs: 1200,
  intakeMarkup:      0,
  numSkus:           1,
  testingMarkup:     0,
  // Testing
  testingEnabled: true,
  testingRows: [
    { id: "default-1", testType: "Certificate of Analysis (COA)", customTestName: "", cost: 350 },
    { id: "default-2", testType: "Safety Data Sheet (SDS)",       customTestName: "", cost: 250 },
  ],
  // Packaging Summary + Packaging & Packout columns
  coPackingPackagingSummaryRows: initialCoPackingPackagingSummaryRows,
  coPackingColumns:              initialCoPackingColumns,
  // Pallets
  outboundPallets:      4,
  outboundFeePerPallet: 595,
  outboundMarkup:       0,
  // Minimum Job Charge
  minimumJobCharge: 0,
  // JDI raw material fields
  costPerGram:       0,
  rawMaterialCostUnit: "g",
  rawOverage:        0,
  rawMaterialMarkup: 0,
  // Addition 2 - Packaging Type
  packagingType:   "retail",
  // Addition 3 - Overhead
  overheadEnabled:     false,
  overheadRate:        0.15,
  overheadMarkup:      0,
  fixedOverheadFee:    0,
  fixedOverheadMarkup: 0,
  // Addition 4 - Minimum labor
  blendingMinLaborHrs:    0,
  globalMinLaborHrs:      0,
  // Addition 5 - Pricing Tiers
  tiersEnabled:  false,
  pricingTiers:  [],
  // Meta
  pricingAssumptions: "",
};

function withCurrentFormDefaults(draft?: Partial<ProjectFormData>): ProjectFormData {
  const next = { ...initialFormData, ...(draft ?? {}) };
  const isLegacy = (value: unknown, legacy: number) => {
    if (value === undefined || value === null || value === "") return true;
    const parsed = typeof value === "number" ? value : parseFloat(String(value).replace(/[$,%\s,]/g, ""));
    return Number.isFinite(parsed) && Math.abs(parsed - legacy) < 0.0001;
  };

  if (!draft || isLegacy(draft.inventoryHandlingFee, 350)) {
    next.inventoryHandlingFee = "595";
  }
  if (!draft || isLegacy(draft.intakeFeeMarkup, 25)) {
    next.intakeFeeMarkup = "0";
  }
  if (!draft || isLegacy(draft.outboundFee, 350)) {
    next.outboundFee = "595";
  }
  if (!draft || isLegacy(draft.outboundFeeMarkup, 40)) {
    next.outboundFeeMarkup = "0";
  }
  if (!draft || isLegacy(draft.projectManagementFee, 350)) {
    next.projectManagementFee = "0";
  }
  if (!draft || !draft.startDate) {
    next.startDate = todayIso();
  }
  if (draft && draft.startDateManuallySet === undefined) {
    next.startDateManuallySet = "false";
    if (Number(draft.leadTimeBufferDays) === 57 && !draft.endDateOverride) {
      next.leadTimeBufferDays = "0";
    }
  }

  return next;
}

function withCurrentCoPackingDefaults(draft?: Partial<CoPackingState>): CoPackingState {
  const next = { ...initialCoPackingState, ...(draft ?? {}) };
  const isLegacy = (value: unknown, legacy: number) => {
    if (value === undefined || value === null) return true;
    const parsed = typeof value === "number" ? value : parseFloat(String(value).replace(/[$,%\s,]/g, ""));
    return Number.isFinite(parsed) && Math.abs(parsed - legacy) < 0.0001;
  };

  if (!draft || isLegacy(draft.intakeMarkup, 0.25)) {
    next.intakeMarkup = 0;
  }
  if (!draft || isLegacy(draft.outboundFeePerPallet, 195)) {
    next.outboundFeePerPallet = 595;
  }
  if (!draft || draft.outboundMarkup === undefined) {
    next.outboundMarkup = 0;
  }

  return next;
}

const initialCustomer: CustomerInfo = {
  customer:         "Bartesian",
  customerId:       "13421-25",
  name:             "Will Heinzmann",
  phone:            "(616) 916-4057",
  email:            "will@bartesian.com",
  salesRep:         "Justin Jordan",
  productName:      "4oz Sachets",
  productSku:       "",
  productCategory:  "",
  projectOverview:  "",
};

const blankCustomer = (): CustomerInfo => ({
  customer: "",
  customerId: "",
  name: "",
  phone: "",
  email: "",
  salesRep: "Justin Jordan",
  productName: "",
  productSku: "",
  productCategory: "",
  projectOverview: "",
});

const blankQuoteFormData = (): ProjectFormData => ({
  ...initialFormData,
  unitWeight: "",
  costPerGram: "",
  numSkus: "",
  rawMaterialSkus: "",
  leftOverInventoryCost: "0",
  leftOverInventoryAbsorb: "0",
  numPallets: "",
  numIntakePallets: "",
  intakePalletWeightValue: "",
  testingRows: [],
  ppuDenominator: "",
  customerSamplesQty: "0",
  fsqRetainedSamplesQty: "0",
  photographyBulkTestingSamplesQty: "0",
  laboratoryPreShipmentSamplesQty: "0",
  mockCasesQty: "0",
  manufacturingMoqQty: "",
  manufacturingMoqNetFillG: "",
  manufacturingMoqReservePct: "0",
  manufacturingMoqReserveUnits: "0",
  startDate: todayIso(),
  startDateManuallySet: "false",
  endDateOverride: "",
});

const initialBrand: BrandId = "brewglitter";

const initialAdditionalFees: AdditionalFeeRow[] = [
  { id: "default-1", type: "Co-marketing and Return Fees", amount: 0, mode: "%" },
  { id: "default-2", type: "EDI Transaction Fees",          amount: 0, mode: "$" },
];

interface ProjectContextValue {
  // Project type selector
  projectType:    ProjectType;
  setProjectType: React.Dispatch<React.SetStateAction<ProjectType>>;
  // Co-packing state (flat single object)
  coPackingState:    CoPackingState;
  setCoPackingField: <K extends keyof CoPackingState>(field: K, value: CoPackingState[K]) => void;
  // Co-packing processes (labor steps)
  coPackingProcesses:    CoPackingProcess[];
  setCoPackingProcesses: React.Dispatch<React.SetStateAction<CoPackingProcess[]>>;
  // Derived co-packing results
  coPackingResults: CoPackingResult[];
  coPackingTotals:  { totalOur: number; totalCustomer: number; margin: number };
  // Raw state
  moqRows:      MoqRow[];
  setMoqRows:   React.Dispatch<React.SetStateAction<MoqRow[]>>;
  // Packaging levels - unified source of truth (replaces columns + packagingSummaryRows)
  packagingLevels:    PackagingLevel[];
  setPackagingLevels: React.Dispatch<React.SetStateAction<PackagingLevel[]>>;
  selectedPpuLevelId: string;
  setSelectedPpuLevelId: React.Dispatch<React.SetStateAction<string>>;
  // Process levels - separate PackagingLevel state for the Processes section
  processLevels:      PackagingLevel[];
  setProcessLevels:   React.Dispatch<React.SetStateAction<PackagingLevel[]>>;
  // Overall process cost markup %
  processCostMarkup:    number;
  setProcessCostMarkup: React.Dispatch<React.SetStateAction<number>>;
  // Derived columns (for internal calc compatibility - do not expose to UI)
  columns:      Column[];
  setColumns:   React.Dispatch<React.SetStateAction<Column[]>>;
  formData:     ProjectFormData;
  setFormField: (field: keyof ProjectFormData, value: string) => void;
  setDistributionCharges: (charges: DistributionCharge[]) => void;
  setTestingRows: (rows: TestingRow[]) => void;
  activeMoqId:  number;
  setActiveMoqId: React.Dispatch<React.SetStateAction<number>>;
  // Customer / brand info (shared across pages)
  customer:     CustomerInfo;
  setCustomer:  React.Dispatch<React.SetStateAction<CustomerInfo>>;
  setCustomerField: (field: keyof CustomerInfo, value: string) => void;
  selectedBrand:    BrandId;
  setSelectedBrand: React.Dispatch<React.SetStateAction<BrandId>>;
  // CRM linkage (Zoho CRM account/contact ids - session-only)
  crmAccountId:    string;
  setCrmAccountId: React.Dispatch<React.SetStateAction<string>>;
  crmDealId:       string;
  setCrmDealId:    React.Dispatch<React.SetStateAction<string>>;
  crmDealName:     string;
  setCrmDealName:  React.Dispatch<React.SetStateAction<string>>;
  crmContactId:    string;
  setCrmContactId: React.Dispatch<React.SetStateAction<string>>;
  // columns + auto-generated derived columns from MOQ pack sizes
  effectiveColumns: Column[];
  // Derived - active MOQ
  scaledColumns:    Column[];
  detailSections:   DetailSection[];
  summaryRows:      SummaryRow[];
  summaryTableRows: SummaryTableRow[];
  ppuUnits:         number;
  // Derived - all MOQs (for the MOQ pricing table)
  allMoqResults:       MoqPricingRow[];
  perMoqSummaryRows:   Map<number, SummaryRow[]>;
  // Compute costs for an arbitrary unit count (interstitial pricing)
  computeForQty: (qty: number, unitsPerInner: number) => { summaryRows: SummaryRow[]; summaryTableRows: SummaryTableRow[]; totalCustomer: number; totalOur: number; ppuCost: number; ppuCustomer: number } | null;
  // MOQ row validation errors (derived from moqRows)
  moqErrors:    MoqRowError[];
  hasMoqErrors: boolean;
  // Additional Costs & Fees (standard mode, internal only)
  additionalFees:    AdditionalFeeRow[];
  setAdditionalFees: React.Dispatch<React.SetStateAction<AdditionalFeeRow[]>>;
  quoteApproval: QuoteApprovalState;
  setQuoteApproval: React.Dispatch<React.SetStateAction<QuoteApprovalState>>;
  reconcileQuoteApproval: (approval:QuoteApprovalState)=>void;
  currentUser: CatalystAppUser | null;
  currentUserLoading: boolean;
  refreshCurrentUser: () => Promise<CatalystAppUser | null>;
  // Price adjustment state (MOQ Pricing Table + Price Adjustment on Home; used by PDF on Quote page)
  moqMargins:    Record<number, string>;
  setMoqMargins: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  moqPpuInputs:  Record<number, string>;
  setMoqPpuInputs: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  moqLastEdited: Record<number, "margin" | "ppu">;
  setMoqLastEdited: React.Dispatch<React.SetStateAction<Record<number, "margin" | "ppu">>>;
  whatIfPpus:    Record<number, string>;
  setWhatIfPpus: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  costPpuOverrides:    Record<number, string>;
  setCostPpuOverrides: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  resolvedMoqMargins: Record<number, string>;
  // Addition 6 - Scenario comparison
  scenarioA: CoPackingScenario | null;
  scenarioB: CoPackingScenario | null;
  saveScenario: (slot: 'A' | 'B', name: string) => void;
  clearScenarios: () => void;
  // Restore all project state from a saved quote snapshot
  loadQuoteState: (state: { moqRows: MoqRow[]; columns: Column[]; formData: ProjectFormData; customer?: CustomerInfo; selectedBrand?: BrandId; packagingLevels?: PackagingLevel[]; selectedPpuLevelId?: string; packagingSummaryRows?: unknown; packagingCasePack?: number; projectType?: ProjectType; coPackingState?: CoPackingState; additionalFees?: AdditionalFeeRow[]; coPackingProcesses?: CoPackingProcess[]; crmAccountId?: string; crmDealId?: string; crmDealName?: string; crmContactId?: string; quoteApproval?: QuoteApprovalState; moqMargins?: Record<number, string>; moqPpuInputs?: Record<number, string>; moqLastEdited?: Record<number, "margin" | "ppu">; whatIfPpus?: Record<number, string>; costPpuOverrides?: Record<number, string> }, savedId?: string, savedName?: string) => void;
  // Save state - tracks whether current quote has been saved and if there are unsaved changes
  saveState:    SaveState;
  markSaved:    (id: string, name: string, meta?: { crmQuoteId?: string; crmQuoteNumber?: string }) => void;
  clearSave:    () => void;
  resetQuoteState: () => void;
  discardChanges: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  // Rehydrate from localStorage on first render
  const freshCrmCreate = isFreshCrmCreateLaunch(window.location.search, window.location.hash);
  const _draft = (() => {
    if (freshCrmCreate) return {};
    try { return JSON.parse(localStorage.getItem("jdi_draft_v1") ?? "{}"); } catch { return {}; }
  })();

  const [projectType, setProjectType] = useState<ProjectType>(_draft.projectType ?? "standard");
  const [coPackingState, setCoPackingStateRaw] = useState<CoPackingState>(withCurrentCoPackingDefaults(_draft.coPackingState));
  const [coPackingProcesses, setCoPackingProcesses] = useState<CoPackingProcess[]>(_draft.coPackingProcesses ?? []);

  const [moqRows,  setMoqRows]  = useState<MoqRow[]>(_draft.moqRows ?? initialMoqRows);
  const [packagingLevels, setPackagingLevels] = useState<PackagingLevel[]>(
    _draft.packagingLevels && _draft.packagingLevels.length > 0
      ? _draft.packagingLevels.map((l: PackagingLevel) => ({ ...l, manualCharges: l.manualCharges ?? [] }))
      : freshCrmCreate ? [defaultPackagingLevel()] : initialPackagingLevels
  );
  const [selectedPpuLevelId, setSelectedPpuLevelId] = useState<string>(_draft.selectedPpuLevelId ?? "");
  const [processLevels, setProcessLevels] = useState<PackagingLevel[]>(
    (_draft as any).processLevels && (_draft as any).processLevels.length > 0
      ? (_draft as any).processLevels.map((l: PackagingLevel) => ({ ...l, manualCharges: l.manualCharges ?? [] }))
      : []
  );
  const [processCostMarkup, setProcessCostMarkup] = useState<number>((_draft as any).processCostMarkup ?? 0);

  const initialDraftFormData = freshCrmCreate
    ? blankQuoteFormData()
    : _draft.saveState?.savedQuoteId
    ? _draft.formData
    : { ...(_draft.formData ?? {}), startDate: todayIso() };
  const [formData, setFormData] = useState<ProjectFormData>(withCurrentFormDefaults(initialDraftFormData));
  const [activeMoqId, setActiveMoqId] = useState<number>(1);
  const [customer, setCustomer] = useState<CustomerInfo>(freshCrmCreate ? blankCustomer() : (_draft.customer ?? initialCustomer));
  const [selectedBrand, setSelectedBrand] = useState<BrandId>(freshCrmCreate ? "jdi" : (_draft.selectedBrand ?? initialBrand));
  const [crmAccountId, setCrmAccountId] = useState(_draft.crmAccountId ?? "");
  const [crmDealId, setCrmDealId] = useState(_draft.crmDealId ?? "");
  const [crmDealName, setCrmDealName] = useState(_draft.crmDealName ?? "");
  const [crmContactId, setCrmContactId] = useState(_draft.crmContactId ?? "");
  const [additionalFees, setAdditionalFees] = useState<AdditionalFeeRow[]>(_draft.additionalFees ?? initialAdditionalFees);
  const [quoteApproval, setQuoteApproval] = useState<QuoteApprovalState>(_draft.quoteApproval ?? initialQuoteApproval);
  const [currentUser, setCurrentUser] = useState<CatalystAppUser | null>(null);
  const [currentUserLoading, setCurrentUserLoading] = useState(true);
  const [scenarioA, setScenarioA] = useState<CoPackingScenario | null>(null);
  const [scenarioB, setScenarioB] = useState<CoPackingScenario | null>(null);

  const setFormField = (field: keyof ProjectFormData, value: string) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  const setDistributionCharges = (charges: DistributionCharge[]) =>
    setFormData(prev => ({ ...prev, distributionCharges: charges }));

  const setTestingRows = (rows: TestingRow[]) =>
    setFormData((prev) => ({ ...prev, testingRows: rows }));

  const setCustomerField = (field: keyof CustomerInfo, value: string) =>
    setCustomer((prev) => ({ ...prev, [field]: value }));

  const setCoPackingField = <K extends keyof CoPackingState>(field: K, value: CoPackingState[K]) =>
    setCoPackingStateRaw((prev) => ({ ...prev, [field]: value }));

  const saveScenario = (slot: 'A' | 'B', name: string) => {
    const scenario: CoPackingScenario = { name, state: coPackingState };
    if (slot === 'A') setScenarioA(scenario);
    else setScenarioB(scenario);
  };

  const clearScenarios = () => { setScenarioA(null); setScenarioB(null); };

  const coPackingResults = useMemo(
    () => computeCoPackingResults(coPackingState, coPackingProcesses),
    [coPackingState, coPackingProcesses],
  );

  const coPackingTotals = useMemo(
    () => computeCoPackingTotals(coPackingResults),
    [coPackingResults],
  );

  // Derive Column[] from packagingLevels for the active MOQ.
  // packagingLevelsToColumns handles unit derivation and maps all fields.
  const scaledColumns = useMemo(() => {
    const active = moqRows.find((r) => r.id === activeMoqId) ?? moqRows[0];
    const qty          = active ? (n(active.individualUnits) || n(active.moq) || 0) : 0;
    const upi          = active ? n(active.unitsPerInner)   : 0;
    const ipm          = active ? n(active.innersPerMaster) : 0;
    const baseColumns = packagingLevelsToColumns(packagingLevels, qty, upi, ipm);
    const quantities = packagingOperationalQuantities(
      packagingLevels,
      baseColumns.map(column => parseFloat(column.units) || 0),
      [parseFloat(formData.materialOverage || "0") || 0, ...coPackingProcesses.map(process => process.overageRate)],
    );
    return baseColumns.map((column, index) => ({
      ...column,
      units: String(quantities[index].baseUnits),
    }));
  }, [packagingLevels, moqRows, activeMoqId, formData.materialOverage, coPackingProcesses]);

  const { detailSections, summaryRows, summaryTableRows, ppuUnits } = useMemo(
    () => {
      const active = moqRows.find(row => row.id === activeMoqId) ?? moqRows[0];
      const finishedUnits = n(active?.individualUnits) || n(active?.moq) || undefined;
      return computeDetailSections(scaledColumns, moqRows, formData, packagingLevels, finishedUnits, [...coPackingProcesses.map(p=>p.overageRate),...packagingLevels.map(l=>l.overageRate)]);
    },
    [scaledColumns, moqRows, formData, packagingLevels, activeMoqId, coPackingProcesses],
  );

  const effectiveColumns = scaledColumns;

  // -- Per-MOQ pricing rows + per-MOQ summary line items ------------------------
  const { allMoqResults, perMoqSummaryRows } = useMemo(() => {
    if (!moqRows[0]) return { allMoqResults: [] as MoqPricingRow[], perMoqSummaryRows: new Map<number, SummaryRow[]>() };
    const ppuDenom     = n(formData.ppuDenominator);
    const pricing:     MoqPricingRow[]              = [];
    const summaryMap = new Map<number, SummaryRow[]>();

    for (const row of moqRows) {
      const rowPack         = n(row.unitsPerInner);
      const rowQty          = n(row.individualUnits) || n(row.moq) || 1;
      const rowInnersPerMaster = n(row.innersPerMaster);

      // Derive columns for this specific MOQ row from packagingLevels
      const rowBaseColumns = packagingLevelsToColumns(packagingLevels, rowQty, rowPack, rowInnersPerMaster);
      const rowQuantities = packagingOperationalQuantities(
        packagingLevels,
        rowBaseColumns.map(column => parseFloat(column.units) || 0),
        [parseFloat(formData.materialOverage || "0") || 0, ...coPackingProcesses.map(process => process.overageRate)],
      );
      const rowColsBase = rowBaseColumns.map((column, index) => ({
        ...column,
        units: String(rowQuantities[index].baseUnits),
      }));
      const rowColumns = rowColsBase
        .map((col) => {
          // Apply per-MOQ fill rate override for this column if set
          const fillOverride = row.fillRateOverrides?.[col.id];
          return (fillOverride !== undefined && fillOverride !== "")
            ? { ...col, rows: { ...col.rows, "Unit Fill Rate / min": fillOverride } }
            : col;
        });

      const rowFormData = {
        ...formData,
        ppuDenominator: String(rowQty),
        // Per-MOQ manual pallet count: when set, skips weight-based auto-calc
        ...(row.pallets !== undefined && row.pallets !== ""
          ? { manualPallets: row.pallets }
          : {}),
        // Per-MOQ cost/gram override: feeds directly into raw material cost
        ...(row.costPerGram !== undefined && row.costPerGram !== ""
          ? { costPerGram: row.costPerGram, rawMaterialRateOverride: row.costPerGram }
          : {}),
      };
      const { summaryRows: sRows } = computeDetailSections(rowColumns, [row], rowFormData, packagingLevels, rowQty, [...coPackingProcesses.map(p=>p.overageRate),...packagingLevels.map(l=>l.overageRate)]);
      summaryMap.set(row.id, sRows);

      const totalCustomerPrice = sRows.reduce((s, r) => s + r.customerPrice, 0);
      const totalOurCost       = sRows.reduce((s, r) => s + r.ourCosts, 0);
      const moqVal    = n(row.moq);
      const innerVal  = n(row.unitsPerInner);
      const masterVal = n(row.innersPerMaster);
      const casePack  = masterVal > 0 ? `${innerVal} x ${masterVal}` : innerVal > 0 ? String(innerVal) : "-";
      const effectivePpuDenom = ppuDenom > 0 ? ppuDenom : moqVal || 1;
      const ppu       = effectivePpuDenom > 0 ? totalCustomerPrice / effectivePpuDenom : 0;
      const ppuCost   = effectivePpuDenom > 0 ? totalOurCost / effectivePpuDenom : 0;
      const marginDollars = totalCustomerPrice - totalOurCost;
      const marginPct = totalCustomerPrice > 0 ? ((totalCustomerPrice - totalOurCost) / totalCustomerPrice) * 100 : 0;

      pricing.push({ moqRow: row, casePack, totalCustomerPrice, totalOurCost,
                     ppuDenominator: effectivePpuDenom, ppu, ppuCost, marginDollars, marginPct });
    }

    return { allMoqResults: pricing, perMoqSummaryRows: summaryMap };
  }, [effectiveColumns, moqRows, formData, packagingLevels, coPackingProcesses]);

  // -- Interstitial pricing: compute costs for any arbitrary unit count ----------
  // Substitutes qty into Individual/Final Kit columns, scales container columns
  // proportionally, then runs the full calculation engine.
  const computeForQty = useMemo(() => {
    return (qty: number, unitsPerInner: number) => {
      if (qty <= 0) return null;

      // Find the base qty from the Individual Units column (the reference MOQ)
      // Derive container units from the custom qty directly
      const customInners   = unitsPerInner > 0 ? Math.ceil(qty / unitsPerInner) : 0;

      // Pick the right inner column for this pack size
      const rowColumns = effectiveColumns
        .filter((col) => {
          if (col.level !== "Inner / Case") return true;
          const colPack = n(col.unitsPerInner);
          if (colPack === 0) return true;
          return colPack === unitsPerInner;
        })
        .map((col) => {
          if (col.level === "Individual Units" || col.level === "Final Kit Units") {
            return { ...col, units: String(qty) };
          }
          if (col.level === "Inner / Case") {
            return { ...col, units: String(customInners) };
          }
          if (col.level === "Shipper / Outer") {
            // innersPerMaster unknown for custom qty - derive from base MOQ if available
            const baseMoq = moqRows[0];
            const ipm = baseMoq ? n(baseMoq.innersPerMaster) : 0;
            const shippers = ipm > 0 ? Math.ceil(customInners / ipm) : 0;
            return { ...col, units: String(shippers) };
          }
          return col;
        });

      // Build a synthetic MOQ row for this custom quantity
      const syntheticMoqRow: MoqRow = {
        id: -999,
        moq:             String(qty),
        individualUnits: String(qty),
        unitsPerInner:   String(unitsPerInner),
        innersPerMaster: "0",
      };

      const formDataForQty = {
        ...formData,
        ppuDenominator: String(qty),
      };

      const { summaryRows: sRows, summaryTableRows: sTableRows } =
        computeDetailSections(rowColumns, [syntheticMoqRow], formDataForQty, packagingLevels, qty, [...coPackingProcesses.map(p=>p.overageRate),...packagingLevels.map(l=>l.overageRate)]);

      const totalCustomer = sRows.reduce((s, r) => s + r.customerPrice, 0);
      const totalOur      = sRows.reduce((s, r) => s + r.ourCosts, 0);
      const ppuCost       = totalOur      / qty;
      const ppuCustomer   = totalCustomer / qty;

      return { summaryRows: sRows, summaryTableRows: sTableRows, totalCustomer, totalOur, ppuCost, ppuCustomer };
    };
  }, [effectiveColumns, formData, moqRows, packagingLevels, coPackingProcesses]);

  // -- MOQ row validation ----------------------------------------------------
  const moqErrors = useMemo((): MoqRowError[] => {
    return moqRows
      .map((row): MoqRowError | null => {
        const qty   = parseFloat(row.individualUnits) || 0;
        const inner = parseFloat(row.unitsPerInner)   || 0;
        const ipm   = parseFloat(row.innersPerMaster) || 0;
        const err: MoqRowError = { rowId: row.id };
        let hasError = false;

        // Only validate if the field has been filled in (non-empty)
        if (row.unitsPerInner !== "") {
          if (inner < 1) {
            err.unitsPerInner = "Units / Inner must be >= 1";
            hasError = true;
          } else if (qty > 0 && !Number.isInteger(qty / inner)) {
            err.unitsPerInner = `# of Units (${qty}) must be divisible by Units / Inner (${inner})`;
            hasError = true;
          }
        }

        if (row.innersPerMaster !== "" && ipm !== 0) {
          const inners = inner > 0 ? qty / inner : 0;
          if (ipm < 1) {
            err.innersPerMaster = "Inners / Master must be >= 1";
            hasError = true;
          } else if (inners > 0 && !Number.isInteger(inners / ipm)) {
            err.innersPerMaster = `Inners (${Math.ceil(inners)}) must be divisible by Inners / Master (${ipm})`;
            hasError = true;
          }
        }

        return hasError ? err : null;
      })
      .filter((e): e is MoqRowError => e !== null);
  }, [moqRows]);

  const hasMoqErrors = moqErrors.length > 0;

  // -- Price adjustment state (shared: Home renders tables, QuotePage uses for PDF) --
  const [moqMargins,    setMoqMargins]    = useState<Record<number, string>>(_draft.moqMargins ?? {});
  const [moqPpuInputs,  setMoqPpuInputs]  = useState<Record<number, string>>(_draft.moqPpuInputs ?? {});
  const [moqLastEdited, setMoqLastEdited] = useState<Record<number, "margin" | "ppu">>(_draft.moqLastEdited ?? {});
  const [whatIfPpus,       setWhatIfPpus]       = useState<Record<number, string>>(_draft.whatIfPpus ?? {});
  const [costPpuOverrides, setCostPpuOverrides] = useState<Record<number, string>>(_draft.costPpuOverrides ?? {});

  const resolvedMoqMargins = useMemo(() => {
    const merged: Record<number, string> = {};
    for (const r of allMoqResults) {
      const lastEdited = moqLastEdited[r.moqRow.id] ?? "margin";
      if (lastEdited === "ppu") {
        const ppuVal = parseFloat(moqPpuInputs[r.moqRow.id] ?? "");
        if (!isNaN(ppuVal) && ppuVal > 0 && r.ppuCost > 0) {
          merged[r.moqRow.id] = (((ppuVal - r.ppuCost) / ppuVal) * 100).toFixed(4);
        }
      } else {
        const m = moqMargins[r.moqRow.id];
        if (m !== undefined) merged[r.moqRow.id] = m;
      }
    }
    return merged;
  }, [moqMargins, moqLastEdited, moqPpuInputs, allMoqResults]);

  // -- Save state ------------------------------------------------
  const [saveState, setSaveState] = useState<SaveState>({
    savedQuoteId:    _draft.saveState?.savedQuoteId ?? null,
    savedQuoteName:  _draft.saveState?.savedQuoteName ?? null,
    crmQuoteId:      _draft.saveState?.crmQuoteId ?? _draft.crmQuoteId ?? "",
    crmQuoteNumber:  _draft.saveState?.crmQuoteNumber ?? _draft.crmQuoteNumber ?? "",
    hasUnsavedChanges: _draft.saveState?.hasUnsavedChanges ?? false,
    lastSavedAt:     _draft.saveState?.lastSavedAt ? new Date(_draft.saveState.lastSavedAt) : null,
  });

  const refreshCurrentUser = useCallback(async () => {
    setCurrentUserLoading(true);
    try {
      const response = await fetch(apiUrl("/auth/me"));
      const data = await response.json();
      const user = data?.user ?? null;
      setCurrentUser(user);
      return user;
    } catch {
      setCurrentUser(null);
      return null;
    } finally {
      setCurrentUserLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl("/auth/me"))
      .then(r => r.json())
      .then(data => {
        if (cancelled) return;
        setCurrentUser(data?.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setCurrentUserLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // Track a snapshot of state at last save to detect changes
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<string>(_draft?.savedBaseline ?? "");
  const draftTouched = useRef(Object.keys(_draft).length>0);
  useEffect(()=>{const touch=()=>{draftTouched.current=true;};document.addEventListener("input",touch,true);document.addEventListener("change",touch,true);document.addEventListener("pointerdown",touch,true);document.addEventListener("keydown",touch,true);return()=>{document.removeEventListener("input",touch,true);document.removeEventListener("change",touch,true);document.removeEventListener("pointerdown",touch,true);document.removeEventListener("keydown",touch,true);};},[]);

  // Current snapshot - recomputed whenever project state changes
  const currentSnapshot = useMemo(
    () => JSON.stringify({ moqRows, packagingLevels, selectedPpuLevelId, formData, customer, selectedBrand, projectType, coPackingState, additionalFees, coPackingProcesses, quoteApproval, crmDealId, crmDealName, moqMargins, moqPpuInputs, moqLastEdited, whatIfPpus, costPpuOverrides }),
    [moqRows, packagingLevels, selectedPpuLevelId, formData, customer, selectedBrand, projectType, coPackingState, additionalFees, coPackingProcesses, quoteApproval, crmDealId, crmDealName, moqMargins, moqPpuInputs, moqLastEdited, whatIfPpus, costPpuOverrides],
  );

  // Persist draft to localStorage on every state change
  useEffect(() => {
    try {
      localStorage.setItem("jdi_draft_v1", JSON.stringify({
        moqRows,
        packagingLevels,
        selectedPpuLevelId,
        formData,
        customer,
        selectedBrand,
        crmAccountId,
        crmDealId,
        crmDealName,
        crmContactId,
        crmQuoteId: saveState.crmQuoteId ?? "",
        crmQuoteNumber: saveState.crmQuoteNumber ?? "",
        projectType,
        coPackingState,
        additionalFees,
        coPackingProcesses,
        quoteApproval,
        moqMargins,
        moqPpuInputs,
        moqLastEdited,
        whatIfPpus,
        costPpuOverrides,
        savedBaseline: lastSavedSnapshot,
        saveState: {
          hasUnsavedChanges: saveState.hasUnsavedChanges,
          savedQuoteId: saveState.savedQuoteId,
          savedQuoteName: saveState.savedQuoteName,
          crmQuoteId: saveState.crmQuoteId ?? "",
          crmQuoteNumber: saveState.crmQuoteNumber ?? "",
          lastSavedAt: saveState.lastSavedAt?.toISOString?.() ?? null,
        },
      }));
    } catch { /* quota exceeded or private browsing */ }
  }, [currentSnapshot, lastSavedSnapshot, saveState.hasUnsavedChanges, crmAccountId, crmDealId, crmDealName, crmContactId, saveState.savedQuoteId, saveState.savedQuoteName, saveState.crmQuoteId, saveState.crmQuoteNumber, saveState.lastSavedAt]);

  // Detect unsaved changes whenever snapshot drifts from saved baseline
  useEffect(() => {
    if (!draftTouched.current && !saveState.savedQuoteId) {setLastSavedSnapshot(currentSnapshot);return;}
    const hasChanges = currentSnapshot !== lastSavedSnapshot;
    setSaveState((prev) =>
      prev.hasUnsavedChanges === hasChanges ? prev : { ...prev, hasUnsavedChanges: hasChanges }
    );
  }, [currentSnapshot, lastSavedSnapshot]);

  const markSaved = (id: string, name: string, meta?: { crmQuoteId?: string; crmQuoteNumber?: string }) => {
    setSaveState((prev) => ({
      savedQuoteId: id,
      savedQuoteName: name,
      crmQuoteId: meta?.crmQuoteId ?? prev.crmQuoteId ?? "",
      crmQuoteNumber: meta?.crmQuoteNumber ?? prev.crmQuoteNumber ?? "",
      hasUnsavedChanges: false,
      lastSavedAt: new Date(),
    }));
    setLastSavedSnapshot(currentSnapshot);
  };

  const clearSave = () => {
    setSaveState({ savedQuoteId: null, savedQuoteName: null, crmQuoteId: "", crmQuoteNumber: "", hasUnsavedChanges: false, lastSavedAt: null });
    setLastSavedSnapshot("");
  };
  const reconcileQuoteApproval = (approval:QuoteApprovalState) => {
    setQuoteApproval(approval);
    setLastSavedSnapshot(raw=>{try{const snapshot=JSON.parse(raw);snapshot.quoteApproval=approval;return JSON.stringify(snapshot);}catch{return raw;}});
  };

  const resetQuoteState = () => {
    setProjectType("standard");
    setMoqRows([]);
    setPackagingLevels([defaultPackagingLevel()]);
    setSelectedPpuLevelId("");
    setProcessLevels([]);
    setProcessCostMarkup(0);
    setFormData(blankQuoteFormData());
    setActiveMoqId(1);
    setCustomer(blankCustomer());
    setSelectedBrand("jdi");
    setCrmAccountId("");
    setCrmDealId("");
    setCrmDealName("");
    setCrmContactId("");
    setAdditionalFees(initialAdditionalFees.map(row => ({ ...row })));
    setCoPackingProcesses([]);
    setCoPackingStateRaw(withCurrentCoPackingDefaults());
    setQuoteApproval({ ...initialQuoteApproval });
    setMoqMargins({});
    setMoqPpuInputs({});
    setMoqLastEdited({});
    setWhatIfPpus({});
    setCostPpuOverrides({});
    setScenarioA(null);
    setScenarioB(null);
    clearSave();
  };

  const loadQuoteState = useCallback((state: { moqRows: MoqRow[]; columns: Column[]; formData: ProjectFormData; customer?: CustomerInfo; selectedBrand?: BrandId; packagingLevels?: PackagingLevel[]; selectedPpuLevelId?: string; packagingSummaryRows?: unknown; packagingCasePack?: number; projectType?: ProjectType; coPackingState?: CoPackingState; additionalFees?: AdditionalFeeRow[]; coPackingProcesses?: CoPackingProcess[]; crmAccountId?: string; crmDealId?: string; crmDealName?: string; crmContactId?: string; quoteApproval?: QuoteApprovalState; moqMargins?: Record<number, string>; moqPpuInputs?: Record<number, string>; moqLastEdited?: Record<number, "margin" | "ppu">; whatIfPpus?: Record<number, string>; costPpuOverrides?: Record<number, string> }, savedId?: string, savedName?: string) => {
    // Reconstruct packagingLevels from legacy columns when missing (quotes saved before packagingLevels was added)
    const resolvedLevels: PackagingLevel[] = (() => {
      if (state.packagingLevels && state.packagingLevels.length > 0) {
        return normalizePackagingJourney(state.packagingLevels.map(l => ({
          ...l,
          tabApplyRate: l.tabApplyRate ?? 0,
          manualCharges: l.manualCharges ?? [],
        })));
      }
      if (state.columns && state.columns.length > 0) {
        return normalizePackagingJourney(state.columns.map((col, i) => ({
          ...defaultPackagingLevel(),
          id: String(col.id ?? (Date.now() + i)),
          customLevelName: col.level || `Level ${i + 1}`,
          packagingType:   col.type || "",
          customTypeName:  col.customType ? (col.type || "") : "",
          units:           parseFloat(col.units) || 0,
          isAutoUnits:     false,
          costPerUnit:     parseFloat(col.rows?.["costPerUnit"] ?? col.rows?.["unitCost"] ?? "0") || 0,
          overageRate:     parseFloat(col.rows?.["overageRate"] ?? "15") || 15,
          efficiencyBuffer: parseFloat(col.rows?.["efficiencyBuffer"] ?? col.efficiency ?? "20") || 20,
          laborMarkup:     0,
          wageRate:        parseFloat(col.rows?.["wageRate"] ?? "26") || 26,
          fillRatePerMin:  parseFloat(col.rows?.["fillRatePerMin"] ?? "12") || 12,
          packagingWeightG: parseFloat(col.rows?.["packagingWeightG"] ?? "0") || 0,
          numStaff:        parseFloat(col.rows?.["numStaff"] ?? "1") || 1,
          hrsPerShift:     parseFloat(col.rows?.["hrsPerShift"] ?? "7") || 7,
          workingDays:     parseFloat(col.rows?.["workingDays"] ?? "5") || 5,
          tabApplyRate:    parseFloat(col.rows?.["Tab Apply Rate / min"] ?? "0") || 0,
          manualCharges:   [],
        })));
      }
      return initialPackagingLevels;
    })();
    const resolvedFormData = withCurrentFormDefaults({
      ...state.formData,
      numIntakePallets: state.formData.numIntakePallets ?? "",
    });
    const resolvedCustomer = { ...initialCustomer, ...(state.customer ?? {}) };
    const resolvedBrand = state.selectedBrand ?? initialBrand;
    const resolvedProjectType = state.projectType ?? "standard";
    const resolvedCoPackingState = withCurrentCoPackingDefaults(state.coPackingState);
    const resolvedAdditionalFees = state.additionalFees ?? initialAdditionalFees;
    const resolvedProcesses = state.coPackingProcesses ?? [];
    const resolvedQuoteApproval = savedId ? (state.quoteApproval ?? initialQuoteApproval) : (state.quoteApproval ?? { ...initialQuoteApproval });
    const resolvedMoqMargins = state.moqMargins ?? {};
    const resolvedMoqPpuInputs = state.moqPpuInputs ?? {};
    const resolvedMoqLastEdited = state.moqLastEdited ?? {};
    const resolvedWhatIfPpus = state.whatIfPpus ?? {};
    const resolvedCostPpuOverrides = state.costPpuOverrides ?? {};

    setMoqRows(state.moqRows);
    setPackagingLevels(resolvedLevels);
    setSelectedPpuLevelId(state.selectedPpuLevelId ?? resolvedLevels[0]?.id ?? "");
    setFormData(resolvedFormData);
    setCustomer(resolvedCustomer);
    setSelectedBrand(resolvedBrand);
    setProjectType(resolvedProjectType);
    setCoPackingStateRaw(resolvedCoPackingState);
    setAdditionalFees(resolvedAdditionalFees);
    setCoPackingProcesses(resolvedProcesses);
    setQuoteApproval(resolvedQuoteApproval);
    setActiveMoqId(state.moqRows[0]?.id ?? 1);
    if (state.crmAccountId   !== undefined) setCrmAccountId(state.crmAccountId);
    setCrmDealId(state.crmDealId ?? "");
    setCrmDealName(state.crmDealName ?? "");
    if (state.crmContactId   !== undefined) setCrmContactId(state.crmContactId);
    setMoqMargins(resolvedMoqMargins);
    setMoqPpuInputs(resolvedMoqPpuInputs);
    setMoqLastEdited(resolvedMoqLastEdited);
    setWhatIfPpus(resolvedWhatIfPpus);
    setCostPpuOverrides(resolvedCostPpuOverrides);

    // Write loaded state to localStorage immediately so a page refresh restores this quote
    try {
      localStorage.setItem("jdi_draft_v1", JSON.stringify({
        moqRows: state.moqRows,
        packagingLevels: resolvedLevels,
        selectedPpuLevelId: state.selectedPpuLevelId ?? resolvedLevels[0]?.id ?? "",
        formData: resolvedFormData,
        customer: resolvedCustomer,
        selectedBrand: resolvedBrand,
        crmAccountId: state.crmAccountId ?? "",
        crmDealId: state.crmDealId ?? "",
        crmDealName: state.crmDealName ?? "",
        crmContactId: state.crmContactId ?? "",
        crmQuoteId: (state as any).crmQuoteId ?? "",
        crmQuoteNumber: (state as any).crmQuoteNumber ?? "",
        projectType: resolvedProjectType,
        coPackingState: resolvedCoPackingState,
        additionalFees: resolvedAdditionalFees,
        coPackingProcesses: resolvedProcesses,
        quoteApproval: resolvedQuoteApproval,
        moqMargins: resolvedMoqMargins,
        moqPpuInputs: resolvedMoqPpuInputs,
        moqLastEdited: resolvedMoqLastEdited,
        whatIfPpus: resolvedWhatIfPpus,
        costPpuOverrides: resolvedCostPpuOverrides,
        saveState: {
          savedQuoteId: savedId ?? null,
          savedQuoteName: savedName ?? null,
          crmQuoteId: (state as any).crmQuoteId ?? "",
          crmQuoteNumber: (state as any).crmQuoteNumber ?? "",
          lastSavedAt: savedId ? new Date().toISOString() : null,
        },
      }));
    } catch { /* ignore */ }
    const snap = JSON.stringify({
      moqRows: state.moqRows,
      packagingLevels: resolvedLevels,
      selectedPpuLevelId: state.selectedPpuLevelId ?? resolvedLevels[0]?.id ?? "",
      formData: resolvedFormData,
      customer: resolvedCustomer,
      selectedBrand: resolvedBrand,
      projectType: resolvedProjectType,
      coPackingState: resolvedCoPackingState,
      additionalFees: resolvedAdditionalFees,
      coPackingProcesses: resolvedProcesses,
      quoteApproval: resolvedQuoteApproval,
      crmDealId: state.crmDealId ?? "",
      crmDealName: state.crmDealName ?? "",
      moqMargins: resolvedMoqMargins,
      moqPpuInputs: resolvedMoqPpuInputs,
      moqLastEdited: resolvedMoqLastEdited,
      whatIfPpus: resolvedWhatIfPpus,
      costPpuOverrides: resolvedCostPpuOverrides,
    });
    setLastSavedSnapshot(snap);
    setSaveState({
      savedQuoteId:   savedId ?? null,
      savedQuoteName: savedName ?? null,
      crmQuoteId:     (state as any).crmQuoteId ?? "",
      crmQuoteNumber: (state as any).crmQuoteNumber ?? "",
      hasUnsavedChanges: false,
      lastSavedAt: savedId ? new Date() : null,
    });
  }, []);

  const discardChanges = () => {
    if(lastSavedSnapshot){
      const baseline=JSON.parse(lastSavedSnapshot);
      loadQuoteState({...baseline,columns:[],crmAccountId,crmContactId,crmQuoteId:saveState.crmQuoteId,crmQuoteNumber:saveState.crmQuoteNumber},saveState.savedQuoteId??undefined,saveState.savedQuoteName??undefined);
    }else resetQuoteState();
    draftTouched.current=false;
  };

  // columns is derived from packagingLevels; setColumns is a no-op shim kept
  // for interfaces that still type-check against it (e.g. ColumnsSection removed, but
  // generateQuoteXLSX may still reference it via context). Real edits go through setPackagingLevels.
  const columns = scaledColumns;
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  const setColumns: React.Dispatch<React.SetStateAction<Column[]>> = () => {};

  return (
    <ProjectContext.Provider value={{
      projectType, setProjectType,
      coPackingState, setCoPackingField,
      coPackingProcesses, setCoPackingProcesses,
      coPackingResults,
      coPackingTotals,
      moqRows, setMoqRows,
      packagingLevels, setPackagingLevels,
      selectedPpuLevelId, setSelectedPpuLevelId,
      processLevels, setProcessLevels,
      processCostMarkup, setProcessCostMarkup,
      columns, setColumns,
      formData, setFormField, setDistributionCharges,
      setTestingRows,
      activeMoqId, setActiveMoqId,
      customer, setCustomer, setCustomerField,
      selectedBrand, setSelectedBrand,
      crmAccountId, setCrmAccountId,
      crmDealId, setCrmDealId,
      crmDealName, setCrmDealName,
      crmContactId, setCrmContactId,
      effectiveColumns,
      scaledColumns,
      detailSections, summaryRows, summaryTableRows, ppuUnits,
      allMoqResults,
      perMoqSummaryRows,
      computeForQty,
      moqErrors, hasMoqErrors,
      additionalFees, setAdditionalFees,
      quoteApproval, setQuoteApproval, reconcileQuoteApproval,
      currentUser, currentUserLoading, refreshCurrentUser,
      moqMargins, setMoqMargins,
      moqPpuInputs, setMoqPpuInputs,
      moqLastEdited, setMoqLastEdited,
      whatIfPpus, setWhatIfPpus,
      costPpuOverrides, setCostPpuOverrides,
      resolvedMoqMargins,
      scenarioA, scenarioB, saveScenario, clearScenarios,
      loadQuoteState,
      saveState, markSaved, clearSave, resetQuoteState, discardChanges,
    }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used inside <ProjectProvider>");
  return ctx;
}
