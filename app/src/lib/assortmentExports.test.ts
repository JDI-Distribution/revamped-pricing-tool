import {afterEach,describe,it,expect,vi} from 'vitest';
import ExcelJS from 'exceljs';
import {generateQuoteXLSX} from './generateQuoteXLSX';
import {standardAssortment} from './rawMaterialAssortment';
import type {ProjectFormData,PackagingLevel} from './types';

const config={version:1,mode:'assortment',levelId:'display',rows:[{id:'a',sku:'A',name:'Small',pieces:'2',netWeight:'50',weightUnit:'g',price:'4',priceUnit:'kg',status:'Estimated'},{id:'b',sku:'B',name:'Large',pieces:'1',netWeight:'200',weightUnit:'g',price:'10',priceUnit:'kg',status:'Confirmed'}],sampleAssignments:{customerSamples:'b'}};
const levels=[{id:'display',units:10,packagingLevel:'Individual Units'}] as PackagingLevel[];
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
async function exported(price?:string){
 const input=structuredClone(config);if(price!==undefined)input.rows.forEach(row=>row.price=price);
 const form={rawMaterialProvider:'us',rawMaterialAssortment:JSON.stringify(input),unitWeight:'300',unitWeightUnit:'g',ppuDenominator:'10',materialOverage:'10',costPerGram:'99',customerSamplesQty:'100',customerSamplesUom:'g'} as ProjectFormData;
 const template=new ExcelJS.Workbook();template.addWorksheet('Co Packing Inputs');const bytes=await template.xlsx.writeBuffer();
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>bytes})));
 vi.stubGlobal('document',{createElement:()=>({href:'',download:'',click:()=>{}})});
 let blob:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(value=>{blob=value as Blob;return 'blob:local-qa';});vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const selectedMoq={moqRow:{id:1,moq:'10',individualUnits:'10',unitsPerInner:'0',innersPerMaster:'0'},totalOurCost:0,totalCustomerPrice:0};
 await generateQuoteXLSX({formData:form,packagingLevels:levels,columns:[],allMoqResults:[],perMoqSummaryRows:new Map(),customer:{productName:'Test',customer:'Internal QA'} as any,selectedBrand:'jdi',moqMargins:{},selectedMoq:selectedMoq as any});
 const read=new ExcelJS.Workbook();await read.xlsx.load(await blob!.arrayBuffer());return {wb:read,result:standardAssortment(form,levels)};
}
describe('assortment spreadsheet export',()=>{
 it('serializes SKU-specific samples and the exact allocated rate without falling back to the single price',async()=>{
  const {wb,result}=await exported(),main=wb.getWorksheet('Co Packing Inputs')!,detail=wb.getWorksheet('Raw material assortment')!;
  expect(Number(main.getCell('K9').value)*result.chargeableGrams).toBeCloseTo(result.knownCost,11);expect(main.getCell('J9').value).toMatch(/sample mix/);expect(detail.getCell('F5').value).toBeCloseTo(result.knownCost,11);expect(detail.getCell('K8').value! as number+Number(detail.getCell('K9').value)).toBeCloseTo(result.knownCost,11);expect(detail.getCell('A1').value).toMatch(/INTERNAL/);
 });
 it('exports missing amounts as blank/pending and confirmed numeric zero as zero',async()=>{
  let {wb}=await exported('');let sheet=wb.getWorksheet('Raw material assortment')!;expect(sheet.getCell('F8').value).toBeNull();expect(sheet.getCell('K8').value).toBeNull();expect(sheet.getCell('A2').value).toMatch(/INCOMPLETE/);
  ({wb}=await exported('0'));sheet=wb.getWorksheet('Raw material assortment')!;expect(sheet.getCell('F8').value).toBe(0);expect(sheet.getCell('K8').value).toBe(0);expect(wb.getWorksheet('Co Packing Inputs')!.getCell('K9').value).toBe(0);
 });
});
