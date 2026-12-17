import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildQuotePreviews, buildCustomQtyPreview } from "./generateQuotePDF";

const args = () => ({
  brandId: "bakell", moqResults: [], moqMargins: {}, ppuDenominator: 1000,
  deliveredQtys: [1000, 84],
  packagingLevels: [
    { id: "unit", customLevelName: "Shakers", units: 1000, cpoRequiredQty: 1000 },
    { id: "case", customLevelName: "Cases", units: 12, unitsRefId: "unit", cpoRequiredQty: 84 },
  ],
  summaryRows: [
    { label: "Setup / QA Fee", customerPrice: 598, ourCosts: 598 },
    { label: "Materials", customerPrice: 2724.28, ourCosts: 2724.28 },
    { label: "Shakers", customerPrice: 965.74, ourCosts: 965.74 },
    { label: "Cases", customerPrice: 66.98, ourCosts: 66.98 },
  ],
  summaryTableRows: [
    { label: "Shakers", totalUnits: 1000, totalPrice: 965.74 },
    { label: "Cases", totalUnits: 100, totalPrice: 66.98 },
  ],
  formData: { startDate: "", leadTimeBufferDays: "0", ppuDenominator: "1000", outboundFee: "0", outboundFeeMarkup: "0", palletBuffer: "0", unitWeight: "60", unitWeightUnit: "g", numSkus: "2" },
  customer: { customer: "PDF regression", customerId: "", name: "", phone: "", email: "", salesRep: "", productName: "Shaker", productCategory: "", projectOverview: "1,000 shakers packed into 84 cases." },
  overviewLineItems: [
    { desc: "Project Setup, Line Dial-In & Quality Assurance", qty: 1, total: 598 },
    { desc: "Material - Total", qty: 1000, total: 2724.28 },
    { desc: "Product Filling -- Shakers", qty: 1000, total: 965.74 },
    { desc: "Secondary Packout -- Cases", qty: 84, total: 66.98 },
    { desc: "Shipment Preparation", qty: 2, total: 595 },
  ],
} as unknown as Parameters<typeof buildQuotePreviews>[0]);

describe("PDF packaging quantities", () => {
  beforeEach(() => {
    vi.stubGlobal("Image", class { onerror?: () => void; set src(_: string) { this.onerror?.(); } });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('keeps supplier assortment costs and internal material rows out of customer PDFs',async()=>{
    const input=args();
    input.formData={...input.formData,rawMaterialProvider:'us',rawMaterialAssortment:JSON.stringify({version:1,mode:'assortment',levelId:'unit',rows:[{id:'secret',sku:'PRIVATE-SUPPLIER-SKU',name:'Internal assortment material',pieces:'12',netWeight:'5',weightUnit:'g',price:'3.15',priceUnit:'lb',status:'Estimated'}]})};
    const [preview]=await buildQuotePreviews(input),pdf=preview.doc.output();
    expect(pdf).not.toContain('PRIVATE-SUPPLIER-SKU');expect(pdf).not.toContain('Internal assortment material');expect(pdf).not.toContain('Weighted');URL.revokeObjectURL(preview.blobUrl);
  });

  it('validates custom assortment quantities using stable packaging levels and permits excluded material drafts',async()=>{
    const input=args();input.formData={...input.formData,unitWeight:'5',rawMaterialProvider:'us',rawMaterialAssortment:JSON.stringify({version:1,mode:'assortment',levelId:'case',rows:[{id:'sku',sku:'Internal',name:'Internal',pieces:'12',netWeight:'5',weightUnit:'g',price:'3',priceUnit:'lb'}]})};
    const custom={brandId:input.brandId,qty:1200,unitsPerInner:12,ppuCost:1,custPPU:1,summaryRows:input.summaryRows,summaryTableRows:input.summaryTableRows,formData:input.formData,customer:input.customer,packagingLevels:input.packagingLevels};
    const preview=await buildCustomQtyPreview(custom);expect(preview.blobUrl).toBeTruthy();URL.revokeObjectURL(preview.blobUrl);
    await expect(buildCustomQtyPreview({...custom,qty:1201})).rejects.toThrow(/partial assortment/);
    input.formData.rawMaterialAssortment=JSON.stringify({version:1,mode:'assortment',levelId:'missing',rows:[]});
    const [excluded]=await buildQuotePreviews({...input,rawMaterialIncluded:false});expect(excluded.blobUrl).toBeTruthy();URL.revokeObjectURL(excluded.blobUrl);
  });

  it.each(["unit", "case"])("preserves actual row counts in the %s PPU view", async ppuLevelId => {
    const [preview] = await buildQuotePreviews({ ...args(), ppuLevelId });
    const rows = preview.pricingTable!.body.map(row => row.cells.map(cell => cell.raw));
    expect(rows.slice(0, -1).map(row => row[1])).toEqual(["1", "1,000", "1,000", "84", "2"]);
    expect(rows.at(-1)![3]).toBe("$4,950.00");
    expect(rows.at(-1)![1]).toBe(ppuLevelId === "unit" ? "1,000" : "84");
    expect(rows[3][2]).toBe(ppuLevelId === "unit" ? "$0.0670" : "$0.7974");
    URL.revokeObjectURL(preview.blobUrl);
  });

  it.each(["unit", "case"])("hides internal overage and journey without changing prices in the %s view", async ppuLevelId => {
    const input=args();
    input.overviewLineItems![1].qty=1040;
    const original=JSON.stringify(input);
    const [preview]=await buildQuotePreviews({...input,ppuLevelId});
    const rows=preview.pricingTable!.body.map(row=>row.cells.map(cell=>cell.raw));
    expect(rows[1][0]).toBe("Product Filling, Handling & Intake (receiving, inspection, staging) - Shaker");
    expect(rows[1][1]).toBe("1,000");
    expect(rows[1][3]).toBe("$2,724.28");
    expect(rows.at(-1)![3]).toBe("$4,950.00");
    const text=preview.doc.output();
    expect(text).not.toContain("PACKAGING JOURNEY");
    expect(text).not.toContain("1,040");
    expect(JSON.stringify(input)).toBe(original);
    URL.revokeObjectURL(preview.blobUrl);
  });

  it("preserves delivered packaging and SKU counts in the legacy export path", async () => {
    const input = args();
    input.overviewLineItems = undefined;
    input.deliveredQtys![0] = 1040;
    input.summaryTableRows.push({ label: "Testing - Lab", totalPrice: 200 } as typeof input.summaryTableRows[number]);
    const [preview] = await buildQuotePreviews({ ...input, ppuLevelId: "case" });
    const rows = preview.pricingTable!.body.map(row => row.cells.map(cell => cell.raw));
    expect(rows.find(row => row[0].startsWith("Product Filling"))![1]).toBe("1,000");
    expect(rows.find(row => row[0].startsWith("Product Filling"))![0]).toBe("Product Filling, Handling & Intake (receiving, inspection, staging) - Shaker");
    expect(rows.find(row => row[0].startsWith("Testing"))![1]).toBe("2 SKUs");
    expect(rows.find(row => row[0] === "Cases - Total")![1]).toBe("84");
    URL.revokeObjectURL(preview.blobUrl);
  });
});
