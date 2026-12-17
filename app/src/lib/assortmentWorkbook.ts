import type ExcelJS from 'exceljs';
import type {AssortmentResult} from './rawMaterialAssortment';
/** Internal only. Values come from the same pure allocation result used by the UI. */
export function addAssortmentWorksheet(wb:ExcelJS.Workbook,result:AssortmentResult){
 const sheet=wb.addWorksheet('Raw material assortment');
 sheet.columns=[{width:22},{width:34},...Array.from({length:11},()=>({width:23}))];
 sheet.addRow(['INTERNAL — RAW MATERIAL COST REVIEW — NOT A CUSTOMER QUOTE']);
 sheet.addRow([result.complete?'Complete material inputs':'INCOMPLETE — KNOWN MATERIAL COST SUBTOTAL',result.errors.join('\n')]);
 sheet.addRow(['Allocation basis',result.allocationBasis]);
 sheet.addRow(['Assortment count',result.count,'Child units / assortment',result.childUnits,'Net g / assortment',result.netGrams]);
 sheet.addRow(['Weighted $/g',result.effectiveRate,'Material $/assortment',result.materialCost,'Known order material cost',result.knownCost]);
 sheet.addRow(['Explicit MOQ override $/g',result.rateOverride]);
 sheet.addRow(['SKU','Material','Pieces / assortment','Weight / piece','Weight UOM','Landed price','Price UOM','Cost status','Net g / assortment','Required order g','Order cost','Issues','Cost / assortment']);
 for(const {row,grams,requiredGrams,orderCost,issues,extendedCost} of result.rows)sheet.addRow([row.sku,row.name,Number(row.pieces)||null,row.netWeight.trim()?Number(row.netWeight):null,row.weightUnit,row.price.trim()&&Number.isFinite(Number(row.price))?Number(row.price):null,`$/${row.priceUnit}`,row.status||'Not reviewed',grams,requiredGrams,orderCost,issues.join('; '),extendedCost]);
 sheet.eachRow((row,i)=>{row.eachCell(cell=>{cell.alignment={vertical:'top',wrapText:true};if(typeof cell.value==='number')cell.numFmt='#,##0.########';});if(i===1||i===7)row.font={bold:true};});
 return sheet;
}

