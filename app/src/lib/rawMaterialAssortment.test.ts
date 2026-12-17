import {describe,it,expect} from 'vitest';

import {standardAssortment,coPackingAssortment,readAssortment,assortmentActive,type RawMaterialAssortment,type AssortmentMaterial} from './rawMaterialAssortment';

import {toGrams} from './weightUnits';

import {computeDetailSections} from './calculations';

import {computeCoPackingResults,computePricingTiers} from './coPackingCalculations';

import {packagingLevelsToColumns} from './packagingLevelsCompat';

import {buildProjectCostRows} from './projectCostRows';

import {buildInternalCostReview} from './internalCostReview';

import {buildInternalCostWorkbook} from './generateInternalCostWorkbook';

import {customerMissingInputs} from './missingQuoteInputs';

import {buildQuotePreviews} from './generateQuotePDF';

import type {PackagingLevel,ProjectFormData,CoPackingState} from './types';



const row=(id:string,pieces='3',netWeight='30',price='3.15',priceUnit='lb'):AssortmentMaterial=>({id,sku:id,name:id,pieces,netWeight,weightUnit:'g',price,priceUnit,status:'Estimated'});

const candy:RawMaterialAssortment={version:1,mode:'assortment',levelId:'pouch',rows:[row('BKS825'),row('BKS824','3','30','4.90'),row('BKS1060'),row('BKS1059')]};

const level=(id:string,units:number,patch:Partial<PackagingLevel>={}):PackagingLevel=>({id,units,packagingLevel:id,packagingType:id,customTypeName:'',customLevelName:'',costPerUnit:0,efficiencyBuffer:0,laborMarkup:0,unitCostMarkup:0,overageRate:0,wageRate:0,fillRatePerMin:0,packagingWeightG:0,numStaff:1,hrsPerShift:7,workingDays:5,labelEnabled:false,labelPrintCost:0,labelApplyRate:0,tabsEnabled:false,tabCostPerUnit:0,tabApplyRate:0,operations:[],manualCharges:[],perOuter:0,isAutoUnits:false,casePack:0,hvThreshold:0,hvFillRate:0,isExpanded:false,includedInPdf:true,showOperationsInPdf:false,pdfLabel:'',...patch});

const levels=[level('pouch',100)];

const form=(patch:Partial<ProjectFormData>={}):ProjectFormData=>({unitWeight:'360',unitWeightUnit:'g',ppuDenominator:'100',rawMaterialProvider:'us',costPerGram:'99',rawMaterialAssortment:JSON.stringify(candy),materialOverage:'0',numSkus:'1',testingEnabled:'false',testingRows:[],inventoryHandlingFee:'0',numIntakePallets:'0',numPallets:'0',outboundFee:'0',setupFeeOur:'0',leadTimeBufferDays:'0',...patch} as ProjectFormData);

const copack=(patch:Partial<CoPackingState>={}):CoPackingState=>({unitsDelivered:100,sachetSizeG:360,unitSizeUnit:'g',sachetsPerInner:12,innersPerMaster:1,rawMaterialSource:'jdi',rawOverage:0,inboundOverage:0,costPerGram:99,intakeFeePerPallet:0,intakePalletWeightLbs:1200,inboundPallets:0,outboundPallets:0,outboundFeePerPallet:0,numSkus:1,testingEnabled:false,testingRows:[],setupFeeOurCost:0,coPackingPackagingSummaryRows:[{id:'pouch',packagingLevel:'Individual Units',packagingType:'Pouch',units:100,isAutoUnits:false,costPerUnit:0}],rawMaterialAssortment:JSON.stringify(candy),...patch} as CoPackingState);

function standard(f=form(),ls=levels){const columns=packagingLevelsToColumns(ls,Number(f.ppuDenominator),0,0),calc=computeDetailSections(columns,[],f,ls,Number(f.ppuDenominator));const summary=buildProjectCostRows({formData:f,packagingLevels:ls,summaryRows:calc.summaryRows,summaryTableRows:calc.summaryTableRows,processes:[],processRows:[],processCostTotals:{our:0,selling:0},additionalFees:[],notRequired:{}});return {columns,calc,summary,raw:summary.rows.find(r=>r.id==='material-total')?.breakdownRows?.find(r=>r.id==='raw-material')??{ourCost:0}};}



