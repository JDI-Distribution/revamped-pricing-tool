import {assortmentActive, standardAssortment} from "./rawMaterialAssortment";
import type {AdditionalFeeRow,CoPackingProcess,PackagingLevel,ProjectFormData} from './types';
import type {CustomerInfo} from './generateQuotePDF';
import type {BulkWorksheet} from './bulkPricing';
import {calculateBulkTier} from './bulkPricing';
import {bulkTierViews} from './bulkUom';
import {costAmountPresent,readCostReview} from './internalCostReview';
import type {ProjectRequirement} from './projectRequirements';
import {newProjectRequirement} from './projectRequirements';

export interface RequirementSourceValue {label:string;value:string|null;uom?:string;status?:string}
export interface MissingQuoteInput {id:string;title:string;category:string;explanation:string;currentValues?:RequirementSourceValue[]}
const sourceValue=(label:string,value:unknown,uom?:string,status?:string):RequirementSourceValue=>({label,value:value===null||value===undefined||String(value).trim()===''?null:String(value),uom,status});
export const requirementSections={
 'Project Inputs and Schedule':['Customer Details','Product Details','Project Setup','Lead Time'],
 'Purchasing and Materials':['Packaging Materials','Raw Material','Testing','Inventory Handling'],
 'Production':['Processes'],
 'Post-Production':['Packaging Labor'],
 'Distribution':['Pallet Preparation','Freight and Other Charges'],
 'Production & Other Charges':['Charges','Labor'],
 'Quantity Tiers':['Quantity and Pricing'],
 'Additional Costs':['Costs'],
} as const;
const present=(v:unknown)=>v!==null&&v!==undefined&&String(v).trim()!=='';
const positive=(v:unknown)=>present(v)&&Number.isFinite(Number(v))&&Number(v)>0;

