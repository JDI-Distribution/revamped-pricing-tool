import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {InternalCostInput,InternalCostReport} from './internalCostReview';
import {PRELIMINARY_COST_LABEL,type InternalWorkbookContext} from './generateInternalCostWorkbook';

const text=(value:unknown)=>String(value??'').replace(/[\t\v\f\u00a0\u2000-\u200b\u202f\u205f\u3000]/g,' ').replace(/ +/g,' ').trim();
const qty=(value:number|null|undefined)=>value==null||!Number.isFinite(value)?'Not recorded':value.toLocaleString('en-US',{maximumFractionDigits:8});
const money=(value:number|null|undefined,digits=2)=>value==null||!Number.isFinite(value)?'Pending':value.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:digits,maximumFractionDigits:digits===2?2:8});
const status=(value?:string)=>value||'Not reviewed';
const percent=(value:number|undefined)=>value===undefined?'Not recorded':`${qty(value*100)}%`;

/** One consolidated snapshot of the same review object shown in the UI and Excel export. */
export function buildInternalCostPdf(report:InternalCostReport,input:InternalCostInput,context:InternalWorkbookContext){
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
  const left=14,width=269,bottom=194,stamp=context.exportedAt||new Date();let y=34;
  const label=report.preliminary?PRELIMINARY_COST_LABEL:'INTERNAL COST REVIEW - NOT A CUSTOMER QUOTE';
  const nextSection=(title:string,newPage=true)=>{if(newPage)doc.addPage();y=34;doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(26,35,49);doc.text(title,left,y);y+=8;};
  const paragraph=(value:string)=>{doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(65,72,85);for(const line of doc.splitTextToSize(text(value),width)){if(y>bottom-5){doc.addPage();y=34;}doc.text(line,left,y);y+=4.5;}y+=3;};
  const table=(head:string[],body:string[][],widths?:number[])=>{
    autoTable(doc,{startY:y,margin:{left,right:14,top:34,bottom:17},head:[head],body,
      styles:{font:'helvetica',fontSize:8,cellPadding:2.3,overflow:'linebreak',valign:'top',halign:'left',lineWidth:0.1,lineColor:[225,229,235]},
      headStyles:{fillColor:[36,50,71],textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[245,247,250]},
      columnStyles:widths?Object.fromEntries(widths.map((cellWidth,i)=>[i,{cellWidth}])):undefined,
      rowPageBreak:'avoid',showHead:'everyPage'});
    y=(doc as jsPDF&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY+7;
  };
  nextSection('Project cost summary',false);
  paragraph(`${context.project} | ${context.customer} | SKU: ${context.sku||'Not entered'}`);
  paragraph('Calculated snapshot for internal review. Pending amounts are unknown, not confirmed zero. Exporting does not save, change quote approval, or send anything to CRM.');
  const perUnit=report.finishedUnits>0?report.knownCost/report.finishedUnits:null;
  table(['Project / quantity','Value','Cost summary','Value'],[
    ['Quote approval status',context.approvalStatus,'UI calculated project cost',money(report.uiCost)],
    ['Finished-unit quantity',qty(report.finishedUnits),'Known-cost subtotal',money(report.knownCost)],
    ['Fill weight',`${qty(Number(input.form.unitWeight))} ${input.form.unitWeightUnit||'g'} (${qty(report.fillGrams)} g/unit)`,'Known cost / finished unit',money(perUnit,4)],
    ['Case pack',context.casePack?`${qty(context.casePack)} finished units/case`:'Not configured','Known cost / case',context.casePack&&perUnit!==null?money(perUnit*context.casePack,4):'Not configured'],
    ['Pending costs / inputs',String(report.unresolved.length+report.review.items.filter(r=>r.status==='Pending').length),'Known cost / net gram',money(report.fillGrams>0&&perUnit!==null?perUnit/report.fillGrams:null,4)],
    ['Costs not reviewed',String(report.unreviewed.length),'UI cost excluded from internal subtotal',money(report.uiCost-report.knownCost)],
    ['Exported at (UTC)',stamp.toISOString(),'Itemization minus UI cost (must reconcile)',money(report.reconciliationDelta,4)],
  ],[55,79,75,60]);
  paragraph(`Configuration: ${context.configuration||'Not recorded'}`);
  paragraph('Whole procurement counts are rounded up; fractional equivalent quantities remain the basis used by the current UI for costs and labor. This export adds no procurement-rounding cost. Monetary totals retain calculation precision; displayed currency is rounded.');
  table(['Commercial reference - separate from cost','Value','Meaning'],[
    ['UI selling figure',money(context.sellingFigure),`${context.sellingSource}. This is not approval of a customer price.`],
    ['UI gross margin',context.sellingFigure>0?percent((context.sellingFigure-report.uiCost)/context.sellingFigure):'Not available','Uses original UI cost, not the internal known-cost subtotal. Quote approval is recorded separately above.'],
  ],[85,45,139]);

  nextSection('Complete cost breakdown');
  paragraph('Known-cost contributions include recorded numeric amounts unless explicitly Pending or excluded from the UI. Not reviewed and Estimated amounts remain provisional.');
  table(['Cost item','Quantity / UOM','Rate / basis','UI cost','Review status','Known-cost contribution','Source / calculation'],report.lines.map(line=>[
    `${line.category}\n${text(line.item)}`,
    `${qty(line.quantity)} ${line.uom}${line.wholeQty!==null?`\nWhole procurement: ${qty(line.wholeQty)}`:''}`,
    `${line.rate===null?'No separate rate':money(line.rate,4)}\n${line.rateUom}`,
    money(line.amount),
    `${status(line.status)}${line.amount===null?'\nAmount missing':''}`,
    line.contribution===null?(line.status==='Pending'||line.uiIncluded&&line.amount===null?'Pending - excluded':'Reference / excluded'):money(line.contribution),
    text(line.source),
  ]),[48,38,33,24,27,34,65]);

  nextSection('Production and post-production calculation details');
  paragraph('These process costs are already included in the cost breakdown; do not add them again. Post-production costs use the UI labor total allocated by sequential time share. Staffing is shown as recorded, without adding a new labor multiplier.');
  const processes=report.lines.filter(line=>line.operators!==undefined);
  if(!processes.length)paragraph('No production or post-production processes are recorded. This does not confirm that labor is unnecessary or zero.');
  else table(['Process','Equivalent quantity / throughput','Staffing / rates','Assumptions / charged hours','UI cost / treatment'],processes.map(line=>[
    `${line.category}\n${text(line.item)}`,
    `${qty(line.quantity)} ${line.uom}\nThroughput: ${qty(line.throughput)} ${line.throughputUom||''}`,
    `Operators: ${qty(line.operators)}\nMachines: ${qty(line.machines)}\nLabor: ${money(line.laborRate,4)}/hour`,
    `Efficiency allowance: ${percent(line.efficiency)}\nWaste: ${percent(line.waste)}\nCharged labor hours: ${qty(line.laborHours)}\nHours = itemized UI cost / labor rate.`,
    `${money(line.amount)}\n${status(line.status)}\nContribution: ${line.contribution===null?'Excluded / pending':money(line.contribution)}`,
  ]),[49,58,43,79,40]);

  nextSection('Assumptions and pending inputs');
  paragraph('Status is recorded explicitly. An existing numeric zero remains Not reviewed until someone confirms it. Pending source amounts remain visible for reference and do not contribute to the internal subtotal. Edit the register in the app or Excel worksheet and re-export; the PDF is a read-only snapshot.');
  table(['Cost / tracking item','Status','Owner','Expected completion','Explanation / source'],[
    ...report.lines.map(line=>[text(line.item),`${status(line.status)}${line.amount===null?' - amount missing':''}`,text(line.owner)||'Not assigned',line.expectedCompletion||'Not recorded',text(line.explanation?`${line.explanation}\n${line.source}`:line.source)]),
    ...report.review.items.map(item=>[text(item.item)||'Unnamed tracking item',status(item.status),text(item.owner)||'Not assigned',item.expectedCompletion||'Not recorded',text(item.explanation)||'No explanation recorded; tracking item adds no calculator charge.']),
  ],[61,32,31,32,113]);
  if(context.projectNotes.trim()){if(y>bottom-15){doc.addPage();y=34;}paragraph('Project notes');paragraph(context.projectNotes);}
  if(report.review.notes.trim()){if(y>bottom-15){doc.addPage();y=34;}paragraph('Internal review notes');paragraph(report.review.notes);}
  const pages=doc.getNumberOfPages();
  for(let page=1;page<=pages;page++){
    doc.setPage(page);doc.setFillColor(250,242,232);doc.rect(left,10,width,12,'F');doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(143,55,25);doc.text(label,left+3,17.5);
    doc.setDrawColor(215,220,227);doc.line(left,198,left+width,198);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(90,97,108);
    doc.text(text(context.project).slice(0,125),left,203);doc.text(`INTERNAL | ${page} / ${pages}`,left+width,203,{align:'right'});
  }
  doc.setProperties({title:`${context.project} - Internal cost review`,subject:'Consolidated internal cost worksheet; not a customer quote',creator:'JDI Pricing'});
  return doc;
}

export function downloadInternalCostPdf(report:InternalCostReport,input:InternalCostInput,context:InternalWorkbookContext){
  buildInternalCostPdf(report,input,context).save(`${(context.project||'Project').replace(/[\\/:*?"<>|]/g,'_')}_INTERNAL_COST_REVIEW.pdf`);
}
