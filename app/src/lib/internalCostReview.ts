import {assortmentActive, readAssortment, standardAssortment, finiteInput} from "./rawMaterialAssortment";
import type {Column,CoPackingProcess,DetailSection,PackagingLevel,ProjectFormData,SummaryTableRow,AdditionalFeeRow} from './types';
import {baseDeliverableUnits} from './projectCostRows';
import {toGrams} from './weightUnits';
import {calculateDistributionCharges,isDistributionRow} from './distributionCharges';

export type ReviewStatus='Estimated'|'Confirmed'|'Pending';
export interface CostReviewEntry {status?:ReviewStatus;owner?:string;expectedCompletion?:string;explanation?:string}
export interface ReviewItem extends CostReviewEntry {id:string;item:string}
export interface InternalCostReview {version:1;notes:string;costs:Record<string,CostReviewEntry>;items:ReviewItem[]}
export const emptyCostReview=():InternalCostReview=>({version:1,notes:'',costs:{},items:[]});
export function readCostReview(raw?:string):InternalCostReview {
  try {const data=JSON.parse(raw||'null');if(data?.version===1&&data.costs&&Array.isArray(data.items))return data;}catch{/* Older projects have no review metadata. */}
  return emptyCostReview();
}
export interface UiCostRow {id:string;label:string;ourCost:number;intakeQty:number|null;deliverableQty:number|null;breakdownRows?:UiCostRow[]}
export interface InternalCostInput {
  summary:{rows:UiCostRow[];totals:{ourCost:number;sellingPrice:number};totalPpuDenom:number};
  form:ProjectFormData;levels:PackagingLevel[];columns:Column[];processes:CoPackingProcess[];
  details:DetailSection[];summaryTable:SummaryTableRow[];fees:AdditionalFeeRow[];notRequired:Record<string,boolean>;rawGrams:number;
}
export interface InternalCostLine extends CostReviewEntry {
  id:string;category:string;item:string;wholeQty:number|null;quantity:number|null;uom:string;rate:number|null;rateUom:string;
  amount:number|null;uiAmount:number;uiIncluded:boolean;referenceOnly:boolean;contribution:number|null;
  operators?:number;machines?:number;throughput?:number;throughputUom?:string;laborRate?:number;
  efficiency?:number;waste?:number;laborHours?:number;source:string;
}
const n=(value:unknown)=>Number.isFinite(Number(value))?Number(value):0;
export const costAmountPresent=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value));
const amountPresent=costAmountPresent;
/** Review UI and export share the same missing-versus-zero definition. */
export function costReviewAmountMissing(form:ProjectFormData,id:string) {
  if(id==='raw-material'&&assortmentActive(form.rawMaterialAssortment))return readAssortment(form.rawMaterialAssortment).rows.some(row=>!finiteInput(row.price)||Number(row.price)<0||row.status==='Pending');
  if(id==='raw-material')return (form.rawMaterialProvider||'customer')!=='customer'&&!amountPresent(form.costPerGram);
  const field=id==='setup-qa'?'setupFeeOur':id==='inventory-handling'?'inventoryHandlingFee':id==='distribution:pallets'?'outboundFee':null;
  return field!==null&&!amountPresent(form[field]);
}
const whole=(q:number)=>q>0?Math.ceil(q-1e-9):0;

