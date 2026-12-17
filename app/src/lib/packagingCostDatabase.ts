import {readCachedJson,fetchApi} from "./readCache";
import { apiUrl } from "@/lib/api";

export interface PackagingCostItem {
  id: string;
  category: string;
  subcategory: string;
  itemName: string;
  vendor: string;
  description: string;
  moq: string;
  landedCostEa: number;
  recentLandedCostEa: number | null;
  averageLandedCostEa: number;
  landedCostSampleCount: number;
  intakePackoutConfig: string;
  createdAt?: string;
  modifiedAt?: string;
}

export interface PackagingCostAuditEntry {
  id: string;
  action: string;
  itemName: string;
  at: string;
  user?: string;
  details?: string;
  recordId?: string;
  changes?: PackagingCostAuditChange[];
}

export interface PackagingCostAuditChange {
  field: string;
  label: string;
  before: string | number;
  after: string | number;
}

export type PackagingCostImportItem = Omit<
  PackagingCostItem,
  "id" | "createdAt" | "modifiedAt" | "recentLandedCostEa" | "averageLandedCostEa" | "landedCostSampleCount"
>;

const PACKAGING_COST_API = apiUrl("/packaging-costs");

export function normalizePackagingIdentity(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

async function readApiJson<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload?.error || `Request failed with ${res.status}`);
  return payload as T;
}

export async function fetchPackagingCostItems({force=false}:{force?:boolean}={}):Promise<PackagingCostItem[]> {
  const payload=await readCachedJson<{data:PackagingCostItem[]}>(PACKAGING_COST_API,{force,ttlMs:300000});
  return Array.isArray(payload.data)?payload.data:[];
}

export async function createPackagingCostItem(item: PackagingCostImportItem): Promise<PackagingCostItem> {
  const payload = await readApiJson<{ data: PackagingCostItem }>(await fetchApi(PACKAGING_COST_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item),
  }));
  return payload.data;
}

export async function replacePackagingCostItems(items: PackagingCostImportItem[]): Promise<PackagingCostItem[]> {
  const payload = await readApiJson<{ data: PackagingCostItem[] }>(await fetchApi(`${PACKAGING_COST_API}/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  }));
  return Array.isArray(payload.data) ? payload.data : [];
}

export async function parsePackagingCostCsv(file: File): Promise<PackagingCostImportItem[]> {
  const { read, utils } = await import("xlsx");
  const workbook = read(await file.arrayBuffer(), { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error("The CSV does not contain a worksheet");

  const rows = utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  if (rows.length === 0) throw new Error("The CSV does not contain any data rows");

  const actualHeaders = Object.keys(rows[0]);
  const headerLookup = new Map(actualHeaders.map(header => [header.trim().toLowerCase(), header]));
  const requiredHeaders = [
    "Category",
    "Subcategory",
    "Item name",
    "Description",
    "MOQ",
    "Landed cost/ea",
    "Intake packout config",
  ];
  const missingHeaders = requiredHeaders.filter(header => !headerLookup.has(header.toLowerCase()));
  if (missingHeaders.length > 0) {
    throw new Error(`Missing CSV column${missingHeaders.length === 1 ? "" : "s"}: ${missingHeaders.join(", ")}`);
  }

  const cell = (row: Record<string, unknown>, header: string) =>
    String(row[headerLookup.get(header.toLowerCase()) as string] ?? "").trim();

  return rows.map((row, index) => {
    const sourceCategory = normalizePackagingIdentity(cell(row, "Category"));
    const itemName = normalizePackagingIdentity(cell(row, "Item name"));
    const description = cell(row, "Description");
    const rawCost = cell(row, "Landed cost/ea").replaceAll(",", "").replace(/^\$/, "").trim();
    const landedCostEa = Number(rawCost);
    if (!sourceCategory) throw new Error(`Row ${index + 2}: Category is required`);
    if (!itemName) throw new Error(`Row ${index + 2}: Item name is required`);
    if (rawCost === "" || !Number.isFinite(landedCostEa) || landedCostEa < 0) {
      throw new Error(`Row ${index + 2}: Landed cost/ea must be zero or greater`);
    }
    return {
      category: sourceCategory,
      subcategory: normalizePackagingIdentity(cell(row, "Subcategory")),
      itemName,
      vendor: headerLookup.has("vendor") ? normalizePackagingIdentity(cell(row, "Vendor")) : "",
      description,
      moq: cell(row, "MOQ"),
      landedCostEa,
      intakePackoutConfig: cell(row, "Intake packout config"),
    };
  });
}

export async function updatePackagingCostItem(item: PackagingCostItem): Promise<PackagingCostItem> {
  const payload = await readApiJson<{ data: PackagingCostItem }>(await fetchApi(`${PACKAGING_COST_API}/${encodeURIComponent(item.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item),
  }));
  return payload.data;
}

export async function deletePackagingCostItem(item: PackagingCostItem): Promise<void> {
  await readApiJson(await fetchApi(`${PACKAGING_COST_API}/${encodeURIComponent(item.id)}?name=${encodeURIComponent(item.itemName)}`, {
    method: "DELETE",
  }));
}

export async function fetchPackagingCostAudit({force=false}:{force?:boolean}={}):Promise<PackagingCostAuditEntry[]> {
  const payload=await readCachedJson<{data:PackagingCostAuditEntry[]}>(`${PACKAGING_COST_API}/audit`,{force,ttlMs:60000});
  return Array.isArray(payload.data)?payload.data:[];
}

export async function fetchPackagingCostItemAudit(itemId: string): Promise<PackagingCostAuditEntry[]> {
  const payload = await readApiJson<{ data: PackagingCostAuditEntry[] }>(await fetchApi(
    `${PACKAGING_COST_API}/${encodeURIComponent(itemId)}/audit`,
  ));
  return Array.isArray(payload.data) ? payload.data : [];
}
