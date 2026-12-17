import {describe,it,expect} from 'vitest';
import {bulkMissingInputs,customerMissingInputs,trackedMissingInputs} from './missingQuoteInputs';
import {blankBulkWorksheet} from './bulkPricing';
import {newProjectRequirement} from './projectRequirements';
import type {ProjectFormData,CoPackingProcess} from './types';
import type {CustomerInfo} from './generateQuotePDF';
const customer={customer:'Buyer',productName:'Product',productSku:'SKU'} as CustomerInfo;
const form={unitWeight:'95',ppuDenominator:'1000',setupFeeOur:'0',rawMaterialProvider:'us',costPerGram:'0',inventoryHandlingFee:'0',outboundFee:'0'} as ProjectFormData;
describe('live quote missing-input requirements',()=>{
 it('does not mistake entered zero costs for missing amounts or require optional recipe/contact inputs',()=>{
  expect(customerMissingInputs({form,customer,levels:[],processes:[]})).toEqual([]);
 });
 it('finds blank costs and explicit pending costs, but respects Not Required sections',()=>{
  const pending={...form,costPerGram:'',internalCostReview:JSON.stringify({version:1,notes:'',items:[],costs:{'inventory-handling':{status:'Pending'},'distribution:pallets':{status:'Estimated'}}})};
  const input={form:pending,customer,levels:[],processes:[]};
  expect(customerMissingInputs(input).map(i=>i.id)).toEqual(['input:raw-material','input:inventory-handling']);
  expect(customerMissingInputs({...input,notRequired:{'section-raw-materials':true,'section-inventory-handling':true}})).toEqual([]);
  const rows=customerMissingInputs(input);
  expect(rows.find(i=>i.id==='input:raw-material')?.currentValues?.[0]).toMatchObject({value:null,uom:'$/g'});
  expect(rows.find(i=>i.id==='input:inventory-handling')?.currentValues?.[0]).toMatchObject({value:'0',status:'Pending',uom:'$/pallet'});
 });
 it('groups missing identity, quantity and process inputs into the actual source sections',()=>{
  const process={id:'p',name:'Fill shakers',processSpeedValue:0,numStaff:1,numMachines:1,laborRate:0} as CoPackingProcess;
  const before=JSON.stringify(process),items=customerMissingInputs({form:{...form,unitWeight:'',ppuDenominator:''},customer:{...customer,productSku:''},levels:[],processes:[process]});
  expect(items.some(i=>i.id==='input:sku'&&i.category==='Project Inputs and Schedule / Product Details')).toBe(true);
  expect(items.some(i=>i.id==='input:quantity')).toBe(true);expect(items.some(i=>i.id==='input:production:p:processSpeedValue'&&i.category==='Production / Processes')).toBe(true);
  expect(items.some(i=>i.title.includes('labor rate'))).toBe(false);expect(JSON.stringify(process)).toBe(before);
 });
 it('uses Bulk validation for all tiers, skips disabled costs and retains confirmed zero',()=>{
  const w=blankBulkWorksheet();w.customer='Buyer';const line=w.lines[0];line.product.sku='SKU';line.product.landedCost='0';line.tiers[0].quantity='10';line.tiers[0].margin='20';
  line.charges=[{id:'zero',description:'Waived setup',basis:'fixed',amount:'0',status:'confirmed'},{id:'freight',description:'Freight',basis:'fixed',amount:null},{id:'disabled',description:'Excluded',basis:'fixed',amount:null,enabled:false}];
  line.tiers.push({...line.tiers[0],id:'second',quantity:''});
  const before=JSON.stringify(w),items=bulkMissingInputs(w);
  expect(items.filter(i=>i.title==='SKU: Freight')).toHaveLength(1);expect(items.some(i=>i.title.includes('Excluded')||i.title.includes('Waived'))).toBe(false);expect(items.some(i=>i.title.includes('tier 2')&&i.category==='Quantity Tiers / Quantity and Pricing')).toBe(true);expect(JSON.stringify(w)).toBe(before);
  line.charges[1].amount='0';line.tiers[1].quantity='20';expect(bulkMissingInputs(w)).toEqual([]);
 });
 it('exposes transient source values with their rate UOM, without saving cost snapshots into requirements',()=>{
  const w=blankBulkWorksheet();w.customer='Buyer';const line=w.lines[0];line.product.sku='SKU';line.tiers[0].quantity='';line.product.landedCost='2.4';line.tiers[0].costUom='oz';
  const missing=bulkMissingInputs(w),row=missing.find(i=>i.title.includes('quantity greater'))!;
  expect(row.currentValues?.find(v=>v.label==='Quantity')?.value).toBeNull();
  expect(row.currentValues?.find(v=>v.label==='Base landed rate')).toMatchObject({value:'0.15',uom:'$/oz'});
  expect(trackedMissingInputs(missing,[])[0]).not.toHaveProperty('currentValues');
 });
 it('derives current titles/categories, retains ownership and notes, hides resolved generated items, and preserves old manual items',()=>{
  const saved=[{...newProjectRequirement('input:cost'),title:'Old title',owner:'Julia',notes:'Call supplier',status:'Complete' as const},newProjectRequirement('manual')];
  const missing=[{id:'input:cost',title:'Enter current cost',category:'Purchasing and Materials / Raw Material',explanation:'Blank cost'}];
  const result=trackedMissingInputs(missing,saved);expect(result[0]).toMatchObject({title:'Enter current cost',owner:'Julia',notes:'Call supplier',status:'Open'});expect(trackedMissingInputs([],saved)).toEqual([saved[1]]);expect(saved[0].title).toBe('Old title');
 });
});
