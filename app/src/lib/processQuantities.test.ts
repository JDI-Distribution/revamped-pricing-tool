import {describe,expect,it} from 'vitest';
import {productionQuantityBasis,synchronizeProcessQuantities} from './processQuantities';
import {calculateProcessLaborHours} from './coPackingCalculations';
import {fromGrams,toGrams} from './weightUnits';
import type {CoPackingProcess,PackagingLevel,ProjectFormData} from './types';

const form=(patch:Partial<ProjectFormData>={})=>({unitWeight:'95',unitWeightUnit:'g',ppuDenominator:'45612',materialOverage:'0',...patch} as ProjectFormData);
const levels=[{id:'shaker',units:1000,cpoRequiredQty:45612}] as PackagingLevel[];
const process=(id:string,patch:Partial<CoPackingProcess>={})=>({id,name:id,units:100000,isAutoUnits:true,quantityStoredAs:'grams',quantityUnit:'g',overageRate:0,processSpeedValue:833.333333,processSpeedUnit:'g / min',efficiencyBuffer:0,minLaborHrs:0,...patch} as CoPackingProcess);
const basis={baseGrams:1000000.25,unitWeightG:95,finishedUnits:45612};

describe('production quantities',()=>{
  it('uses the actual required finished quantity instead of a stale packaging input',()=>{
    expect(productionQuantityBasis(form(),levels).baseGrams).toBe(4333140);
    expect(productionQuantityBasis(form({unitWeight:'0.095',unitWeightUnit:'kg'}),levels).baseGrams).toBe(4333140);
    expect(productionQuantityBasis(form(),[]).baseGrams).toBe(4333140);
  });
  it('includes samples and raw overage once before process overages',()=>{
    const b=productionQuantityBasis(form({customerSamplesQty:'10',customerSamplesUom:'units',materialOverage:'2'}),levels);
    expect(b.baseGrams).toBe((45612*95+10*95)*1.02);
    const next=synchronizeProcessQuantities([process('blend',{overageRate:5}),process('fill')],b);
    expect(next[0].units).toBe(b.baseGrams);expect(next[1].units).toBe(Math.ceil(b.baseGrams*1.05));
  });
  it.each(['Blending/Batching','Filling','Custom'] as const)('supports large manual and automatic weights for %s',processType=>{
    const auto=process('one',{processType,quantityUnit:'kg'}),manual=process('two',{processType,units:4567890.12345678,isAutoUnits:false});
    const next=synchronizeProcessQuantities([auto,manual],basis);
    expect(next[0].units).toBe(basis.baseGrams);expect(next[0].quantityUnit).toBe('kg');expect(next[1]).toBe(manual);
    expect(synchronizeProcessQuantities(next,{...basis,baseGrams:2000000})[1].units).toBe(manual.units);
    expect(JSON.parse(JSON.stringify(next))[1].isAutoUnits).toBe(false);
  });
  it('propagates manual upstream changes to automatic downstream rows',()=>{
    const next=synchronizeProcessQuantities([process('blend',{units:4000000.25,isAutoUnits:false,overageRate:5}),process('fill',{overageRate:2}),process('cap')],basis);
    expect(next.map(p=>p.units)).toEqual([4000000.25,4200001,4284002]);
  });
  it('never mistakes a manual zero or an equal-to-automatic value for automatic mode',()=>{
    const manual=process('manual',{units:0,isAutoUnits:false});expect(synchronizeProcessQuantities([manual],basis)[0]).toBe(manual);
    manual.units=basis.baseGrams;expect(synchronizeProcessQuantities([manual],{...basis,baseGrams:2e6})[0].units).toBe(basis.baseGrams);
  });
  it('restores automatic quantities explicitly and follows order after moves/removals',()=>{
    const manual=process('one',{units:4000000,isAutoUnits:false,overageRate:5}),auto=process('two',{overageRate:2});
    expect(synchronizeProcessQuantities([{...manual,isAutoUnits:true},auto],basis)[0].units).toBe(basis.baseGrams);
    expect(synchronizeProcessQuantities([auto,manual,process('third')],basis).map(p=>p.units)).toEqual([basis.baseGrams,4000000,4200000]);
    expect(synchronizeProcessQuantities([auto],basis)[0].units).toBe(basis.baseGrams);
  });
  it('preserves saved manual grams, unit display choices, and batch units on repeated updates',()=>{
    const row=process('one',{units:1234567.891234,isAutoUnits:false,quantityUnit:'units',batchSizeUnit:'units',batchSizeValue:100});
    expect(synchronizeProcessQuantities([row],basis)[0]).toBe(row);
    expect(synchronizeProcessQuantities([row],{...basis,unitWeightG:100})[0]).toBe(row);
    expect(fromGrams(toGrams(1234.567891234,'kg'),'kg')).toBeCloseTo(1234.567891234,10);
  });
  it('converts explicitly unit-stored legacy quantities once, without changing the chosen UOM',()=>{
    const row=process('legacy',{units:1000,quantityStoredAs:'units',quantityUnit:'units',isAutoUnits:false});
    const next=synchronizeProcessQuantities([row],basis);expect(next[0].units).toBe(95000);expect(next[0].quantityUnit).toBe('units');
    expect(synchronizeProcessQuantities(next,basis)).toBe(next);
  });
  it('recognizes legacy count quantities but preserves ambiguous manual weight values',()=>{
    const next=synchronizeProcessQuantities([process('legacy',{units:45612,quantityStoredAs:undefined,quantityUnit:'units',isAutoUnits:false}),process('weight',{units:800000,quantityStoredAs:undefined,quantityUnit:'g',isAutoUnits:false})],basis);
    expect(next.map(p=>p.units)).toEqual([4333140,800000]);
  });
  it('clears automatic stale weights when project quantity is zero and preserves manual overrides',()=>{
    const next=synchronizeProcessQuantities([process('auto'),process('manual',{units:500,isAutoUnits:false})],{...basis,baseGrams:0});
    expect(next.map(p=>p.units)).toEqual([0,500]);
  });
  it('is stable without input changes and does not mutate source records',()=>{
    const rows=[process('one')],before=JSON.stringify(rows),next=synchronizeProcessQuantities(rows,basis);
    expect(JSON.stringify(rows)).toBe(before);expect(synchronizeProcessQuantities(next,basis)).toBe(next);
  });
  it('feeds the corrected full weight and fractional throughput into labor calculations',()=>{
    const row=synchronizeProcessQuantities([process('blend')],basis)[0];
    expect(calculateProcessLaborHours(row,row.units,95)).toBeCloseTo(basis.baseGrams/(833.333333*60),10);
  });
});
