/// <reference types="node" />
import {describe,it,expect} from 'vitest';
import ExcelJS from 'exceljs';
import {computeDetailSections} from './calculations';
import {packagingLevelsToColumns,packagingOperationalQuantities} from './packagingLevelsCompat';
import {buildProjectCostRows,calculateProjectProcessCosts} from './projectCostRows';
import {buildInternalCostReview,costReviewAmountMissing,emptyCostReview,readCostReview,type InternalCostInput} from './internalCostReview';
import {buildInternalCostWorkbook,PRELIMINARY_COST_LABEL} from './generateInternalCostWorkbook';
import {buildInternalCostPdf} from './generateInternalCostPdf';
import {toGrams} from './weightUnits';
import type {PackagingLevel,ProjectFormData,CoPackingProcess} from './types';
import fs from 'node:fs';

export function internalFixture():InternalCostInput {
  const form={unitWeight:'3.5',unitWeightUnit:'oz',costPerGram:'.01',rawMaterialProvider:'us',ppuDenominator:'13',materialOverage:'0',setupFeeOur:'10',numIntakePallets:'2',inventoryHandlingFee:'5',numSkus:'1',testingEnabled:'true',testingRows:[{id:'test',testType:'Finished-product test',cost:50,numSkus:1}],outboundFee:'9',maxPalletWeightLbs:'1200',palletBuffer:'0',distributionCharges:[{id:'freight',description:'Freight',basis:'per_unit',amount:'.12',separateLineItem:false,markup:0}]} as unknown as ProjectFormData;
  const manual={id:'shared',name:'Manual handling',amount:.2,basis:'per_unit' as const,levelId:'unit'};
  const levels=[{id:'unit',customLevelName:'Shaker',packagingType:'Shaker',units:13,cpoRequiredQty:13,costPerUnit:.29,overageRate:2,wageRate:26,fillRatePerMin:12.5,efficiencyBuffer:20,packagingWeightG:25,numStaff:1,hrsPerShift:7,workingDays:5,labelEnabled:true,labelPrintCost:.05,labelApplyRate:20.5,tabsEnabled:false,manualCharges:[manual]},
    {id:'case',customLevelName:'11x8x6',packagingType:'11x8x6',units:10,unitsRefId:'unit',cpoRequiredQty:2,costPerUnit:.79,overageRate:1,wageRate:26,fillRatePerMin:10.25,efficiencyBuffer:15,packagingWeightG:227,numStaff:1,hrsPerShift:7,workingDays:5,labelEnabled:true,labelPrintCost:.025,labelApplyRate:5.75,tabsEnabled:false,manualCharges:[manual]}] as PackagingLevel[];
  const fillG=toGrams(3.5,'oz');
  const processes=[{id:'fill',name:'Fill shakers',units:13*fillG,quantityStoredAs:'grams',overageRate:5,processSpeedValue:2.5,processSpeedUnit:'units / min',efficiencyBuffer:12,laborRate:27,numStaff:1,numMachines:1,hrsPerShift:7,workingDays:5,minLaborHrs:0,batchSizeValue:0,batchSizeUnit:'g',recipeIngredients:[{id:'ingredient',name:'Shared blend',percentage:100,unit:'g'}]}] as CoPackingProcess[];
  const base=packagingLevelsToColumns(levels,0,0,0),qty=packagingOperationalQuantities(levels,base.map(c=>Number(c.units)),processes.map(p=>p.overageRate)),columns=base.map((c,i)=>({...c,units:String(qty[i].baseUnits)}));
  const calc=computeDetailSections(columns,[],form,levels,13),pc=calculateProjectProcessCosts(processes,fillG),fees=[{id:'fee',type:'Account support',amount:.1,mode:'$' as const}];
  const summary=buildProjectCostRows({formData:form,summaryRows:calc.summaryRows,summaryTableRows:calc.summaryTableRows,packagingLevels:levels,processes,processRows:pc.rows,processCostTotals:pc.totals,additionalFees:fees,notRequired:{}});
  return {summary,form,levels,columns,processes,details:calc.detailSections,summaryTable:calc.summaryTableRows,fees,notRequired:{},rawGrams:13*fillG*1.05*1.02*1.01};
}
const context={project:'Internal cost worksheet QA',customer:'Example customer',sku:'TEST',configuration:'Shakers > 11x8x6',approvalStatus:'Draft',projectNotes:'Review current supplier pricing.',casePack:10,sellingFigure:100,sellingSource:'Auto-generated baseline, not approved',exportedAt:new Date('2026-11-12T18:00:00Z')};
describe('Customer project internal cost worksheet',()=>{
  it('itemizes the existing UI total exactly once, including shared material/process/manual costs',()=>{const input=internalFixture(),before=JSON.stringify(input),report=buildInternalCostReview(input);expect(report.reconciliationDelta).toBeCloseTo(0,10);expect(report.knownCost).toBeCloseTo(input.summary.totals.ourCost,10);expect(report.lines.filter(r=>r.id==='production:fill')).toHaveLength(1);expect(report.lines.filter(r=>r.category==='Packaging manual costs')).toHaveLength(1);expect(report.lines.filter(r=>r.category==='Ingredient reference')).toHaveLength(0);expect(JSON.stringify(input)).toBe(before);});
  it.each(['section-processes','section-packaging-summary','section-palletization','section-raw-materials','section-testing','section-inventory-handling','section-cpo'])('reconciles when %s is excluded',section=>{
    const input=internalFixture();input.notRequired[section]=true;
    const calc=computeDetailSections(input.columns,[],input.form,input.levels,13),pc=section==='section-processes'?{rows:[],totals:{our:0,selling:0}}:calculateProjectProcessCosts(input.processes,toGrams(3.5,'oz'));
    input.summary=buildProjectCostRows({formData:input.form,summaryRows:calc.summaryRows,summaryTableRows:calc.summaryTableRows,packagingLevels:input.levels,processes:input.processes,processRows:pc.rows,processCostTotals:pc.totals,additionalFees:input.fees,notRequired:input.notRequired});
    expect(buildInternalCostReview(input).reconciliationDelta).toBeCloseTo(0,9);
  });
  it('keeps finished units separate from the selected pricing denominator',()=>{
    const input=internalFixture();input.summary.totalPpuDenom=1.3;
    expect(buildInternalCostReview(input).finishedUnits).toBe(13);
  });
  it('separates whole procurement counts from fractional equivalent labor/cost quantities',()=>{const report=buildInternalCostReview(internalFixture()),box=report.lines.find(r=>r.id==='packaging:case:component')!,labor=report.lines.find(r=>r.id==='post-production:case:handling')!;expect(box.quantity).not.toBe(Math.round(box.quantity!));expect(box.wholeQty).toBe(Math.ceil(box.quantity!));expect(labor.quantity).toBe(box.quantity);expect(labor.throughput).toBe(10.25);expect(labor.laborHours).toBeCloseTo(labor.uiAmount/26,12);});
  it('keeps confirmed zero distinct from pending and leaves older zeros unclassified',()=>{
    const input=internalFixture();input.form.setupFeeOur='0';
    const setup=input.summary.rows.find(r=>r.label==='Setup / QA Fee')!;input.summary.totals.ourCost-=setup.ourCost;setup.ourCost=0;
    const review=emptyCostReview(),initial=buildInternalCostReview(input,review);
    expect(initial.lines.find(r=>r.id==='setup-qa')!.amount).toBe(0);
    expect(initial.lines.find(r=>r.id==='setup-qa')!.status).toBeUndefined();
    review.costs['setup-qa']={status:'Pending',owner:'Purchasing',explanation:'Supplier confirmation'};
    expect(buildInternalCostReview(input,review).lines.find(r=>r.id==='setup-qa')!.contribution).toBeNull();
    review.costs['setup-qa']={status:'Confirmed'};
    expect(buildInternalCostReview(input,review).lines.find(r=>r.id==='setup-qa')!.contribution).toBe(0);
    review.costs['raw-material']={status:'Pending'};
    const pending=buildInternalCostReview(input,review),raw=initial.lines.find(r=>r.id==='raw-material')!;
    expect(pending.knownCost).toBeCloseTo(initial.knownCost-raw.uiAmount,10);
    const old=JSON.stringify(input.form);expect(readCostReview(undefined).costs).toEqual({});buildInternalCostReview(input);expect(JSON.stringify(input.form)).toBe(old);
    input.form.internalCostReview=JSON.stringify(review);expect(readCostReview(JSON.parse(JSON.stringify(input.form)).internalCostReview)).toEqual(review);
  });
  it('does not turn a missing amount into a confirmed zero',()=>{const input=internalFixture();input.form.inventoryHandlingFee='';const review=emptyCostReview();review.costs['inventory-handling']={status:'Confirmed'};const r=buildInternalCostReview(input,review);expect(r.lines.find(x=>x.id==='inventory-handling')!.amount).toBeNull();expect(r.unresolved.some(x=>x.id==='inventory-handling')).toBe(true);});
  it('uses shared unit conversions and retains fractional throughput',()=>{const input=internalFixture(),r=buildInternalCostReview(input);expect(r.fillGrams).toBe(toGrams(3.5,'oz'));expect(r.lines.find(x=>x.id==='production:fill')!.throughput).toBe(2.5);input.form.unitWeight=String(toGrams(3.5,'oz')/453.592);input.form.unitWeightUnit='lb';expect(buildInternalCostReview(input).fillGrams).toBeCloseTo(r.fillGrams,10);});
  it('writes a preliminary snapshot with traceable formulas, editable status register and source totals',async()=>{const input=internalFixture(),report=buildInternalCostReview(input),before=JSON.stringify(input),wb=buildInternalCostWorkbook(report,input,context);const buf=await wb.xlsx.writeBuffer(),read=new ExcelJS.Workbook();await read.xlsx.load(buf);expect(read.worksheets.map(ws=>ws.name)).toEqual(['Summary','Cost breakdown','Process details','Assumptions']);expect(read.getWorksheet('Summary')!.getCell('A2').result).toBe(PRELIMINARY_COST_LABEL);expect(read.getWorksheet('Summary')!.getCell('B17').result).toBeCloseTo(report.knownCost,10);expect(read.getWorksheet('Summary')!.getCell('B18').result).toBeCloseTo(report.knownCost/13,10);expect(read.getWorksheet('Summary')!.getCell('B19').result).toBeCloseTo(report.knownCost/13*10,10);expect(read.getWorksheet('Assumptions')!.getCell('B6').value).toBe('Not reviewed');expect(read.getWorksheet('Assumptions')!.getCell('B6').dataValidation.type).toBe('list');expect(JSON.stringify(input)).toBe(before);
    if(process.env.INTERNAL_COST_QA_OUTPUT){fs.mkdirSync(process.env.INTERNAL_COST_QA_OUTPUT,{recursive:true});fs.writeFileSync(process.env.INTERNAL_COST_QA_OUTPUT+'/customer-internal-cost.xlsx',Buffer.from(buf));}
  });
  it('keeps quote approval separate and requires review of modeled zero values',()=>{const input=internalFixture(),review=emptyCostReview();let r=buildInternalCostReview(input,review,'Approved');expect(r.preliminary).toBe(true);r.lines.filter(x=>x.uiIncluded&&!x.referenceOnly).forEach(x=>review.costs[x.id]={status:'Confirmed'});r=buildInternalCostReview(input,review,'Approved');expect(r.preliminary).toBe(false);review.items.push({id:'freight',item:'Freight confirmation',status:'Pending'});expect(buildInternalCostReview(input,review,'Approved').preliminary).toBe(true);expect(buildInternalCostReview(input,review,'Draft').preliminary).toBe(true);});
  it('exports a consolidated PDF with all cost sections, source totals, pending inputs and precise process assumptions',async()=>{
    const input=internalFixture(),review=emptyCostReview();review.costs['setup-qa']={status:'Pending',owner:'Purchasing',expectedCompletion:'2026-11-30',explanation:'Await supplier confirmation'};
    review.items.push({id:'open',item:'Carrier freight confirmation',status:'Pending',owner:'Logistics'});review.notes='Review before issuing customer pricing.';
    const report=buildInternalCostReview(input,review),before=JSON.stringify({input,report,context}),doc=buildInternalCostPdf(report,input,context);
    const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');const pdf=await getDocument({data:new Uint8Array(doc.output('arraybuffer')),useSystemFonts:true}).promise;
    const pages=[];for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent(),view=page.getViewport({scale:1});pages.push(content.items.map(x=>'str' in x?x.str:'').join(' '));for(const item of content.items){if('str' in item&&item.str.trim()){expect(item.transform[4]).toBeGreaterThanOrEqual(13*72/25.4);expect(item.transform[4]+item.width).toBeLessThanOrEqual(view.width-12*72/25.4);}}}
    const text=pages.join(' ');for(const title of ['Project cost summary','Complete cost breakdown','Production and post-production calculation details','Assumptions and pending inputs','Whole procurement:','10.25 components/min','Carrier freight confirmation','Await supplier confirmation','Known-cost subtotal','UI calculated project cost','not approval of a customer price'])expect(text).toContain(title);
    expect(pages.every(page=>page.includes(PRELIMINARY_COST_LABEL))).toBe(true);expect(text).toContain(report.knownCost.toLocaleString('en-US',{style:'currency',currency:'USD'}));expect(JSON.stringify({input,report,context})).toBe(before);
    if(process.env.INTERNAL_COST_QA_OUTPUT)fs.writeFileSync(process.env.INTERNAL_COST_QA_OUTPUT+'/consolidated-internal-cost.pdf',new Uint8Array(doc.output('arraybuffer')));
  });

});


