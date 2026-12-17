import {assortmentActive, standardAssortment} from "./rawMaterialAssortment";
import {addAssortmentWorksheet} from "./assortmentWorkbook";
import ExcelJS from 'exceljs';
import type {InternalCostReport,InternalCostInput} from './internalCostReview';

export const PRELIMINARY_COST_LABEL='INTERNAL — PRELIMINARY COST REVIEW — NOT A CUSTOMER QUOTE';
export interface InternalWorkbookContext {project:string;customer:string;sku:string;configuration:string;approvalStatus:string;projectNotes:string;casePack:number|null;sellingFigure:number;sellingSource:string;exportedAt?:Date}
const money='$'+'#,##0.00;[Red]($#,##0.00);$0.00';
const precise='$'+'#,##0.00000000;[Red]($#,##0.00000000);$0.00000000';
const number='#,##0.########';
const status=(s?:string)=>s||'Not reviewed';

/** Exports the review object already displayed by the UI; SUM/IF formulas only expose inclusion and reconciliation. */
export function buildInternalCostWorkbook(report:InternalCostReport,input:InternalCostInput,context:InternalWorkbookContext) {
  const wb=new ExcelJS.Workbook();const stamp=context.exportedAt||new Date();wb.creator='JDI Pricing';wb.created=stamp;wb.modified=stamp;wb.calcProperties.fullCalcOnLoad=true;
  const label=report.preliminary?PRELIMINARY_COST_LABEL:'INTERNAL COST REVIEW — NOT A CUSTOMER QUOTE';
  function sheet(name:string,widths:number[]){const ws=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:5,xSplit:name==='Cost breakdown'?2:0,showGridLines:false}]});ws.columns=widths.map(width=>({width}));ws.mergeCells(2,1,2,widths.length);ws.getCell('A2').value=label;ws.getCell('A2').font={name:'Arial',size:12,bold:true,color:{argb:'FF9C2F24'}};ws.getRow(2).height=36;ws.getCell('A2').alignment={wrapText:true,vertical:'middle'};ws.getCell('A3').value=context.project;ws.getRow(3).height=24;ws.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:5'};ws.headerFooter.oddFooter='Internal cost review | &P of &N';return ws;}
  const summary=sheet('Summary',[43,35,35,38]);
  const costs=sheet('Cost breakdown',[24,43,19,21,20,20,24,22,20,18,24,24,20,72,32]);
  const processes=sheet('Process details',[22,43,24,18,18,20,24,20,18,18,22,22,60]);
  const assumptions=sheet('Assumptions',[48,20,27,24,85,33]);
  const headers=(ws:ExcelJS.Worksheet,values:string[])=>{const row=ws.getRow(5);row.values=values;row.height=34;row.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF243247'}};c.font={name:'Arial',size:10,bold:true,color:{argb:'FFFFFFFF'}};c.alignment={wrapText:true,vertical:'middle'};});};
  headers(summary,['Project cost review','Value','Units / meaning','Notes']);
  headers(costs,['Category','Cost item','Whole material quantity','Equivalent calculated quantity','Quantity UOM','Rate / assumption','Rate UOM','UI-calculated cost','Review status','Used in UI total','Known-cost contribution','Owner','Expected completion','Explanation / source','Cost ID']);
  headers(processes,['Department','Process','Equivalent quantity','Operators','Machines','Throughput','Throughput UOM','Labor rate / hour','Efficiency allowance','Waste allowance','Charged labor hours','UI process cost','Calculation source']);
  headers(assumptions,['Cost / register item','Status','Owner','Expected completion','Explanation / source','Stable ID']);
  const date=(value?:string)=>value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T12:00:00'):value||null;
  const validation={type:'list' as const,allowBlank:true,formulae:['"Not reviewed,Estimated,Confirmed,Pending"'],showErrorMessage:true,errorTitle:'Choose a review status',error:'Choose Not reviewed, Estimated, Confirmed or Pending.'};
  const costStart=6;
  report.lines.forEach((line,i)=>{
    const r=costStart+i;assumptions.addRow([line.item,status(line.status),line.owner||'',date(line.expectedCompletion),line.explanation||line.source,line.id]);
    assumptions.getCell(`B${r}`).dataValidation=validation;
    const excelIncluded=line.uiIncluded&&!line.referenceOnly;
    const contribution={formula:`IF(AND(J${r}="Yes",I${r}<>"Pending",ISNUMBER(H${r})),H${r},"")`,result:line.contribution===null?'':line.contribution};
    costs.addRow([line.category,line.item,line.wholeQty,line.quantity,line.uom,line.rate,line.rateUom,line.amount,
      {formula:`'Assumptions'!B${r}`,result:status(line.status)},excelIncluded?'Yes':'No',contribution,
      {formula:`IF('Assumptions'!C${r}="","",'Assumptions'!C${r})`,result:line.owner||''},
      {formula:`IF('Assumptions'!D${r}="","",'Assumptions'!D${r})`,result:line.expectedCompletion?(Date.parse(line.expectedCompletion+'T12:00:00Z')/86400000+25569):''},
      line.explanation?`${line.explanation}\n${line.source}`:line.source,line.id]);
    if(line.amount===null)costs.getCell(`N${r}`).value=String(costs.getCell(`N${r}`).value||'')+' Missing amount: unresolved, not confirmed zero.';
    if(line.operators!==undefined)processes.addRow([line.category,line.item,line.quantity,line.operators,line.machines,line.throughput,line.throughputUom,line.laborRate,line.efficiency,line.waste,line.laborHours,line.uiAmount,line.source]);
  });
  const last=Math.max(6,costStart+report.lines.length-1),totalRow=last+2;
  costs.getCell(`J${totalRow}`).value='Known-cost subtotal';costs.getCell(`K${totalRow}`).value={formula:`SUM(K6:K${last})`,result:report.knownCost};
  const metrics:[string,ExcelJS.CellValue,string?,string?][]=[
    ['Project',context.project],['Customer',context.customer],['SKU',context.sku||'Not entered'],['Quote approval status',context.approvalStatus,'Snapshot only','Export does not change approval or send anything to CRM.'],
    ['Configuration',context.configuration],['Fill weight',Number(input.form.unitWeight)||0,input.form.unitWeightUnit||'g'],['Normalized fill weight',report.fillGrams,'g / finished unit'],
    ['Finished-unit quantity',report.finishedUnits,'finished units'],['Case pack',context.casePack,'finished units / case','Blank means not configured; no case pack is assumed.'],
    ['Export timestamp',stamp,'UTC timestamp',stamp.toISOString()],
    ['UI calculated project cost',report.uiCost,'USD','Original UI cost, before internal-review Pending exclusions.'],
    ['Known-cost subtotal',{formula:`'Cost breakdown'!K${totalRow}`,result:report.knownCost},'USD','Pending/missing amounts are excluded. Unreviewed numeric zeros remain unreviewed.'],
    ['Cost / finished unit',report.finishedUnits>0?report.knownCost/report.finishedUnits:null,'USD / unit'],
    ['Cost / case',report.finishedUnits>0&&context.casePack?report.knownCost/report.finishedUnits*context.casePack:null,'USD / case'],
    ['Cost / net gram',report.finishedUnits*report.fillGrams>0?report.knownCost/(report.finishedUnits*report.fillGrams):null,'USD / g'],
    ['Excluded Pending cost amounts',report.uiCost-report.knownCost,'USD','Known amounts marked Pending are retained as source inputs but excluded here. Unknown amounts have no invented value.'],
    ['Cost detail reconciliation',report.reconciliationDelta,'USD','UI cost minus/plus itemization delta; must be zero within calculation precision.'],
    ['Commercial reference (separate)',context.sellingFigure,'USD',context.sellingSource+'; this figure is not approval of a customer price.'],
    ['Commercial reference margin',context.sellingFigure>0?(context.sellingFigure-report.uiCost)/context.sellingFigure:null,'Fraction','Uses the original UI cost, not the internal known-cost subtotal.'],
    ['Pending cost/input count',report.unresolved.length+report.review.items.filter(x=>x.status==='Pending').length],['Not-reviewed cost count',report.unreviewed.length],
  ];
  metrics.forEach(row=>summary.addRow(row));
  const summaryKnownRow=6+metrics.findIndex(x=>x[0]==='Known-cost subtotal');
  const perUnit=6+metrics.findIndex(x=>x[0]==='Cost / finished unit'),perCase=perUnit+1,perGram=perUnit+2;
  summary.getCell(`B${perUnit}`).value={formula:`IF(B13>0,B${summaryKnownRow}/B13,"")`,result:report.finishedUnits>0?report.knownCost/report.finishedUnits:''};
  summary.getCell(`B${perCase}`).value={formula:`IF(AND(B13>0,ISNUMBER(B14),B14>0),B${summaryKnownRow}/B13*B14,"")`,result:report.finishedUnits>0&&context.casePack?report.knownCost/report.finishedUnits*context.casePack:''};
  summary.getCell(`B${perGram}`).value={formula:`IF(B13*B12>0,B${summaryKnownRow}/(B13*B12),"")`,result:report.finishedUnits*report.fillGrams>0?report.knownCost/(report.finishedUnits*report.fillGrams):''};
  summary.getCell('B21').value={formula:'B16-B17',result:report.uiCost-report.knownCost};
  summary.addRow(['Procurement vs costing','','','Whole component counts are rounded up for purchasing. Current UI costs and labor use their calculated equivalent quantities. No extra rounding cost is introduced by export.']);
  summary.addRow(['How to update','','','This is a calculated snapshot. Edit tracking fields in Assumptions. Update pricing inputs in the app and re-export; the workbook does not rebuild the pricing engine.']);
  summary.addRow(['Quantity controls','Whole material','Equivalent priced/labor','Unit']);
  report.lines.filter(row=>row.wholeQty!==null).forEach(row=>summary.addRow([row.item,row.wholeQty,row.quantity,row.uom]));
  const registerStart=assumptions.rowCount+1;
  for(const item of report.review.items){const row=assumptions.addRow([item.item,status(item.status),item.owner||'',date(item.expectedCompletion),item.explanation||'',item.id]);row.getCell(2).dataValidation=validation;}
  for(let i=0;i<10;i++){const row=assumptions.addRow(['','','','','','']);row.getCell(2).dataValidation=validation;}
  const registerEnd=assumptions.rowCount;
  assumptions.addRow(['Project notes','','','',context.projectNotes,'']);assumptions.addRow(['Internal review notes','','','',report.review.notes,'']);
  assumptions.addRow(['Tracking register instructions','','','','Edit status, owner, completion date and explanations here. Added rows do not create new calculator charges. Record unpriced costs in the app or as Pending tracking items.','']);
  const preliminaryFormula=`IF(OR(Summary!B9<>"Approved",COUNTIFS('Cost breakdown'!J6:J${last},"Yes",Assumptions!B6:B${last},"<>Confirmed")>0,COUNTIFS(Assumptions!B6:B${registerEnd},"Pending")>0,COUNTIFS(Assumptions!B6:B${registerEnd},"Estimated")>0,COUNTIFS('Cost breakdown'!J6:J${last},"Yes",'Cost breakdown'!H6:H${last},"")>0,COUNTIFS(Assumptions!A${registerStart}:A${registerEnd},"<>",Assumptions!B${registerStart}:B${registerEnd},"<>Confirmed")>0,ABS(Summary!B22)>0.005),"${PRELIMINARY_COST_LABEL}","INTERNAL COST REVIEW \u2014 NOT A CUSTOMER QUOTE")`;
  for(const ws of wb.worksheets)ws.getCell('A2').value={formula:preliminaryFormula,result:label};
  for(const ws of wb.worksheets){ws.eachRow((row,index)=>{if(index<5)return;row.height=Math.min(150,Math.max(index===5?34:32,...(Array.isArray(row.values)?row.values.map(v=>typeof v==='string'?Math.ceil(v.length/55)*14:22):[32])));row.eachCell({includeEmpty:true},cell=>{if(cell.value==='')cell.value=null;if(index!==5){cell.font={name:'Arial',size:10,color:{argb:ws.name==='Assumptions'&&Number(cell.col)<=5?'FF1D4ED8':'FF202B3C'}};cell.alignment={vertical:'top',wrapText:true};if(index%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF4F6F9'}};}cell.border={bottom:{style:'hair',color:{argb:'FFE2E6EC'}}};});});ws.autoFilter={from:{row:5,column:1},to:{row:Math.max(6,ws.rowCount),column:ws.columnCount}};}
  [3,4].forEach(c=>costs.getColumn(c).numFmt=number);costs.getColumn(6).numFmt=precise;[8,11].forEach(c=>costs.getColumn(c).numFmt=money);costs.getColumn(13).numFmt='mm/dd/yyyy';
  [3,6,11].forEach(c=>processes.getColumn(c).numFmt=number);processes.getColumn(8).numFmt=precise;[9,10].forEach(c=>processes.getColumn(c).numFmt='0.00%');processes.getColumn(12).numFmt=money;assumptions.getColumn(4).numFmt='mm/dd/yyyy';
  summary.getCell('B15').numFmt='yyyy-mm-dd hh:mm:ss';for(let row=16;row<=24;row++)summary.getCell(`B${row}`).numFmt=row===24?'0.00%':row>=18&&row<=20?precise:money;
  assumptions.addConditionalFormatting({ref:`B6:B${assumptions.rowCount}`,rules:[{type:'containsText',operator:'containsText',text:'Pending',priority:1,style:{fill:{type:'pattern',pattern:'solid',fgColor:{argb:'FFFFE1DA'}},font:{color:{argb:'FF9C2F24'},bold:true}}}]});
  if((input.form.rawMaterialProvider||'customer')!=='customer'&&assortmentActive(input.form.rawMaterialAssortment))addAssortmentWorksheet(wb,standardAssortment(input.form,input.levels,input.rawGrams));
  return wb;
}

export async function downloadInternalCostWorkbook(report:InternalCostReport,input:InternalCostInput,context:InternalWorkbookContext){
  const wb=buildInternalCostWorkbook(report,input,context),buffer=await wb.xlsx.writeBuffer();const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${(context.project||'Project').replace(/[\\/:*?"<>|]/g,'_')}_INTERNAL_COST_REVIEW.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