/** A presentation adapter over the exact summary passed by the UI. No pricing engine or source inputs are changed. */
export function buildInternalCostReview(input:InternalCostInput,review=readCostReview(input.form.internalCostReview),approvalStatus='Draft') {
  const {summary,form,levels,columns,processes,details,summaryTable,notRequired}=input;
  const lines:InternalCostLine[]=[];const consumed=new Set<UiCostRow>();
  type LineInput=Pick<InternalCostLine,'id'|'category'|'item'|'quantity'|'uom'|'rate'|'rateUom'|'uiAmount'|'uiIncluded'|'source'>&Partial<InternalCostLine>&{missing?:boolean};
  const add=(row:LineInput)=>{
    const meta=review.costs[row.id]||{},amount=row.missing||!Number.isFinite(row.uiAmount)?null:row.uiAmount;
    lines.push({...row,wholeQty:row.wholeQty??null,referenceOnly:row.referenceOnly??false,...meta,amount,
      contribution:row.uiIncluded&&!row.referenceOnly&&meta.status!=='Pending'&&amount!==null?amount:null});
  };
  const find=(id:string)=>summary.rows.flatMap(row=>row.breakdownRows||[row]).find(row=>row.id===id);
  const material=summary.rows.find(row=>row.id==='material-total');if(material)consumed.add(material);
  const raw=find('raw-material');
  const assortment=(form.rawMaterialProvider||'customer')!=='customer'&&assortmentActive(form.rawMaterialAssortment)?standardAssortment(form,levels,input.rawGrams):null;
  if(assortment){
    // Aggregate is reference-only. Each supplier component contributes exactly once.
    add({id:'raw-material:aggregate',category:'Raw material',item:'Assortment material subtotal (reference only)',quantity:input.rawGrams,uom:'g',rate:assortment.effectiveRate,rateUom:'$/g',uiAmount:raw?.ourCost||0,uiIncluded:!notRequired['section-raw-materials'],referenceOnly:true,source:assortment.allocationBasis});
    for(const row of assortment.rows)add({id:`raw-material:${row.row.id}`,category:'Raw material',item:[row.row.sku,row.row.name].filter(Boolean).join(' ? '),quantity:row.requiredGrams,uom:'g',rate:assortment.rateOverride??row.rate,rateUom:'$/g',uiAmount:row.orderCost??0,uiIncluded:!notRequired['section-raw-materials'],missing:row.orderCost===null,status:row.row.status,source:`${row.row.pieces} pieces ? ${row.row.netWeight} ${row.row.weightUnit} per assortment; landed ${row.row.price||'Pending'} $/${row.row.priceUnit}. ${assortment.allocationBasis}${assortment.rateOverride!==null?' Explicit MOQ rate override applied.':''}`});
    if(!assortment.complete)add({id:'raw-material:validation',category:'Raw material',item:'Unresolved assortment inputs',quantity:null,uom:'input',rate:null,rateUom:'',uiAmount:0,uiIncluded:!notRequired['section-raw-materials'],referenceOnly:true,missing:true,status:'Pending',source:assortment.errors.join(' ')});
  }else {
  add({id:'raw-material',category:'Raw material',item:'Raw product / ingredients (aggregate)',quantity:input.rawGrams,uom:'g',rate:n(form.costPerGram),rateUom:'$/g',uiAmount:raw?.ourCost||0,uiIncluded:!notRequired['section-raw-materials'],missing:costReviewAmountMissing(form,'raw-material'),source:(form.rawMaterialProvider||'customer')==='customer'?'Customer-provided material; no purchase cost modeled. Zero is not a confirmation.':'UI aggregate raw-product cost; no composition is modeled in this tool.'});
  }
  const inventory=find('inventory-handling');
  add({id:'inventory-handling',category:'Inventory handling',item:'Inbound inventory handling',quantity:n(form.numIntakePallets),uom:'pallets',rate:n(form.inventoryHandlingFee),rateUom:'$/pallet',uiAmount:inventory?.ourCost||0,uiIncluded:!notRequired['section-inventory-handling'],missing:costReviewAmountMissing(form,'inventory-handling'),source:'UI Material - Total / Inventory Handling'});
  for(const test of form.testingRows||[]){const id=`testing-${test.id}`,source=find(id);add({id,category:'Testing',item:test.testType==='Custom'?test.customTestName||'Custom testing':test.testType,quantity:test.numSkus??(n(form.numSkus)||1),uom:'SKUs',rate:test.cost,rateUom:'$/SKU',uiAmount:source?.ourCost||0,uiIncluded:!notRequired['section-testing']&&form.testingEnabled!=='false',source:'UI testing line; counted here once, not again in Material - Total.'});}
  const setup=summary.rows.find(row=>row.label==='Setup / QA Fee');if(setup)consumed.add(setup);
  add({id:'setup-qa',category:'Setup / QA',item:'Project setup and QA',quantity:1,uom:'project',rate:n(form.setupFeeOur),rateUom:'$/project',uiAmount:setup?.ourCost||0,uiIncluded:!notRequired['section-cpo'],missing:costReviewAmountMissing(form,'setup-qa'),source:'UI setup cost; customer selling fees are not costs.'});

  const packagingGroups=summary.rows.filter(row=>row.id!=='material-total'&&row.label!=='Setup / QA Fee'&&!isDistributionRow(row.label)&&!row.id.startsWith('additional-fee-'));
  levels.forEach((level,index)=>{
    const group=packagingGroups[index];if(group)consumed.add(group);
    const base=group?.breakdownRows?.find(child=>child.id===`${group.label}-packaging`)||group,qty=base?.intakeQty??0,col=columns[index],label=level.customLevelName||level.packagingType||`Level ${index+1}`;
    const included=!notRequired['section-packaging-summary'];
    const costRates=[n(col?.rows?.['Packaging Cost / unit']),n(col?.rows?.['Label Print Cost / unit']),n(col?.rows?.['Tab Cost / unit'])];
    const hasLabels=level.labelsSelected??(level.labelEnabled||level.decorationMethod==='applied_label'||level.decorationMethod==='custom_artwork');
    [['component',label,costRates[0]],...(hasLabels?[['label',`${label} labels`,costRates[1]]]:[]),...(level.tabsEnabled?[['tab',`${label} tabs`,costRates[2]]]:[])].forEach(([kind,name,rate])=>{
      add({id:`packaging:${level.id}:${kind}`,category:kind==='component'?'Packaging components':'Labels / tabs',item:String(name),quantity:qty,wholeQty:whole(qty),uom:'components',rate:Number(rate),rateUom:'$/component',uiAmount:included?qty*Number(rate):0,uiIncluded:included,source:`UI ${label} materials. Whole procurement quantity is separate from the equivalent quantity priced by the current UI. No procurement-rounding uplift is added.`});
    });
    // Use the UI's already-calculated labor total, and allocate its sequential steps by their time shares.
    const labor=details[index+1]?.rows.find(row=>row.label==='Total Labor')?.projectCosts??0;
    const highVolume=n(col?.hvThreshold)>0&&n(col?.units)>n(col?.hvThreshold)&&n(col?.hvFillRate)>0;
    const rates=[highVolume?n(col?.hvFillRate):n(col?.rows?.['Unit Fill Rate / min']),n(col?.rows?.['Label Apply Rate / min']),n(col?.rows?.['Tab Apply Rate / min'])];
    const time=rates.reduce((sum,rate)=>sum+(rate>0?1/rate:0),0);
    const steps=[['handling',level.actionDescription||`${label} handling / packout`],...(hasLabels?[['label','Apply labels']]:[]),...(level.tabsEnabled?[['tab','Apply tabs']]:[])];
    steps.forEach(([kind,name])=>{const i=kind==='handling'?0:kind==='label'?1:2,rate=rates[i],cost=included&&rate>0&&time>0?n(labor)*(1/rate)/time:0;
      add({id:`post-production:${level.id}:${kind}`,category:'Post-production',item:`${label}: ${name}`,quantity:qty,uom:'equivalent components',rate:level.wageRate,rateUom:'$/labor hour',uiAmount:cost,uiIncluded:included,operators:level.numStaff,machines:1,throughput:rate,throughputUom:'components/min',laborRate:level.wageRate,efficiency:level.efficiencyBuffer/100,waste:level.overageRate/100,laborHours:level.wageRate>0?cost/level.wageRate:undefined,source:'Allocated from the UI Total Labor result by sequential time share. Fractional equivalent quantities are retained for labor.'});
    });
    for(const child of group?.breakdownRows?.filter(child=>child.id!==`${group.label}-packaging`)||[]){if(processes.some(p=>p.id===child.id))continue;add({id:child.id,category:'Packaging manual costs',item:child.label,quantity:child.intakeQty,uom:'charged units',rate:child.intakeQty?child.ourCost/child.intakeQty:null,rateUom:'$/charged unit',uiAmount:child.ourCost,uiIncluded:included,source:'UI manual-charge leaf. Shared stored arrays are not summed again.'});}
  });
  for(const proc of processes){const source=find(proc.id),cost=source?.ourCost||0;
    add({id:`production:${proc.id}`,category:'Production',item:proc.name||'Production process',quantity:source?.intakeQty??null,uom:'equivalent finished units',rate:proc.laborRate,rateUom:'$/labor hour',uiAmount:cost,uiIncluded:!notRequired['section-processes'],operators:proc.numStaff,machines:proc.numMachines,throughput:proc.processSpeedValue,throughputUom:proc.processSpeedUnit,laborRate:proc.laborRate,efficiency:proc.efficiencyBuffer/100,waste:proc.overageRate/100,laborHours:proc.laborRate>0?cost/proc.laborRate:undefined,source:'UI production-process leaf, removed from packaging rollup for this breakdown. Charged hours are UI cost / labor rate; no new labor costing rule is applied.'});
  }
  const distributions=calculateDistributionCharges(form.distributionCharges,summary.totalPpuDenom);
  const pallet=summary.rows.find(row=>row.label==='Pallets & Fees');if(pallet)consumed.add(pallet);
  const palletQty=summaryTable.find(row=>row.label==='Pallets & Fees')?.totalUnits??0;
  const distributionIncluded=!notRequired['section-palletization'];
  const bundled=distributions.filter(c=>!c.separateLineItem);
  add({id:'distribution:pallets',category:'Distribution',item:'Outbound pallet preparation',quantity:palletQty,uom:'pallets',rate:n(form.outboundFee),rateUom:'$/pallet',uiAmount:distributionIncluded?(pallet?.ourCost||0)-bundled.reduce((sum,c)=>sum+c.ourCost,0):0,uiIncluded:distributionIncluded,missing:costReviewAmountMissing(form,'distribution:pallets'),source:'UI distribution subtotal less its separately itemized included charges. Preparation is not carrier freight.'});
  for(const charge of distributions){const source=summary.rows.find(row=>row.label===charge.label);if(source)consumed.add(source);add({id:`distribution:${charge.id}`,category:'Distribution',item:charge.description||'Distribution charge',quantity:charge.quantity,uom:charge.basis==='per_unit'?'finished units':'project',rate:charge.amount,rateUom:charge.basis==='per_unit'?'$/unit':'$/project',uiAmount:distributionIncluded?(charge.separateLineItem?source?.ourCost||0:charge.ourCost):0,uiIncluded:distributionIncluded,source:'Existing UI distribution-charge result. Separate customer-line display does not count the cost twice.'});}
  for(const fee of input.fees){const source=summary.rows.find(row=>row.id===`additional-fee-${fee.id}`);if(source)consumed.add(source);add({id:`additional:${fee.id}`,category:'Additional costs',item:fee.type||'Additional cost',quantity:fee.mode==='%'?null:summary.totalPpuDenom,uom:fee.mode==='%'?'UI cost basis':'finished units',rate:fee.amount,rateUom:fee.mode==='%'?'fraction of UI base cost':'$/finished unit',uiAmount:source?.ourCost||0,uiIncluded:!notRequired['section-additional-costs'],source:'UI additional-cost result; percentage basis is not recomputed here.'});}
  for(const row of summary.rows.filter(row=>!consumed.has(row))){add({id:`ui:${row.id}`,category:'Other UI costs',item:row.label,quantity:row.intakeQty,uom:'UI quantity',rate:null,rateUom:'UI result',uiAmount:row.ourCost,uiIncluded:true,source:'Unmapped authoritative UI cost row retained once for reconciliation.'});}
  const uiLineTotal=lines.reduce((sum,row)=>sum+(row.uiIncluded&&!row.referenceOnly?row.uiAmount:0),0);
  const knownCost=lines.reduce((sum,row)=>sum+(row.contribution??0),0);
  const unresolved=lines.filter(row=>row.status==='Pending'||row.uiIncluded&&row.amount===null);
  const unreviewed=lines.filter(row=>row.uiIncluded&&!row.referenceOnly&&!row.status);
  const preliminary=approvalStatus!=='Approved'||Math.abs(uiLineTotal-summary.totals.ourCost)>.005||unresolved.length>0||lines.some(row=>row.status==='Estimated')||lines.some(row=>row.uiIncluded&&!row.referenceOnly&&row.status!=='Confirmed')||review.items.some(item=>item.status!=='Confirmed');
  return {lines,knownCost,uiCost:summary.totals.ourCost,uiLineTotal,reconciliationDelta:uiLineTotal-summary.totals.ourCost,unresolved,unreviewed,preliminary,review,finishedUnits:baseDeliverableUnits(form,levels)||summary.totalPpuDenom,fillGrams:toGrams(n(form.unitWeight),form.unitWeightUnit||'g')};
}

export type InternalCostReport=ReturnType<typeof buildInternalCostReview>;