describe('Inline cost review source flags',()=>{
  it.each([['setup-qa','setupFeeOur'],['inventory-handling','inventoryHandlingFee'],['distribution:pallets','outboundFee']] as const)('keeps missing and confirmed-zero distinct at %s', (id,field)=>{
    const input=internalFixture(),review=emptyCostReview();
    input.form={...input.form,[field]:''};review.costs[id]={status:'Confirmed',owner:'QA',explanation:'Keep source notes'};
    expect(costReviewAmountMissing(input.form,id)).toBe(true);
    expect(buildInternalCostReview(input,review).unresolved.some(row=>row.id===id)).toBe(true);
    input.form={...input.form,[field]:'0'};
    expect(costReviewAmountMissing(input.form,id)).toBe(false);
    const report=buildInternalCostReview(input,review);
    expect(report.unresolved.some(row=>row.id===id)).toBe(false);
    expect(report.lines.find(row=>row.id===id)?.owner).toBe('QA');
    delete review.costs[id].status;
    expect(buildInternalCostReview(input,review).unreviewed.some(row=>row.id===id)).toBe(true);
  });
  it('keeps customer-provided raw product separate from a pending purchase price',()=>{
    const input=internalFixture();input.form={...input.form,rawMaterialProvider:'customer',costPerGram:''};
    expect(costReviewAmountMissing(input.form,'raw-material')).toBe(false);
    input.form.rawMaterialProvider='us';expect(costReviewAmountMissing(input.form,'raw-material')).toBe(true);
    input.form.costPerGram='0';expect(costReviewAmountMissing(input.form,'raw-material')).toBe(false);
  });
});
