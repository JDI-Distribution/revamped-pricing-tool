import {bulkLaborExplanation} from "./bulkPricing";
import {bulkUomView,bulkTierViews} from "./bulkUom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { resolveBrand } from "./brands";
import { bulkCostStatus, bulkPackageName, type BulkWorksheet } from "./bulkPricing";
import {bulkPackagingLevels,bulkPackagingWeights,bulkPackagingCounts} from "./bulkPackaging";
import { bulkPdfErrors, bulkPdfRows, type BulkPdfSelection, type BulkExportMode } from "./bulkPdfSelection";

const money = (value: number, digits = 2) => !Number.isFinite(value) ? "Pending" : value.toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits,
});
// Spreadsheet tabs expand during PDF drawing after AutoTable measures the text.
// Normalize horizontal whitespace before wrapping, without changing saved source notes.
const tableText=(value:string)=>value.replace(/[\t\v\f\u00a0\u2000-\u200b\u202f\u205f\u3000]/g," ").split(/\r\n|\r|\n/).map(line=>line.replace(/ +/g," ").trim()).join("\n");
const rateMoney=(value:number)=>Number.isFinite(value)?value.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:4,maximumFractionDigits:8}):"Pending";
export async function buildBulkPricingPdf(worksheet: BulkWorksheet, selection: BulkPdfSelection, mode: BulkExportMode = "customer") {
  const errors = bulkPdfErrors(worksheet, selection, mode);
  if (errors.length) throw new Error(errors.join("\n"));
  const rows = bulkPdfRows(worksheet, selection);
  const unit=worksheet.displayUom||"lb";
  const brand = resolveBrand(worksheet.brandId);
  const logos = { jdi: "logo_jdi.png", brewglitter: "logo_brewglitter.png", bakell: "logo_bakell.png", pfg: "logo_pfg.png" };
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const left = 14, width = 182;
  const date = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const skuCount = worksheet.lines.filter(line => rows.some(row => row.line.id === line.id)).length;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${logos[brand.id]}`);
    if (!response.ok) throw new Error("Logo unavailable");
    const bytes = new Uint8Array(await response.arrayBuffer());
    const image = doc.getImageProperties(bytes);
    const scale = Math.min(48 / image.width, 15 / image.height);
    const logoWidth = image.width * scale, logoHeight = image.height * scale;
    doc.addImage(bytes, "PNG", left, 13, logoWidth, logoHeight, undefined, "FAST");
  } catch {
    doc.setFont("helvetica", "bold");doc.setFontSize(15);doc.setTextColor(30, 30, 33);
    doc.text(brand.label, left, 22);
  }
  doc.setFont("helvetica", "bold");doc.setFontSize(10);doc.setTextColor(40, 40, 45);
  doc.text(brand.label, left + width, 15, { align: "right" });
  doc.setFont("helvetica", "normal");doc.setFontSize(8);doc.setTextColor(100, 100, 110);
  [brand.address1, brand.address2, brand.phone, brand.email].forEach((text,index)=>doc.text(text, left + width, 20 + index * 4, {align:"right"}));
  doc.text(`Date issued: ${date}`, left + width, 40, { align: "right" });
  const accent = [1, 3, 5].map(offset=>parseInt(brand.accent.slice(offset,offset+2),16)) as [number,number,number];
  doc.setDrawColor(...accent);doc.setLineWidth(0.6);doc.line(left, 44, left + width, 44);
  doc.setFont("helvetica", "bold");doc.setFontSize(19);doc.setTextColor(24, 24, 27);
  doc.text(mode === "preliminary" ? "INTERNAL WORKSHEET" : "Bulk pricing", left, 55);
  let y = 62;
  const textBlock = (text: string, size = 10, color = 80) => {
    doc.setFont("helvetica", "normal");doc.setFontSize(size);doc.setTextColor(color, color, color);
    const lines = doc.splitTextToSize(text, width);
    for (const line of lines) {
      if (y > 267) {doc.addPage();y = 18;}
      doc.text(line, left, y);y += size * 0.45;
    }
    y += 2;
  };
  textBlock(worksheet.title || "Bulk pricing worksheet", 11, 45);
  if (mode === "preliminary") {
    textBlock("INTERNAL WORKSHEET. Pending amounts are unknown, not zero. Incomplete costs are shown as a known-cost subtotal; this is not a complete price basis.", 9);
    if (worksheet.notes.trim()) textBlock(`Internal notes: ${worksheet.notes}`,8);
  }
  if(worksheet.customer.trim())textBlock(`Customer: ${worksheet.customer}`);
  if(worksheet.contact.trim())textBlock(`Contact: ${worksheet.contact}`);
  textBlock(`${skuCount} SKU${skuCount===1?"":"s"} / ${rows.length} quantity tier${rows.length===1?"":"s"}`,8);
  textBlock("Each quantity and rate shows its selected UOM. Container counts round up; net product sold is unchanged.",8);
  textBlock("Quantity tiers are alternatives, not cumulative orders. Totals use unrounded prices; currency rounds only at output.",8);
  const qty=(n:number)=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:8}):"Pending";
  const afterTable=()=>{y=(doc as jsPDF & {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+7;};
  const tableStyles={fontSize:8,cellPadding:2.5,overflow:"linebreak" as const,lineWidth:0.1,lineColor:[228,228,231] as [number,number,number]};
  for(const line of [...new Map(rows.map(r=>[r.line.id,r.line])).values()]) {
    const view=bulkUomView(line,line.uoms?.minimum||unit),weightView=bulkUomView(line,line.uoms?.packagingWeight||"lb"),weightUnit=weightView.label;
    const selected=rows.filter(r=>r.line.id===line.id),format=selected[0].result.format,name=bulkPackageName(line);
    if(!view.valid)textBlock(`INCOMPLETE UOM conversion: define packaging net fill for ${unit}. Known money totals remain unchanged.`,9);
    textBlock(`${line.product.sku} / ${line.product.name||line.product.sku}`,11,35);
    textBlock(`Order minimum: ${qty(view.quantity(Number(line.product.moq)))} ${view.label}.${format?` Packaging: ${name}; ${qty(weightView.quantity(Number(format.pounds)))} ${weightUnit}/${name}; increments of ${format.incrementPackages} ${name}.`:" By weight."}`,8);
    if(format?.structure){const levels=bulkPackagingLevels(format),weights=bulkPackagingWeights(levels);textBlock(`Packaging structure: ${levels.map((l,i)=>`${l.name} (${i>0?`${l.units} x ${levels[i-1].name}; `:""}${qty(weightView.quantity(weights[i]))} net ${weightUnit})`).join(" > ")}`,8);}
    if(selected.some(r=>r.result.estimated))textBlock("Estimated cost inputs are used in this pricing.",8);
    autoTable(doc,{startY:y,margin:{left,right:left,top:16,bottom:22},head:[["Quantity / UOM",...(format?[`${name} count`]:[]),"Selling price / UOM",...(format?[`Sell / ${name}`]:[]),"Selling total"]],
      body:selected.map(({tier,result:r})=>{const v=bulkTierViews(line,tier,unit);return [`${qty(v.quantity.displayQuantity(r.quantity))} ${v.quantity.label}`,...(format?[qty(r.packages)]:[]),`${money(v.sell.sellingRate(r),4)} / ${v.sell.rateUnit}`,...(format?[money(r.sellPerPackage)]:[]),money(r.revenue)];}),
      styles:tableStyles,headStyles:{fillColor:accent},rowPageBreak:"avoid",showHead:"everyPage"});afterTable();
    if(mode!=="preliminary")continue;
    for(const {tier,result:r} of selected){
      const v=bulkTierViews(line,tier,unit),view=bulkUomView(line,line.uoms?.detailQuantity||unit),costView=bulkUomView(line,line.uoms?.detailRate||unit);
      if(y>205){doc.addPage();y=18;}
      textBlock(`Cost breakdown and calculation details`,10,35);
      textBlock(`Quantity UOM: ${view.label}. Cost rate UOM: ${costView.rateUnit}.`,8);
      textBlock(`Cost breakdown: ${qty(view.displayQuantity(r.quantity))} ${view.label}${format?` / ${qty(r.packages)} ${name}`:""}. ${r.incomplete?"INCOMPLETE - KNOWN-COST SUBTOTAL":"Complete cost inputs"}.`,9,40);
      if(view.unit!==costView.unit)textBlock(`Quantity conversion: ${qty(view.displayQuantity(r.quantity))} ${view.label} = ${qty(costView.quantity(r.quantity))} ${costView.label} for weight-based cost calculations.`,8);
      if(!view.valid||!costView.valid)textBlock("INCOMPLETE UOM conversion: define the selected packaging weights. Known money totals remain unchanged.",8);
      if(r.partialPackage)textBlock(`The final ${name} is partially filled. Counts round up without increasing product sold; per-container economics use the whole count.`,8);
      if(r.warnings.length)textBlock(`Packaging planning: ${r.warnings.join(" ")}`,8);
      if(format?.structure){const counts=bulkPackagingCounts(format,r.quantity);textBlock(`Required containers: ${bulkPackagingLevels(format).map((l,i)=>`${qty(counts[i])} ${l.name}`).join("; ")}. Counts are structural, not additional cost entries.`,8);}
      const costRows=[[
        "Base landed product cost",`${qty(costView.displayQuantity(r.quantity))} ${costView.label} x ${r.landedPending?"Pending":rateMoney(costView.unit==="packages"?(r.landedTotal??NaN)/r.packages:costView.rate(Number(r.landedCost)))} / ${costView.rateUnit}`,r.landedTotal===null?"Pending":money(r.landedTotal),r.landedPending?"Pending":bulkCostStatus(line.product.costStatus),[r.landedCostOverride?"Quantity-tier rate":"SKU default rate",line.product.costNote].filter(Boolean).join("; ")
      ],...r.chargeDetails.map(d=>{
        const weightBased=d.charge.basis==="per_lb"&&!d.charge.labor,cv=costView;
        const count=weightBased?cv.displayQuantity(d.count):d.count;
        const rate=weightBased?cv.unit==="packages"?(d.total??NaN)/count:cv.rate(Number(d.charge.amount)):Number(d.charge.amount);
        const basis=d.charge.basis==="fixed"?"once for this quantity":weightBased?cv.rateUnit:d.charge.basis==="per_package"?name:d.charge.basis==="per_filled_unit"?"individual unit":"custom-weight item";
        const multiplier=Number(d.charge.unitsPerItem??"1");
        let calculation=d.charge.basis==="fixed"?`1 x ${d.pending?"Pending":rateMoney(rate)} (fixed cost for this quantity)`:
          `${qty(count)} ${weightBased?cv.label:"charged units"} x ${d.pending?"Pending":rateMoney(rate)} / ${weightBased?cv.rateUnit:"charged unit"}`;
        if(!weightBased&&d.charge.basis!=="fixed"){
          calculation+=`\n${qty(d.items)} ${basis} x ${qty(multiplier)} charges each; item count rounds up.`;
          if(d.charge.basis==="per_unit")calculation+=` Net weight per item: ${qty(cv.quantity(Number(d.charge.unitWeightLb)))} ${cv.label}.`;
        }
        if(d.charge.labor)calculation=`${qty(d.count)} operator-hours x ${d.pending?'Pending':rateMoney(Number(d.charge.amount))} / operator-hour\n${bulkLaborExplanation(d.charge,line)}`;
        if(d.charge.enabled===false)calculation="Excluded from calculations; saved settings retained.";
        return [d.charge.description||"Additional charge",calculation,d.charge.enabled===false?"Excluded":d.total===null?"Pending":money(d.total),d.charge.enabled===false?"Excluded":d.pending?"Pending":d.error||bulkCostStatus(d.charge.status),d.charge.note||""];
      })];
      autoTable(doc,{startY:y,margin:{left,right:left,top:16,bottom:22},head:[["Cost","Charged quantity / rate","Amount","Status","Source / note"]],body:costRows.map(row=>row.map(tableText)),styles:{...tableStyles,fontSize:7.5,font:"helvetica",fontStyle:"normal",halign:"left",valign:"top"},headStyles:{fillColor:accent,fontStyle:"bold"},pageBreak:"avoid",columnStyles:{0:{cellWidth:35},1:{cellWidth:42},2:{cellWidth:25},3:{cellWidth:24},4:{cellWidth:56,halign:"left",valign:"top",cellPadding:{left:2.5,right:3.5,top:2.5,bottom:2.5}}},rowPageBreak:"avoid",showHead:"everyPage"});afterTable();
      const totalsRows=[
        ["Base landed product cost",r.landedTotal===null?"Pending":money(r.landedTotal)],
        [r.incomplete?"Included additional known costs":"Included additional costs",money(r.charges)],
        [r.incomplete?"Known-cost subtotal":"Total included cost",money(r.knownCostSubtotal)],
        [r.incomplete?`Known cost / ${costView.rateUnit}`:`Effective cost / ${costView.rateUnit}`,rateMoney(costView.unit==="packages"?r.costPerPackage:costView.rate(r.costPerLb))],
        ...(format?[[`${r.incomplete?"Known cost":"Cost"} / ${name}`,money(r.costPerPackage)]]:[]),
        ["Selling total",money(r.revenue)],
        [`Selling price / ${v.sell.rateUnit}`,rateMoney(v.sell.sellingRate(r))],
        ["Gross margin",Number.isFinite(r.margin)?`${qty(r.margin)}%`:"Pending costs or price"],
        ["Margin dollars",money(r.profit)],
      ];
      autoTable(doc,{startY:y,margin:{left,right:left,top:16,bottom:22},head:[["Economics","Calculated value"]],body:totalsRows,styles:{...tableStyles,fontSize:7.5,cellPadding:1.5},headStyles:{fillColor:accent},columnStyles:{0:{cellWidth:112},1:{cellWidth:70}},rowPageBreak:"avoid",showHead:"everyPage"});afterTable();
      textBlock(tier.pricingMode==="price"?"Selling price held. Selling total = held selling rate x its equivalent product quantity. Gross margin = (selling total - total included cost) / selling total x 100.":"Gross margin held. Selling total = total included cost / (1 - gross margin / 100). Margin dollars = selling total - total included cost.",8);
      if(!r.incomplete&&Number.isFinite(r.revenue)&&Number.isFinite(r.margin)){
        textBlock(tier.pricingMode==="price"?`Selling calculation: ${qty(v.sell.unit==="packages"?r.packages:v.sell.quantity(r.quantity))} ${v.sell.label} x ${rateMoney(v.sell.sellingRate(r))} / ${v.sell.rateUnit} = ${money(r.revenue)}.`:`Selling calculation: ${money(r.totalCost)} / (1 - ${qty(r.margin)} / 100) = ${money(r.revenue)}.`,8);
        if(r.revenue>0)textBlock(`Gross margin calculation: (${money(r.revenue)} - ${money(r.totalCost)}) / ${money(r.revenue)} x 100 = ${qty(r.margin)}%. Margin dollars: ${money(r.profit)}.`,8);
        else textBlock(`Realized gross margin is undefined when selling total is zero. Margin dollars: ${money(r.profit)}.`,8);
      }
      if(r.pendingCosts.length)textBlock(`Pending costs: ${r.pendingCosts.join(", ")}. Missing amounts are not confirmed zero.`,8);
      if(r.errors.length)textBlock(`Input issues: ${view.errors(r.errors).join(" ")}`,8);
    }
  }
  if(mode==="preliminary")textBlock("Additional charges must exclude costs already included in landed cost. Fixed cost for this quantity applies once to each tier. Selling total = included total cost / (1 - gross margin / 100). Gross margin is not markup.",8);
  const pages=doc.getNumberOfPages();
  for(let page=1;page<=pages;page++){
    doc.setPage(page);doc.setDrawColor(220,220,225);doc.setLineWidth(0.2);doc.line(left,278,left+width,278);
    doc.setFont("helvetica","normal");doc.setFontSize(7);doc.setTextColor(110,110,120);
    doc.text(`${mode==="preliminary"?"INTERNAL | ":""}${brand.label} | ${brand.email} | USD`,left,284);
    doc.text(`Page ${page} of ${pages}`,left+width,284,{align:"right"});
  }
  const filename=`${(worksheet.title||"Bulk pricing").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_")}_${mode==="preliminary"?"INTERNAL_WORKSHEET":"quantity_tiers"}.pdf`;
  return {doc,filename,rows};
}