/** Read-only input checks. No prices, costs, statuses or defaults are changed. */
export function customerMissingInputs({form,customer,levels,processes,fees=[],notRequired={}}:{form:ProjectFormData;customer:CustomerInfo;levels:PackagingLevel[];processes:CoPackingProcess[];fees?:AdditionalFeeRow[];notRequired?:Record<string,boolean>}):MissingQuoteInput[]{
 const items:MissingQuoteInput[]=[],active=new Map<string,{title:string;category:string;currentValues:RequirementSourceValue[]}>(),review=readCostReview(form.internalCostReview);
 const identity:Record<string,RequirementSourceValue[]>= {customer:[sourceValue('Customer / account',customer.customer)],product:[sourceValue('Product name',customer.productName)],sku:[sourceValue('Product SKU',customer.productSku)],fill:[sourceValue('Net unit fill weight',form.unitWeight,form.unitWeightUnit||'g')],quantity:[sourceValue('Finished-unit quantity',form.ppuDenominator,'units')]};
 const add=(id:string,title:string,category:string,explanation='Enter this input in its quote section.',currentValues:RequirementSourceValue[]=identity[id]||[])=>items.push({id:`input:${id}`,title,category,explanation,currentValues});
 const cost=(id:string,title:string,category:string,value:unknown,uom='$')=>{const currentValues=[sourceValue(title,value,uom,review.costs[id]?.status||'Not reviewed')];active.set(id,{title,category,currentValues});if(!costAmountPresent(value))add(id,`Enter ${title}`,category,'The amount is blank or invalid. Enter a cost, or an explicit zero if applicable.',currentValues);};
 const general='Project Inputs and Schedule';
 if(!present(customer.customer))add('customer','Enter customer / account name',`${general} / Customer Details`);
 if(!present(customer.productName))add('product','Enter product name',`${general} / Product Details`);
 if(!present(customer.productSku))add('sku','Enter product SKU',`${general} / Product Details`);
 if(!positive(form.unitWeight))add('fill','Enter net unit fill weight',`${general} / Product Details`);
 if(!positive(form.ppuDenominator)&&!levels.some(l=>positive(l.units)))add('quantity','Enter finished-unit quantity',`${general} / Product Details`);
 if(!notRequired['section-cpo'])cost('setup-qa','project setup and QA cost',`${general} / Project Setup`,form.setupFeeOur,'$/project');
 if(!notRequired['section-raw-materials']&&(form.rawMaterialProvider||'customer')!=='customer'){
  if(assortmentActive(form.rawMaterialAssortment)){
   const assortment=standardAssortment(form,levels);
   assortment.errors.forEach((error,index)=>add(`assortment:${index}`,error,'Purchasing and Materials / Raw Material','Resolve the assortment input; shown costs are a known-cost subtotal.'));
  }else cost('raw-material','raw material cost', 'Purchasing and Materials / Raw Material',form.costPerGram,'$/g');
 }
 if(!notRequired['section-inventory-handling'])cost('inventory-handling','inventory handling fee','Purchasing and Materials / Inventory Handling',form.inventoryHandlingFee,'$/pallet');
 if(!notRequired['section-additional-costs'])for(const fee of fees)cost(`additional:${fee.id}`,fee.type||'additional cost','Additional Costs / Costs',fee.amount);
 if(!notRequired['section-testing']&&form.testingEnabled!=='false')for(const test of form.testingRows||[])cost(`testing-${test.id}`,test.customTestName||test.testType||'testing cost','Purchasing and Materials / Testing',test.cost,'$/test / SKU');
 if(!notRequired['section-palletization']){
  cost('distribution:pallets','outbound pallet preparation rate','Distribution / Pallet Preparation',form.outboundFee,'$/pallet');
  for(const c of form.distributionCharges||[])cost(`distribution:${c.id}`,c.description||'distribution charge','Distribution / Freight and Other Charges',c.amount,c.basis==='fixed'?'$/project':'$/finished unit');
 }
 if(!notRequired['section-packaging-summary'])levels.forEach((l,i)=>{
  const name=l.customLevelName||l.packagingType||`Packaging level ${i+1}`,category='Purchasing and Materials / Packaging Materials';
  if(!present(l.packagingType)&&!present(l.customTypeName)&&!l.packagingCostItemId)add(`packaging:${l.id}:selection`,`${name}: select packaging component`,category,'Select a component in Packaging Materials.',[sourceValue('Packaging component',l.packagingType||l.customTypeName||null)]);
  cost(`packaging:${l.id}:component`,`${name} component cost`,category,l.costPerUnit,'$/component');
  const labels=l.labelsSelected??(l.labelEnabled||l.decorationMethod==='applied_label'||l.decorationMethod==='custom_artwork');
  if(labels)cost(`packaging:${l.id}:label`,`${name} label cost`,category,l.labelPrintCost,'$/label');
  if(l.tabsEnabled)cost(`packaging:${l.id}:tab`,`${name} tab cost`,category,l.tabCostPerUnit,'$/tab');
  for(const kind of ['handling',...(labels?['label']:[]),...(l.tabsEnabled?['tab']:[])])active.set(`post-production:${l.id}:${kind}`,{title:`${name} ${kind} labor rate`,category:'Post-Production / Packaging Labor',currentValues:[sourceValue('Labor rate',l.wageRate,'$/hour',review.costs[`post-production:${l.id}:${kind}`]?.status||'Not reviewed')]});
 });
 if(!notRequired['section-processes'])processes.forEach((p,i)=>{
  const name=p.name||`Process ${i+1}`,category='Production / Processes';
  for(const [key,label] of [['processSpeedValue','throughput'],['numStaff','operator count'],['numMachines','machine count']] as const)if(!positive(p[key]))add(`production:${p.id}:${key}`,`${name}: enter ${label}`,category,'Enter this input in the Production section.',[sourceValue(label,p[key],key==='processSpeedValue'?p.processSpeedUnit:undefined)]);
  cost(`production:${p.id}`,`${name} labor rate`,category,p.laborRate,'$/hour');
 });
 for(const [id,meta] of Object.entries(review.costs)){
  const source=active.get(id);if(meta.status!=='Pending'||!source||items.some(i=>i.id===`input:${id}`))continue;
  add(id,`Confirm ${source.title}`,source.category,meta.explanation||'This cost is explicitly marked Pending beside the source input.',source.currentValues);
 }
 for(const item of review.items)if(item.status==='Pending')add(`register:${item.id}`,item.item||'Resolve pending cost input','Additional Costs / Costs',item.explanation||'Pending input recorded in the internal cost worksheet.',[sourceValue('Amount',null,undefined,'Pending')]);
 return items;
}

