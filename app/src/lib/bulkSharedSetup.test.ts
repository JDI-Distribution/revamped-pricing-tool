import {describe,it,expect} from 'vitest';
import {allBulkSharedSections,applyBulkSharedSetup} from './bulkSharedSetup';
import {blankBulkWorksheet,bulkLine,calculateBulkTier,simplifyBulkWorksheet} from './bulkPricing';
import {WEIGHT_FACTORS_TO_GRAMS} from './weightUnits';
import {buildBulkQuoteSave} from './bulkQuoteSaving';

function fixture(){
 const w=blankBulkWorksheet(),a=w.lines[0],b=bulkLine();
 Object.assign(a.product,{sku:'SOURCE',name:'Source',landedCost:'2',moq:'10'});
 a.product.formats=[{id:'format',name:'Case',pounds:'10',incrementPackages:'1',structure:[{id:'unit',name:'Bag',pounds:'1',units:'',fillQuantity:'16',fillUom:'oz',includeCost:true,component:{id:'db-component',itemName:'Bag',category:'Packaging',subcategory:'Bag',vendor:'Vendor',moq:'100',landedCostEa:.13,description:'Bag'},label:{enabled:true,amount:'0.05',perContainer:'1',status:'confirmed'}},{id:'case',name:'Shipper',pounds:'',units:'10'}]}];a.formatId='format';
 a.tiers=[{id:'a1',quantity:'100',margin:'20',landedCost:'9.99',quantityEntry:'lb'},{id:'a2',quantity:'200',margin:'30',quantityEntry:'lb'}];a.selectedTierId='a2';
 a.charges=[{id:'labor',description:'Fill',basis:'per_lb',amount:'27',status:'confirmed',labor:{throughput:'20.125',efficiencyBuffer:'10',operators:'2',machines:'1',hoursPerShift:'7',workingDays:'5'}},{id:'pending',description:'Freight',basis:'fixed',amount:null},{id:'zero',description:'Waived',basis:'fixed',amount:'0',enabled:false}];
 Object.assign(b.product,{sku:'TARGET',name:'Target',landedCost:'3',costStatus:'confirmed',costNote:'Own rate',moq:'20'});
 b.tiers=[{id:'b1',quantity:String(100*WEIGHT_FACTORS_TO_GRAMS.lb),quantityEntry:'g',margin:'10',landedCost:'0'},{id:'b2',quantity:'300',margin:'10',landedCost:'4.20'}];b.selectedTierId='b1';b.recipe={id:'a_recipe',name:'Recipe link'};b.charges=[{id:'old',description:'Old cost',basis:'fixed',amount:'8'}];w.lines.push(b);return w;
}
describe('applying shared Bulk setup',()=>{
 it('copies independent configurations while preserving product identity, rates, order minimum, links and project metadata',()=>{
  const w=fixture();w.notes='Worksheet note';w.requirements={version:1,items:[]};const before=JSON.stringify(w),a=w.lines[0],b=w.lines[1];
  const next=applyBulkSharedSetup(w,a.id,allBulkSharedSections),copied=next.lines[1];
  expect(next.lines[0]).toBe(a);expect(copied.id).toBe(b.id);expect({...copied.product,formats:[]}).toEqual({...b.product,formats:[]});expect(copied.recipe).toEqual(b.recipe);expect(next.notes).toBe('Worksheet note');expect(next.requirements).toBe(w.requirements);
  expect(copied.product.formats[0].id).not.toBe(a.product.formats[0].id);expect(copied.formatId).toBe(copied.product.formats[0].id);expect(copied.product.formats[0].structure?.[0].component?.id).toBe('db-component');expect(copied.product.formats[0].structure?.[0].id).not.toBe('unit');
  expect(copied.tiers.map(t=>t.id)).not.toEqual(a.tiers.map(t=>t.id));expect(copied.selectedTierId).toBe(copied.tiers[1].id);expect(copied.tiers[0].landedCost).toBe('0');expect(copied.tiers[1]).not.toHaveProperty('landedCost');expect(copied.charges[1].amount).toBeNull();expect(copied.charges[2].amount).toBe('0');expect(copied.charges[2].enabled).toBe(false);
  copied.charges[0].labor!.throughput='99';copied.product.formats[0].structure![0].label!.amount='1';copied.product.formats[0].structure![0].component!.itemName='Changed';expect(a.charges[0].labor!.throughput).toBe('20.125');expect(a.product.formats[0].structure![0].label!.amount).toBe('0.05');expect(a.product.formats[0].structure![0].component!.itemName).toBe('Bag');
  expect(JSON.stringify(w)).toBe(before);
 });
 it('copies only checked sections and never replaces SKU-specific landed costs with the source tier rate',()=>{
  const w=fixture(),a=w.lines[0],b=w.lines[1];const copied=applyBulkSharedSetup(w,a.id,{packaging:false,tiers:true,charges:false}).lines[1];expect(copied.product).toBe(b.product);expect(copied.charges).toBe(b.charges);expect(copied.formatId).toBe(b.formatId);expect(copied.tiers[0].landedCost).toBe('0');expect(copied.tiers[1].landedCost).toBeUndefined();expect(calculateBulkTier(copied,copied.tiers[1]).landedCost).toBe('3');
  const chargesOnly=applyBulkSharedSetup(w,a.id,{packaging:false,tiers:false,charges:true}).lines[1];expect(chargesOnly.tiers).toBe(b.tiers);expect(chargesOnly.product).toBe(b.product);expect(chargesOnly.selectedTierId).toBe(b.selectedTierId);
 });
 it('leaves a missing target base cost pending and preserves fractional fill precision and independent IDs for every SKU',()=>{
  const w=fixture();w.lines[1].product.landedCost='';w.lines.push(structuredClone({...w.lines[1],id:'third'}));w.lines[0].product.formats[0].structure![0].pounds='0.209439149075634';
  const next=applyBulkSharedSetup(w,w.lines[0].id,allBulkSharedSections);expect(calculateBulkTier(next.lines[1],next.lines[1].tiers[1]).landedPending).toBe(true);expect(next.lines[1].product.formats[0].structure![0].pounds).toBe('0.209439149075634');
  const localIds=next.lines.flatMap(l=>[...l.tiers.map(t=>t.id),...l.charges.map(c=>c.id),...l.product.formats.flatMap(f=>[f.id,...f.structure?.map(s=>s.id)||[]])]);expect(new Set(localIds).size).toBe(localIds.length);
 });
 it('retains the current selection for the copied source format and tier and handles empty formats/charges explicitly',()=>{
  const w=fixture(),source=w.lines[0];source.product.formats=[];source.formatId='';source.charges=[];const next=applyBulkSharedSetup(w,source.id,allBulkSharedSections);expect(next.lines[1].formatId).toBe('');expect(next.lines[1].product.formats).toEqual([]);expect(next.lines[1].charges).toEqual([]);
 });
 it('preserves saved worksheet compatibility and uses the same calculator after save/reopen',()=>{
  const w=fixture();w.lines[0].charges=[];const result=applyBulkSharedSetup(w,w.lines[0].id,allBulkSharedSections),saved=buildBulkQuoteSave(result,'Shared setup',{},'QA',true).bulkWorksheet;
  const loaded=simplifyBulkWorksheet(JSON.parse(JSON.stringify(saved)));expect(loaded.lines).toEqual(result.lines);const line=loaded.lines[1],r=calculateBulkTier(line,line.tiers[1]);expect(r.landedCost).toBe('3');expect(r.quantity).toBe(200);expect(r.revenue).toBeCloseTo(r.totalCost/.7,10);
 });
 it('does nothing without a valid source, multiple SKUs or selected sections',()=>{
  const w=fixture();expect(applyBulkSharedSetup(w,'missing',allBulkSharedSections)).toBe(w);expect(applyBulkSharedSetup(w,w.lines[0].id,{packaging:false,tiers:false,charges:false})).toBe(w);const one=blankBulkWorksheet();expect(applyBulkSharedSetup(one,one.lines[0].id,allBulkSharedSections)).toBe(one);
 });
});
