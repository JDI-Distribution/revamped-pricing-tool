import { CustomerInfo } from "./generateQuotePDF";
import { ProjectFormData } from "./types";

export type QuoteVersionInfo = {
  baseName: string;
  familyKey: string;
  version: number;
  name: string;
};

export type QuoteNameMode = "auto" | "manual";

type UpdatedQuoteIdentityInputs = QuoteNameInputs & {
  currentName: string;
  previousBaseName?: string | null;
  storedVersion?: string | number | null;
  nameMode?: string | null;
  manuallyRenamed?: boolean | null;
  customSuffix?: string | null;
  dealId?: string;
};

export type UpdatedQuoteIdentity = QuoteVersionInfo & {
  nameMode: QuoteNameMode;
  manuallyRenamed: boolean;
  customSuffix: string;
};

type QuoteNameInputs = {
  formData: ProjectFormData;
  customer: CustomerInfo;
  ppuDenominator?: number;
  productNameFallback?: string;
  date?: Date;
};

const normalizePart = (value: string | number | undefined | null, fallback = "Quote") => {
  const cleaned = String(value ?? "")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
};

const formatNumberPart = (value: string | number | undefined | null, fallback = "0") => {
  const parsed = Number(String(value ?? "").replace(/[$,%\s,]/g, ""));
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed.toLocaleString("en-US", { maximumFractionDigits: 4 });
};

export const formatQuoteDatePart = (date = new Date()) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
};

export function buildQuoteBaseName({ formData, customer, ppuDenominator, productNameFallback, date = new Date() }: QuoteNameInputs) {
  const denominator = formatNumberPart(ppuDenominator ?? formData.ppuDenominator);
  const unitSize = `${formatNumberPart(formData.unitWeight)}${normalizePart(formData.unitWeightUnit || "g", "g")}`;
  const productName = normalizePart(customer.productName || productNameFallback, "Product");
  const productSku = normalizePart(customer.productSku, "");
  const companyName = normalizePart(customer.customer, "Company");
  return [productName, productSku, denominator, unitSize, companyName, formatQuoteDatePart(date)].filter(Boolean).join("_");
}

export function quoteFamilyKey(baseName: string, dealId = "") {
  return `${dealId || "no-deal"}|${baseName.toLowerCase()}`;
}

export function parseQuoteVersion(name: string, baseName: string) {
  const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = name.match(new RegExp(`^${escaped}_v(\\d+)$`, "i"));
  return match ? Number(match[1]) || 0 : 0;
}

export function parseTrailingQuoteVersion(name: string | undefined | null) {
  const match = String(name ?? "").match(/_v(\d+)$/i);
  return match ? Number(match[1]) || 0 : 0;
}

export function quoteNameCustomSuffix(name: string | undefined | null, baseName: string | undefined | null) {
  const nameValue = String(name ?? "").trim();
  const baseValue = String(baseName ?? "").trim();
  if (!nameValue || !baseValue || !nameValue.toLowerCase().startsWith(`${baseValue.toLowerCase()}_`)) return "";
  const suffix = nameValue.slice(baseValue.length + 1).trim();
  return suffix && !/^v\d+$/i.test(suffix) ? suffix : "";
}

export function nextQuoteVersion(baseName: string, existingNames: string[]) {
  const maxVersion = existingNames.reduce((max, name) => Math.max(max, parseQuoteVersion(name, baseName)), 0);
  return maxVersion + 1;
}

export function nextQuoteRevisionVersion(baseName: string, existingNames: string[], sourceQuoteName?: string | null) {
  const nextForCurrentBase = nextQuoteVersion(baseName, existingNames);
  const nextFromLoadedQuote = parseTrailingQuoteVersion(sourceQuoteName) + 1;
  return Math.max(nextForCurrentBase, nextFromLoadedQuote || 1);
}

export function buildVersionedQuoteName(baseName: string, version: number) {
  return `${baseName}_v${version}`;
}

export function quoteDateFromBaseName(baseName?: string | null) {
  const match = String(baseName ?? "").match(/_(\d{4}-\d{2}-\d{2})$/);
  if (!match) return undefined;
  const date = new Date(`${match[1]}T12:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function resolveUpdatedQuoteIdentity({
  currentName,
  previousBaseName,
  storedVersion,
  nameMode,
  manuallyRenamed,
  customSuffix,
  dealId = "",
  ...nameInputs
}: UpdatedQuoteIdentityInputs): UpdatedQuoteIdentity {
  const oldBaseName = String(previousBaseName ?? "").trim();
  const version = Number(storedVersion)
    || (oldBaseName ? parseQuoteVersion(currentName, oldBaseName) : 0)
    || parseTrailingQuoteVersion(currentName)
    || 1;
  const legacyAutomaticName = !!oldBaseName
    && currentName.toLowerCase() === buildVersionedQuoteName(oldBaseName, version).toLowerCase();
  const inferredBaseName = currentName.replace(/_v\d+$/i, "");
  const looksLikeGeneratedName = /_\d{4}-\d{2}-\d{2}(?:_v\d+)?$/i.test(currentName)
    && (/^[\d,.]+_/.test(currentName) || /_[\d,.]+_[\d,.]+[a-z]+_/i.test(currentName));
  const preservedSuffix = String(customSuffix || quoteNameCustomSuffix(currentName, oldBaseName)).trim();
  const isAutomatic = !!preservedSuffix || (!manuallyRenamed && (
    nameMode === "auto"
    || legacyAutomaticName
    || looksLikeGeneratedName
  ));

  if (!isAutomatic) {
    const baseName = oldBaseName || buildQuoteBaseName(nameInputs);
    return {
      name: currentName,
      baseName,
      familyKey: quoteFamilyKey(baseName, dealId),
      version,
      nameMode: "manual",
      manuallyRenamed: true,
      customSuffix: "",
    };
  }

  const dateSourceBaseName = legacyAutomaticName || preservedSuffix ? oldBaseName : inferredBaseName;
  const baseName = buildQuoteBaseName({
    ...nameInputs,
    date: quoteDateFromBaseName(dateSourceBaseName) || nameInputs.date,
  });
  return {
    name: preservedSuffix ? `${baseName}_${preservedSuffix}` : buildVersionedQuoteName(baseName, version),
    baseName,
    familyKey: quoteFamilyKey(baseName, dealId),
    version,
    nameMode: "auto",
    manuallyRenamed: false,
    customSuffix: preservedSuffix,
  };
}