describe('assorted raw materials',()=>{

 it('mass-weights Candy and Mini Bits, with no premature rounding',()=>{

  const r=standardAssortment(form(),levels);expect(r.complete).toBe(true);expect(r.pieces).toBe(12);expect(r.netGrams).toBe(360);expect(r.effectiveRate*toGrams(1,'lb')).toBeCloseTo(3.5875,12);expect(r.materialCost).toBeCloseTo(2.84727,5);expect(r.knownCost).toBeCloseTo(36000*3.5875/453.592,8);r.rows.forEach(row=>expect(row.requiredGrams).toBe(9000));

  const mini={...candy,rows:['CMB101','CMB112','CMB105','CMB110'].map(id=>row(id,'3','30','4.35'))};const m=standardAssortment(form({rawMaterialAssortment:JSON.stringify(mini)}),levels);expect(m.effectiveRate*toGrams(1,'lb')).toBeCloseTo(4.35,12);expect(m.materialCost).toBeCloseTo(3.45244,5);

 });

 it('uses mass rather than piece counts for unequal sizes, applies existing overage once and accepts equivalent rates',()=>{

  const cfg={...candy,levelId:'display',rows:[row('small','2','50','4','kg'),row('large','1','200','10','kg')]};const r=standardAssortment(form({rawMaterialAssortment:JSON.stringify(cfg),unitWeight:'300',ppuDenominator:'10',materialOverage:'10'}),[level('display',10)]);expect(r.complete).toBe(true);expect(r.netGrams).toBe(300);expect(r.materialCost).toBeCloseTo(2.4,12);expect(r.effectiveRate*1000).toBeCloseTo(8,12);expect(r.chargeableGrams).toBeCloseTo(3300,10);expect(r.knownCost).toBeCloseTo(26.4,12);

  cfg.rows=cfg.rows.map(r=>({...r,price:String(Number(r.price)/1000*toGrams(1,'lb')),priceUnit:'lb'}));expect(standardAssortment(form({rawMaterialAssortment:JSON.stringify(cfg),unitWeight:'300',materialOverage:'10'}),[level('display',10)],3300,10).knownCost).toBeCloseTo(26.4,12);

 });

 it('supports both retail assortment and parent-of-sachets without changing fill weight',()=>{

  const sachets=[level('sachet',1200),level('pouch',12,{unitsRefId:'sachet'})],f=form({unitWeight:'30',ppuDenominator:'1200'}),before=JSON.stringify({f,sachets});const r=standardAssortment(f,sachets);expect(r.complete).toBe(true);expect(r.count).toBe(100);expect(r.childUnits).toBe(12);expect(r.chargeableGrams).toBe(36000);expect(r.knownCost).toBeCloseTo(standardAssortment(form(),levels).knownCost,12);expect(JSON.stringify({f,sachets})).toBe(before);

 });

 it('allocates proportional samples and existing overage by net mass',()=>{

  const f=form({customerSamplesQty:'360',customerSamplesUom:'g',materialOverage:'10'}),r=standardAssortment(f,levels);expect(r.chargeableGrams).toBeCloseTo(39996);r.rows.forEach(row=>expect(row.requiredGrams).toBeCloseTo(9999));expect(r.knownCost).toBeCloseTo(standardAssortment(form(),levels).knownCost*1.111,10);

 });

 it('charges SKU-specific sample grams at that material rate and reconciles row sums',()=>{

  const cfg={...candy,sampleAssignments:{customerSamples:'BKS824'}},f=form({rawMaterialAssortment:JSON.stringify(cfg),customerSamplesQty:'90',customerSamplesUom:'g',materialOverage:'10'}),r=standardAssortment(f,levels);expect(r.complete).toBe(true);expect(r.rows.find(x=>x.row.id==='BKS824')!.requiredGrams).toBeCloseTo(9999);expect(r.knownCost).toBeCloseTo((standardAssortment(form(),levels).knownCost+90*4.9/toGrams(1,'lb'))*1.1,10);expect(r.rows.reduce((sum,row)=>sum+row.requiredGrams,0)).toBeCloseTo(r.chargeableGrams,9);expect(r.allocationBasis).toMatch(/SKU-specific/);

 });

 it.each(['','-1','NaN'])('keeps missing or invalid price %s unresolved with no fallback to single rate',price=>{

  const cfg={...candy,rows:candy.rows.map((r,i)=>i===0?{...r,price}:r)},f=form({rawMaterialAssortment:JSON.stringify(cfg)}),r=standardAssortment(f,levels);expect(r.complete).toBe(false);expect(r.rows[0].orderCost).toBeNull();expect(standard(f).raw.ourCost).toBeCloseTo(r.knownCost,10);expect(customerMissingInputs({form:f,levels,processes:[],customer:{} as any}).some(i=>i.title.includes('Landed price'))).toBe(true);

 });

 it('preserves explicit zero without automatically confirming it; Pending numeric costs remain unresolved',()=>{

  const cfg={...candy,rows:candy.rows.map(r=>({...r,price:'0',status:undefined}))};let r=standardAssortment(form({rawMaterialAssortment:JSON.stringify(cfg)}),levels);expect(r.complete).toBe(true);expect(r.knownCost).toBe(0);expect(r.rows[0].row.status).toBeUndefined();cfg.rows[0].status='Pending' as any;r=standardAssortment(form({rawMaterialAssortment:JSON.stringify(cfg)}),levels);expect(r.complete).toBe(false);expect(r.rows[0].orderCost).toBeNull();

 });

 it.each([{pieces:'0'},{pieces:'1.5'},{netWeight:'0'},{netWeight:'-2'},{weightUnit:'L'},{priceUnit:'invalid'},{id:'BKS824'}])('flags invalid row %j',patch=>{expect(standardAssortment(form({rawMaterialAssortment:JSON.stringify({...candy,rows:candy.rows.map((r,i)=>i===0?{...r,...patch}:r)})}),levels).complete).toBe(false);});

 it('flags weight mismatch, missing selected level, partial assortments, changed child counts and empty rows',()=>{

  expect(standardAssortment(form({unitWeight:'30'}),levels).errors.join()).toMatch(/Contents weigh/);

  expect(standardAssortment(form(),[]).complete).toBe(false);

  expect(standardAssortment(form({unitWeight:'30'}),[level('sachet',1201),level('pouch',12,{unitsRefId:'sachet'})]).errors.join()).toMatch(/partial assortment/);

  expect(standardAssortment(form({unitWeight:'30'}),[level('sachet',1200),level('pouch',24,{unitsRefId:'sachet'})]).errors.join()).toMatch(/packaging requires 24/);

  expect(standardAssortment(form({rawMaterialAssortment:JSON.stringify({...candy,rows:[]})}),levels).complete).toBe(false);

 });

 it('routes both quote calculation paths through the same raw cost and preserves independent inbound handling overage',()=>{

  const r=standardAssortment(form(),levels);expect(standard().raw.ourCost).toBeCloseTo(r.knownCost,10);expect(standard().calc.detailSections[0].rows.find(x=>x.label==='Raw Material Cost')!.projectCosts).toBeCloseTo(r.knownCost,10);

  const s=copack({inboundOverage:.5,rawOverage:.1}),expected=coPackingAssortment(s).knownCost;expect(computeCoPackingResults(s,[])[0].ourCost).toBeCloseTo(expected,10);expect(expected).toBeCloseTo(r.knownCost*1.1,10);

 });

 it('scales, persists IDs and honors explicit MOQ overrides without modifying the saved single rate',()=>{

  const f=JSON.parse(JSON.stringify(form())),r=standardAssortment(f,levels,72000,200);expect(r.count).toBe(200);expect(r.knownCost).toBeCloseTo(standardAssortment(form(),levels).knownCost*2,10);expect(readAssortment(f.rawMaterialAssortment)).toEqual(candy);expect(standardAssortment({...f,rawMaterialRateOverride:'.01'},levels).knownCost).toBeCloseTo(360);expect(f.costPerGram).toBe('99');

  const s=copack({tiersEnabled:true,pricingTiers:[{id:'tier',label:'200',units:200,locked:false,inboundPalletsOverride:null}]});expect(computePricingTiers(s,[])[0].totalOur).toBeCloseTo(r.knownCost,10);

 });

 it('does not charge customers for supplied material or add assembly/blending costs',()=>{

  expect(standard(form({rawMaterialProvider:'customer'})).raw.ourCost).toBe(0);expect(computeCoPackingResults(copack({rawMaterialSource:'customer'}),[])[0].ourCost).toBe(0);expect(standard().summary.totals.ourCost).toBeCloseTo(standardAssortment(form(),levels).knownCost,10);

 });

 it.each([95,60,128])('keeps legacy single-flavor shaker at %sg unchanged and restores its original rate',weight=>{

  const legacy=form({unitWeight:String(weight),rawMaterialAssortment:undefined,costPerGram:String(2.4/toGrams(1,'lb'))}),single={...legacy,rawMaterialAssortment:JSON.stringify({...candy,mode:'single'})};expect(standard(single)).toEqual(standard(legacy));expect(assortmentActive(undefined)).toBe(false);const s=copack({rawMaterialAssortment:undefined,costPerGram:.01});expect(computeCoPackingResults({...s,rawMaterialAssortment:JSON.stringify({...candy,mode:'single'})},[])).toEqual(computeCoPackingResults(s,[]));

 });

 it('exports allocations as internal rows exactly once and labels incomplete costs preliminary',async()=>{

  const f=form(),{summary,calc,columns}=standard(f),r=standardAssortment(f,levels),input={summary,form:f,levels,columns,processes:[],details:calc.detailSections,summaryTable:calc.summaryTableRows,fees:[],notRequired:{},rawGrams:r.chargeableGrams},report=buildInternalCostReview(input);expect(report.reconciliationDelta).toBeCloseTo(0,10);expect(report.knownCost).toBeCloseTo(r.knownCost,10);expect(report.lines.filter(l=>l.id.startsWith('raw-material:')&&!l.referenceOnly)).toHaveLength(4);expect(report.lines.find(l=>l.id==='raw-material:aggregate')!.referenceOnly).toBe(true);

  const wb=buildInternalCostWorkbook(report,input,{project:'QA',customer:'Test',sku:'Test',configuration:'Pouch',approvalStatus:'Draft',projectNotes:'',casePack:null,sellingFigure:0,sellingSource:'Auto'});expect(wb.getWorksheet('Raw material assortment')!.getRow(8).getCell(10).value).toBe(9000);expect(wb.getWorksheet('Raw material assortment')!.getRow(5).getCell(6).value).toBe(r.knownCost);

  const cfg=readAssortment(f.rawMaterialAssortment);cfg.rows[0].price='';input.form={...f,rawMaterialAssortment:JSON.stringify(cfg)};const next=standard(input.form);input.summary=next.summary;const pending=buildInternalCostReview(input);expect(pending.unresolved.length).toBeGreaterThan(0);expect(pending.preliminary).toBe(true);expect(pending.reconciliationDelta).toBeCloseTo(0,10);

 });

 it('applies material, process and packaging waste once and reconciles the detailed and summary raw cost',()=>{
  const f=form({materialOverage:'10'}),ls=[level('pouch',100,{overageRate:5})],columns=packagingLevelsToColumns(ls,100,0,0),process={id:'waste',overageRate:20,units:36000,processSpeedValue:0,processSpeedUnit:'g / min',efficiencyBuffer:0,laborRate:0,minLaborHrs:0} as any;
  const required=36000*1.1*1.2*1.05,result=standardAssortment(f,ls,required),calc=computeDetailSections(columns,[],f,ls,100,[20,5]);
  const summary=buildProjectCostRows({formData:f,packagingLevels:ls,summaryRows:calc.summaryRows,summaryTableRows:calc.summaryTableRows,processes:[process],processRows:[],processCostTotals:{our:0,selling:0},additionalFees:[],notRequired:{}});
  expect(calc.detailSections[0].rows.find(x=>x.label==='Raw Material Cost')!.projectCosts).toBeCloseTo(result.knownCost,10);expect(summary.rows.find(r=>r.id==='material-total')!.breakdownRows!.find(r=>r.id==='raw-material')!.ourCost).toBeCloseTo(result.knownCost,10);expect(result.rows.reduce((sum,row)=>sum+row.requiredGrams,0)).toBeCloseTo(required,8);
 });
 it('does not redistribute unknown material weight into the known SKU quantities',()=>{
  const cfg={...candy,rows:candy.rows.map((r,i)=>i===0?{...r,netWeight:''}:r)},r=standardAssortment(form({rawMaterialAssortment:JSON.stringify(cfg)}),levels);
  expect(r.complete).toBe(false);expect(r.rows[1].requiredGrams).toBe(9000);expect(r.rows.reduce((sum,row)=>sum+row.requiredGrams,0)).toBe(27000);expect(r.knownCost).toBeLessThan(standardAssortment(form(),levels).knownCost);
 });
 it('keeps an explicit MOQ material override independent of the saved single rate',()=>{
  const f=form({rawMaterialRateOverride:'.01'});expect(standard(f).raw.ourCost).toBe(360);expect(standard(f).calc.detailSections[0].rows.find(x=>x.label==='Raw Material Cost')!.projectCosts).toBe(360);expect(f.costPerGram).toBe('99');
 });
 it('co-packing parent assortments retain sachet weight and exact net grams',()=>{
  const s=copack({unitsDelivered:1200,sachetSizeG:30,sachetsPerInner:12,coPackingPackagingSummaryRows:[{id:'sachet',packagingLevel:'Individual Units',packagingType:'Sachet',units:1200,isAutoUnits:false,costPerUnit:0},{id:'pouch',packagingLevel:'Inner / Case',packagingType:'Pouch',units:100,isAutoUnits:true,costPerUnit:0}]});
  const result=coPackingAssortment(s);expect(result.complete).toBe(true);expect(result.count).toBe(100);expect(result.chargeableGrams).toBe(36000);expect(computeCoPackingResults(s,[])[0].ourCost).toBeCloseTo(standardAssortment(form(),levels).knownCost,10);expect(s.sachetSizeG).toBe(30);
 });
 it('blocks incomplete assortment customer PDF before any asset fetch',async()=>{

  await expect(buildQuotePreviews({formData:form({rawMaterialAssortment:JSON.stringify({...candy,rows:[]})}),packagingLevels:levels} as any)).rejects.toThrow(/Complete the raw material assortment/);

 });

});