/** Reuse the Bulk calculation's validation and pending definitions at every tier. */
export function bulkMissingInputs(worksheet:BulkWorksheet):MissingQuoteInput[]{
 const items:MissingQuoteInput[]=[],seen=new Set<string>();
 const add=(id:string,title:string,category:string,explanation:string,currentValues:RequirementSourceValue[]=[])=>{if(seen.has(id))return;seen.add(id);items.push({id:`input:${id}`,title,category,explanation,currentValues});};
 if(!worksheet.customer.trim())add('customer','Enter customer / account name','Project Inputs and Schedule / Customer Details','Enter the customer in the quote details.',[sourceValue('Customer / account',worksheet.customer)]);
 if(!worksheet.lines.length)add('sku','Add a SKU','Project Inputs and Schedule / Product Details','Add at least one SKU to this worksheet.',[sourceValue('SKU',null)]);
 worksheet.lines.forEach((line,index)=>{
  const name=line.product.sku||line.product.name||`SKU ${index+1}`;
  if(!line.tiers.length)add(`${line.id}:tier`,`${name}: add a quantity tier`,'Quantity Tiers / Quantity and Pricing','Each SKU needs a quantity tier.');
  line.tiers.forEach((tier,i)=>{
   const result=calculateBulkTier(line,tier),views=bulkTierViews(line,tier),baseValues=[sourceValue('Quantity',tier.quantity,views.quantity.label),sourceValue('Base landed rate',views.cost.rateInput(result.landedCost),`$/${views.cost.rateUnit}`,result.landedPending?'Pending':line.product.costStatus==='confirmed'?'Confirmed':'Estimated'),...(tier.pricingMode==='price'?[sourceValue('Sell rate',views.sell.rateInput(tier.sellPrice),`$/${views.sell.rateUnit}`)]:[sourceValue('Gross margin',tier.margin,'%')])],prefix=`${name}, tier ${i+1}`;
   if(result.landedPending)add(`${line.id}:${tier.id}:landed`,`${prefix}: enter base landed cost`,'Quantity Tiers / Quantity and Pricing','Enter a tier cost or the SKU default. A confirmed zero remains valid.',[baseValues[1]]);
   for(const d of result.chargeDetails)if(d.pending)add(`${line.id}:${d.charge.id}:pending`,`${name}: ${d.charge.description||'Additional charge'}`,d.charge.id.startsWith('packaging-')||d.charge.id.startsWith('label-')?'Purchasing and Materials / Packaging Materials':d.charge.labor?'Production & Other Charges / Labor':'Production & Other Charges / Charges','An included charge has a missing amount or labor input. Enter it in the source section.',[sourceValue('Charge amount',d.charge.basis==='per_lb'?views.charge(d.charge).rateInput(d.charge.amount):d.charge.amount,d.charge.labor?'$/operator-hour':d.charge.basis==='fixed'?'$/quantity tier':d.charge.basis==='per_lb'?`$/${views.charge(d.charge).rateUnit}`:d.charge.basis==='per_package'?'$/package':'$/unit',d.pending?'Pending':d.charge.status==='confirmed'?'Confirmed':'Estimated'),...(d.charge.labor?Object.entries(d.charge.labor).map(([key,value])=>sourceValue(key.replace(/([A-Z])/g,' $1').toLowerCase(),value)):[])]);
   for(const error of result.errors){
    const category=/packaging|package|net fill|structure/i.test(error)?'Purchasing and Materials / Packaging Materials':/SKU or product/i.test(error)?'Project Inputs and Schedule / Product Details':/Labor|operator|machine|throughput|buffer/i.test(error)?'Production & Other Charges / Labor':'Quantity Tiers / Quantity and Pricing';
    add(`${line.id}:${tier.id}:error:${error}`,`${prefix}: ${error}`,category,'Resolve this validation issue in the quote.',baseValues);
   }
  });
 });
 return items;
}
/** Generated entries remain derived, while ownership/notes live in the existing quote metadata. */
export function trackedMissingInputs(missing:MissingQuoteInput[],saved:ProjectRequirement[]):ProjectRequirement[]{
 return [...missing.map<ProjectRequirement>(input=>{const prior=saved.find(i=>i.id===input.id);return {...newProjectRequirement(input.id),...prior,id:input.id,title:input.title,category:input.category,status:prior?.status==='Blocked'||prior?.status==='In Progress'?prior.status:'Open',notes:prior?.notes??'',referenceUrl:prior?.referenceUrl??''};}),...saved.filter(i=>!i.id.startsWith('input:'))];
}
