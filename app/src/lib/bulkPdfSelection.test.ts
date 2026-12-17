import { describe, expect, it } from "vitest";
import { blankBulkWorksheet, bulkLine } from "./bulkPricing";
import { allBulkPdfOptions, selectedBulkPdfOptions, bulkPdfErrors, bulkPdfRows } from "./bulkPdfSelection";

const fixture = () => {
  const w = blankBulkWorksheet();w.lines.push(bulkLine());
  w.lines.forEach((line,index)=>{
    Object.assign(line.product,{sku:`SKU-${index+1}`,landedCost:"2"});
    line.tiers=[{id:`${index}-a`,quantity:"100",margin:"20"},{id:`${index}-b`,quantity:"500",margin:"10"}];
    line.selectedTierId=line.tiers[1].id;
  });
  return w;
};
describe("Bulk PDF selection",()=>{
  it("includes every SKU and MOQ in worksheet order without mutating the worksheet",()=>{
    const w=fixture(),before=JSON.stringify(w);const rows=bulkPdfRows(w,allBulkPdfOptions(w));
    expect(rows.map(({line,tier})=>[line.product.sku,tier.quantity])).toEqual([["SKU-1","100"],["SKU-1","500"],["SKU-2","100"],["SKU-2","500"]]);expect(JSON.stringify(w)).toBe(before);
  });
  it("uses worksheet selections as a shortcut and can export a single SKU / arbitrary MOQs",()=>{
    const w=fixture();expect(bulkPdfRows(w,selectedBulkPdfOptions(w)).map(row=>row.tier.quantity)).toEqual(["500","500"]);
    const rows=bulkPdfRows(w,{[w.lines[1].id]:[w.lines[1].tiers[0].id]});expect(rows).toHaveLength(1);expect(rows[0].line.product.sku).toBe("SKU-2");expect(rows[0].result.revenue).toBe(250);
  });
  it("validates only included MOQs and rejects empty or stale selections",()=>{
    const w=fixture();w.lines[0].tiers[0].margin="100";
    expect(bulkPdfErrors(w,allBulkPdfOptions(w))).toHaveLength(1);expect(bulkPdfErrors(w,selectedBulkPdfOptions(w))).toEqual([]);
    expect(bulkPdfErrors(w,{})).toHaveLength(1);expect(bulkPdfErrors(w,{unknown:["unknown"]})).toHaveLength(1);
  });
});
