import { it } from 'vitest';
import fs from 'node:fs';
import { computeDetailSections, computeColumnOutputs } from '../app/src/lib/calculations';
import { packagingLevelsToColumns, packagingOperationalQuantities } from '../app/src/lib/packagingLevelsCompat';
import { calculateProjectProcessCosts, buildProjectCostRows } from '../app/src/lib/projectCostRows';
import { buildLeadTimeSchedule } from '../app/src/lib/leadTime';
import { calculateBulkTier } from '../app/src/lib/bulkPricing';
it('audits saved quote snapshots through current engines',()=>{
const records=JSON.parse(fs.readFileSync(process.env.QUOTE_AUDIT_INPUT || '../output/quote-audit/original-quotes.json','utf8'));
const reports=records.map((r:any)=>{
const s=r.quote_data;if(s.bulkWorksheet){const line=s.bulkWorksheet.lines[0];return {id:r.ROWID,bulk:line.tiers.map((t:any)=>calculateBulkTier(line,t))};}
const levels=s.packagingLevels,processes=s.coPackingProcesses,form=s.formData;
const base=packagingLevelsToColumns(levels,0,0,0);
const qtys=packagingOperationalQuantities(levels,base.map(c=>+c.units),[+form.materialOverage,...processes.map((p:any)=>p.overageRate)]);
const cols=base.map((c,i)=>({...c,units:String(qtys[i].baseUnits)}));
s.columns=cols;
const calc=computeDetailSections(cols,s.moqRows,form,levels,levels[0].cpoRequiredQty);
const pc=calculateProjectProcessCosts(processes,+form.unitWeight);
const project=buildProjectCostRows({formData:form,summaryRows:calc.summaryRows,summaryTableRows:calc.summaryTableRows,packagingLevels:levels,processes,processRows:pc.rows,processCostTotals:pc.totals,additionalFees:s.additionalFees,notRequired:{}});
const labor=levels.map((l:any,i:number)=>computeColumnOutputs(l.fillRatePerMin,l.efficiencyBuffer,l.wageRate,l.numStaff,l.hrsPerShift,l.workingDays,l.packagingWeightG,qtys[i].baseUnits,l.overageRate,l.costPerUnit,0,l.labelApplyRate,0));
return {id:r.ROWID,name:r.quote_name,quantity:levels[0].cpoRequiredQty,processes:pc,packagingLabor:labor,summary:calc.summaryRows,summaryTable:calc.summaryTableRows,project,schedule:buildLeadTimeSchedule({formData:form,processes,summaryTableRows:calc.summaryTableRows})};
});if(process.env.QUOTE_AUDIT_INPUT)fs.writeFileSync(process.env.QUOTE_AUDIT_INPUT,JSON.stringify(records,null,2));fs.writeFileSync(process.env.QUOTE_AUDIT_OUTPUT || '../output/quote-audit/engine-results.json',JSON.stringify(reports,null,2));
});
