/* ─────────────────────────────────────────────────────────────────
   SPEC SHEET MODAL — v7
   Changes from v6:
   1. Custom fields per section — every section (except Approval locked fields)
      gets "+ Add Field" / ✕ remove rows. Stored in sp.customFields[sectionId].
      Rendered in PDF via twoCol() appended to each section block.
   2. Custom sections — "+ Add Section" in sidebar. User sets name + PDF style
      (two-column table or paragraph). Stored in customSections state array.
      Rendered in PDF after built-in sections.
   3. Both persist via onStateChange / initialState.
   4. Micro & Heavy Metals already have row-level add/remove — no custom fields
      added there to avoid duplication.
   5. Approver Name field is locked (no remove button).
───────────────────────────────────────────────────────────────── */

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import pfgLogo         from "./assets/brands/PFG Pro Foods Group Logo_favicon.png";
import bakellLogo      from "./assets/brands/__Bakell_Logo_Full Color.png";
import jdiLogo         from "./assets/brands/JDI_Distribution_Logo.png";
import brewGlitterLogo from "./assets/brands/__Brew Glitter Logo with Tagline 1600x600.png";

export { SpecSheetModal };

/* ─── constants ─── */
const NF_DV={fat:78,satFat:20,chol:300,sodium:2300,carbs:275,fiber:28,addSugar:50,vitD:20,calcium:1300,iron:18,potassium:4700};

const NUTRIENT_PROFILE_FIELDS=[
  {key:"cal",label:"Cal",unit:""},{key:"fat",label:"Fat",unit:"g"},{key:"satFat",label:"Sat Fat",unit:"g"},
  {key:"transFat",label:"Trans Fat",unit:"g"},{key:"chol",label:"Chol",unit:"mg"},{key:"sodium",label:"Sodium",unit:"mg"},
  {key:"carbs",label:"Carbs",unit:"g"},{key:"fiber",label:"Fiber",unit:"g"},{key:"tSugar",label:"T. Sugar",unit:"g"},
  {key:"addSugar",label:"Add. Sugar",unit:"g"},{key:"protein",label:"Protein",unit:"g"},{key:"vitD",label:"Vit D",unit:"mcg"},
  {key:"calcium",label:"Calcium",unit:"mg"},{key:"iron",label:"Iron",unit:"mg"},{key:"potassium",label:"Potassium",unit:"mg"},
];

const BRANDS={
  pfg:        {name:"Pro Foods Group",             color:"#4CAF50",accentColor:"#2E7D32",logo:pfgLogo},
  brewglitter:{name:"Brew Glitter",    color:"#000000",accentColor:"#000000",logo:brewGlitterLogo},
  bakell:     {name:"Bakell",          color:"#B8860B",accentColor:"#8B6914",logo:bakellLogo},
  jdi:        {name:"JDI Distribution",color:"#FF5A3D",accentColor:"#D9482E",logo:jdiLogo},
  
//   custom:     {name:"Custom Brand",    color:"#1E3A7B",accentColor:"#0F2C5E",logo:null},
};

const SECTIONS=[
  {id:"productInfo",  label:"Product Information"},
  {id:"description",  label:"Product Description"},
  {id:"ingredients",  label:"Ingredients & Formulation"},
  {id:"physChem",     label:"Physical & Chemical Specs"},
  {id:"micro",        label:"Microbiological Specifications"},
  {id:"heavyMetals",  label:"Heavy Metals Specifications"},
  {id:"allergen",     label:"Allergen, Dietary & Regulatory"},
  {id:"nutrition",    label:"Nutrition Facts"},
  {id:"facility",     label:"Facility Qualifications"},
  {id:"storage",      label:"Storage & Shelf Life"},
  {id:"compliance",   label:"Statement of Compliance"},
  {id:"approval",     label:"Final Approval & Authorization"},
];

const DEFAULT_SECTIONS_ENABLED={
  productInfo:true,description:true,ingredients:true,physChem:false,
  micro:false,heavyMetals:false,allergen:true,nutrition:true,
  facility:true,storage:true,compliance:true,approval:true,
};

const POPOUT_KEY="specsheet_popout_state";

/* ─── nutrition helpers ─── */
const nfNum=v=>{const n=parseFloat(v);return Number.isFinite(n)?n:0;};
const parseServingG=value=>{
  const s=String(value||"").trim();
  const p=s.match(/\(([0-9]*\.?[0-9]+)\s*g\)/i);if(p)return nfNum(p[1]);
  const g=s.match(/([0-9]*\.?[0-9]+)\s*g\b/i);if(g)return nfNum(g[1]);
  const f=s.match(/([0-9]*\.?[0-9]+)/);return f?nfNum(f[1]):0;
};
const fmtNf=(value,unit="",digits=1)=>{
  const n=nfNum(value);
  if(unit==="%")return`${Math.round(n)}%`;
  if(unit==="")return`${Math.round(n)}`;
  if(unit==="g"||unit==="mcg"){const o=digits===0?`${Math.round(n)}`:`${Math.round(n*(10**digits))/(10**digits)}`;return`${parseFloat(o)}${unit}`;}
  return`${Math.round(n)}${unit}`;
};
const dv=(value,d)=>`${Math.max(0,Math.round((nfNum(value)/d)*100))}%`;
const blankNP=(name="")=>({name,cal:"",fat:"",satFat:"",transFat:"",chol:"",sodium:"",carbs:"",fiber:"",tSugar:"",addSugar:"",protein:"",vitD:"",calcium:"",iron:"",potassium:""});
const buildNfFields=raw=>({
  nf_calories:`${Math.round(raw.cal)}`,
  nf_totalFat:fmtNf(raw.fat,"g"),        nf_totalFatDV:dv(raw.fat,NF_DV.fat),
  nf_satFat:fmtNf(raw.satFat,"g"),       nf_satFatDV:dv(raw.satFat,NF_DV.satFat),
  nf_transFat:fmtNf(raw.transFat,"g"),
  nf_cholesterol:fmtNf(raw.chol,"mg",0), nf_cholesterolDV:dv(raw.chol,NF_DV.chol),
  nf_sodium:fmtNf(raw.sodium,"mg",0),    nf_sodiumDV:dv(raw.sodium,NF_DV.sodium),
  nf_totalCarb:fmtNf(raw.carbs,"g"),     nf_totalCarbDV:dv(raw.carbs,NF_DV.carbs),
  nf_fiber:fmtNf(raw.fiber,"g"),         nf_fiberDV:dv(raw.fiber,NF_DV.fiber),
  nf_sugars:fmtNf(raw.tSugar,"g"),
  nf_addedSugars:fmtNf(raw.addSugar,"g"),nf_addedSugarsDV:dv(raw.addSugar,NF_DV.addSugar),
  nf_protein:fmtNf(raw.protein,"g"),
  nf_vitD:fmtNf(raw.vitD,"mcg"),         nf_vitDDV:dv(raw.vitD,NF_DV.vitD),
  nf_calcium:fmtNf(raw.calcium,"mg",0),  nf_calciumDV:dv(raw.calcium,NF_DV.calcium),
  nf_iron:fmtNf(raw.iron,"mg"),          nf_ironDV:dv(raw.iron,NF_DV.iron),
  nf_potassium:fmtNf(raw.potassium,"mg",0),nf_potassiumDV:dv(raw.potassium,NF_DV.potassium),
});
const calcNutritionFromProfiles=(ings,profiles,servText)=>{
  const sG=parseServingG(servText);
  const rows=(ings||[]).filter(i=>i.name?.trim()&&nfNum(i.pct)>0);
  const tot=rows.reduce((s,r)=>s+nfNum(r.pct),0);
  if(!rows.length||tot<=0||sG<=0)return null;
  const map=new Map((profiles||[]).filter(p=>p?.name?.trim()).map(p=>[p.name.trim().toLowerCase(),p]));
  const sum=k=>rows.reduce((s,r)=>{const sh=nfNum(r.pct)/tot;const pr=map.get(r.name.trim().toLowerCase())||{};return s+sh*nfNum(pr[k]);},0);
  const keys=["cal","fat","satFat","transFat","chol","sodium","carbs","fiber","tSugar","addSugar","protein","vitD","calcium","iron","potassium"];
  const p100=Object.fromEntries(keys.map(k=>[k,sum(k)]));
  const fac=sG/100;
  const raw=Object.fromEntries(Object.entries(p100).map(([k,v])=>[k,v*fac]));
  return{sG,raw,fields:buildNfFields(raw)};
};
const buildDirectNF=sp=>{
  const raw={cal:nfNum(sp.nf_directCalories),fat:nfNum(sp.nf_directTotalFat),satFat:nfNum(sp.nf_directSatFat),transFat:nfNum(sp.nf_directTransFat),chol:nfNum(sp.nf_directCholesterol),sodium:nfNum(sp.nf_directSodium),carbs:nfNum(sp.nf_directTotalCarb),fiber:nfNum(sp.nf_directFiber),tSugar:nfNum(sp.nf_directSugars),addSugar:nfNum(sp.nf_directAddedSugars),protein:nfNum(sp.nf_directProtein),vitD:nfNum(sp.nf_directVitD),calcium:nfNum(sp.nf_directCalcium),iron:nfNum(sp.nf_directIron),potassium:nfNum(sp.nf_directPotassium)};
  return{raw,fields:buildNfFields(raw)};
};

/* ════════════════════════════════════════════════════════════════
   BUILD SPEC HTML
   Header redesign: contact info LEFT, logo RIGHT
════════════════════════════════════════════════════════════════ */
export function buildSpecHTML(brandKey,sp,ings,customBrand,_b=[],specFormat="sales",sectionsEnabled={},customFields={},customSections=[]){
  const preset=BRANDS[brandKey]||BRANDS.brewglitter;
  const B=brandKey==="custom"?{...preset,name:customBrand?.name?.trim()||"Custom Brand"}:preset;
  const en={...DEFAULT_SECTIONS_ENABLED,...sectionsEnabled};
  const color=B.color;

  const ingUpper=ings.filter(i=>i.name?.trim()).map(i=>i.name.trim().toUpperCase()).join(", ");
  const ingFinal=sp.ingredientsOverride?.trim()?.toUpperCase()||ingUpper||"—";

  const logoHTML=(brandKey==="custom"&&customBrand?.logo)
    ?`<img src="${customBrand.logo}" style="max-width:200px;max-height:80px;width:auto;height:auto;object-fit:contain;display:block"/>`
    :B.logo
      ?`<img src="${B.logo}" style="max-width:200px;max-height:80px;width:auto;height:auto;object-fit:contain;display:block"/>`
      :`<div style="font-size:20px;font-weight:900;color:${color};text-align:right">${B.name}</div>`;

  const bInfo={
    pfg:        {website:"www.profoodsgroup.com", address:"Redlands, CA 92373", phone:"(877) 355-0695", email:"sales@profoodsgroup.com"},
    bakell:     {website:"www.bakell.com",         address:"Redlands, CA 92373", phone:"(800) 292-2137", email:"sales@bakell.com"},
    jdi:        {website:"www.jdidistribution.com",address:"Redlands, CA 92373", phone:"(877) 355-0695", email:"sales@jdidistribution.com"},
    brewglitter:{website:"www.brewglitter.com",    address:"Loma Linda, CA 92373",phone:"(877) 316-5913", email:"sales@brewglitter.com"},
    custom:     {},
  }[brandKey]||{};

  /* ── Header: left = contact block, right = logo ── */
  const contactHTML=`
    <div style="display:flex;flex-direction:column;gap:3px">
      <div style="font-size:12px;font-weight:700;color:#111827">${B.name}</div>
      ${bInfo.website?`<a href="https://${bInfo.website}" style="font-size:11px;color:#2563EB;text-decoration:underline">${bInfo.website}</a>`:""}
      ${bInfo.address?`<div style="font-size:11px;color:#374151">${bInfo.address}</div>`:""}
      ${bInfo.phone?`<div style="font-size:11px;color:#374151">${bInfo.phone}</div>`:""}
      ${bInfo.email?`<a href="mailto:${bInfo.email}" style="font-size:11px;color:#2563EB;text-decoration:underline">${bInfo.email}</a>`:""}
    </div>`;

  const hdr=title=>`<div style="background:${color};color:#fff;font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:1px;padding:8px 14px;margin:18px 0 8px;border-radius:2px">${title}</div>`;

  const twoCol=rows=>`<table style="width:100%;border-collapse:collapse">${rows.map(([l,v])=>`<tr><td style="font-weight:700;font-size:10.5px;color:#1a1a1a;padding:8px 12px;border:1px solid #D1D5DB;width:190px;background:#F9FAFB;white-space:nowrap;vertical-align:top">${l}</td><td style="font-size:10.5px;color:#1a1a1a;padding:8px 12px;border:1px solid #D1D5DB;line-height:1.6">${v||"—"}</td></tr>`).join("")}</table>`;

  const threeCol=(headers,rows)=>`<table style="width:100%;border-collapse:collapse"><tr>${headers.map(h=>`<th style="font-weight:700;font-size:10.5px;color:#1a1a1a;padding:8px 12px;border:1px solid #D1D5DB;background:#F9FAFB;text-align:left">${h}</th>`).join("")}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td style="font-size:10.5px;padding:8px 12px;border:1px solid #D1D5DB;line-height:1.5">${c||"—"}</td>`).join("")}</tr>`).join("")}</table>`;

  const f=sp._nfFields||{};
  const nfHTML=`<div style="border:2.5px solid #111;padding:6px 8px 8px;width:100%;background:#fff;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif">
    <div style="font-size:34px;font-weight:900;line-height:1;border-bottom:1px solid #111;padding-bottom:2px;margin-bottom:3px">Nutrition Facts</div>
    <div style="font-size:13px;line-height:1.2;border-bottom:8px solid #111;padding-bottom:4px;margin-bottom:4px">${sp.nf_servings||"—"} servings per container<br><span style="font-size:20px;font-weight:800">Serving size</span> ${sp.nf_servingSize||"—"}</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:4px solid #111;padding-bottom:2px;margin-bottom:3px"><div style="font-size:13px;font-weight:700;line-height:1.1">Amount per serving<br><span style="font-size:26px;font-weight:900">Calories</span></div><div style="font-size:36px;font-weight:900">${f.nf_calories||"0"}</div></div>
    <div style="font-size:12px;text-align:right;border-bottom:1px solid #999;padding-bottom:2px;margin-bottom:1px;font-weight:700">% Daily Value*</div>
    ${[[`<b>Total Fat</b> ${f.nf_totalFat||"0g"}`,`<b>${f.nf_totalFatDV||"0%"}</b>`,""],
       [`Saturated Fat ${f.nf_satFat||"0g"}`,`<b>${f.nf_satFatDV||"0%"}</b>`,"ind"],
       [`<i>Trans</i> Fat ${f.nf_transFat||"0g"}`,"","ind"],
       [`<b>Cholesterol</b> ${f.nf_cholesterol||"0mg"}`,`<b>${f.nf_cholesterolDV||"0%"}</b>`,""],
       [`<b>Sodium</b> ${f.nf_sodium||"0mg"}`,`<b>${f.nf_sodiumDV||"0%"}</b>`,""],
       [`<b>Total Carbohydrate</b> ${f.nf_totalCarb||"0g"}`,`<b>${f.nf_totalCarbDV||"0%"}</b>`,""],
       [`Dietary Fiber ${f.nf_fiber||"0g"}`,`<b>${f.nf_fiberDV||"0%"}</b>`,"ind"],
       [`Total Sugars ${f.nf_sugars||"0g"}`,"","ind"],
       [`Includes ${f.nf_addedSugars||"0g"} Added Sugars`,`<b>${f.nf_addedSugarsDV||"0%"}</b>`,"ind2"],
    ].map(([left,right,cls])=>`<div style="display:flex;justify-content:space-between;font-size:12px;line-height:1.2;padding:1.5px 0 1.5px ${cls==="ind"?"14px":cls==="ind2"?"28px":"0"};border-bottom:1px solid #999"><span>${left}</span><span>${right}</span></div>`).join("")}
    <div style="display:flex;justify-content:space-between;font-size:12px;padding:1.5px 0;border-bottom:4px solid #111"><span><b>Protein</b> ${f.nf_protein||"0g"}</span><span></span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;border-top:8px solid #111;padding-top:2px;column-gap:6px">
      ${[["Vitamin D",f.nf_vitD||"0mcg",f.nf_vitDDV||"0%"],["Calcium",f.nf_calcium||"0mg",f.nf_calciumDV||"0%"],["Iron",f.nf_iron||"0mg",f.nf_ironDV||"0%"],["Potassium",f.nf_potassium||"0mg",f.nf_potassiumDV||"0%"]].map(([n,v,d2])=>`<div style="font-size:11px;padding:1px 0;border-bottom:1px solid #999">${n} ${v}<span style="float:right;font-weight:800">${d2}</span></div>`).join("")}
    </div>
    <div style="font-size:9px;border-top:1px solid #111;margin-top:3px;padding-top:3px;line-height:1.3">* The % Daily Value tells you how much a nutrient in a serving contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.</div>
  </div>`;

  const imgHTML=sp.imageDataUrl
    ?`<img src="${sp.imageDataUrl}" style="width:160px;height:160px;object-fit:cover;border-radius:6px;border:1px solid #D1D5DB;display:block"/>`
    :`<div style="width:160px;height:160px;background:#F3F4F6;border:2px dashed #D1D5DB;border-radius:6px;display:flex;align-items:center;justify-content:center;color:#9CA3AF;font-size:10px;text-align:center">No Image</div>`;

  const compliance=sp.complianceText?.trim()||"The ingredients used in this product are food-grade and permitted for use in food products sold in both the United States and Canada. They are considered Generally Recognized as Safe (GRAS) in the United States, or approved under the Canadian Food and Drug Regulations and the Safe Food for Canadians Regulations, when used in accordance with good manufacturing practices.";

  /* helper: append custom fields for a section as extra twoCol rows */
  const cfRows=(sectionId)=>{
    const rows=(customFields[sectionId]||[]).filter(f=>f.label?.trim());
    return rows.length?twoCol(rows.map(f=>[f.label,f.value||""])):"";
  };

  const css=`*{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;color:#1a1a1a;background:#fff;-webkit-font-smoothing:antialiased}.page{width:100%;padding:.5in .55in .4in;background:#fff}@media print{@page{margin:0;size:letter}html,body{background:#fff}.page{padding:.45in .5in .35in}}`;

  const secs=[];

  /* ── Redesigned header: contact LEFT, logo RIGHT, divider below ── */
  secs.push(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;margin-bottom:16px;border-bottom:2px solid ${color}">
      <div style="display:flex;flex-direction:column;gap:2px">
        ${contactHTML}
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px">
        ${logoHTML}
        
      </div>
    </div>
    <div style="margin-bottom:18px">
      <div style="font-size:26px;font-weight:700;color:#111827;line-height:1.2;text-transform:uppercase;letter-spacing:1px;text-align:center">${specFormat==="pre-sales"?"Pre-Sales Product Specification":"Product Specification"} Sheet</div>
      <div style="width:100%;height:2px;background:${color};margin-top:18px;border-radius:2px"></div>
    </div>
  `);

  if(en.productInfo){secs.push(hdr("Product Information"));secs.push(`<div style="display:grid;grid-template-columns:1fr 170px;gap:16px">${twoCol([["Product Name",sp.productName],["Product ID / SKU",sp.productId],["Product Type / Category",sp.productCategory],["Country of Origin",sp.countryOfOrigin]])}${imgHTML}</div>`);secs.push(cfRows("productInfo"));}
  if(en.description){secs.push(hdr("Product Description"));secs.push(twoCol([["Description",sp.appearance],["Physical Form",sp.physicalForm],["Color",sp.color],["Taste",sp.taste],["Odor",sp.odor]]));secs.push(cfRows("description"));}
  if(en.ingredients){secs.push(hdr("Ingredients & Formulation"));secs.push(twoCol([["Ingredients",ingFinal]]));secs.push(cfRows("ingredients"));}
  if(en.physChem){secs.push(hdr("Physical & Chemical Specifications"));const pr=(sp.physChemRows||[]).filter(r=>r.param||r.value);secs.push(twoCol(pr.length?pr.map(r=>[r.param,r.value]):[["Moisture Content",sp.moistureContent],["Water Activity (Aw)",sp.waterActivity],["pH (10% solution)",sp.pH],["Particle Size",sp.particleSize],["Bulk Density",sp.bulkDensity]]));secs.push(cfRows("physChem"));}
  if(en.micro){const br=(sp.batchRows||[]).filter(r=>r.test);secs.push(hdr("Microbiological Specifications"));secs.push(threeCol(["Parameter","Method","Upper Limit","Results"],br.length?br.map(r=>[r.test,r.method,r.upperLimit,r.results]):[["Total Plate Count","USP61","< 1,000 cfu/g","Conforms"],["Yeast / Mold","USP61","< 100 cfu/g","Conforms"],["Coliforms","USP62","< 10 cfu/g","Conforms"],["E. Coli","USP62","< 10 cfu/g","Conforms"],["Staphylococcus aureus","USP62","Absent","Conforms"],["Salmonella","USP62","Absent","Conforms"]]));}
  if(en.heavyMetals){const hr=(sp.heavyMetalRows||[]).filter(r=>r.param);secs.push(hdr("Heavy Metals Specifications"));secs.push(threeCol(["Parameter","Method","Upper Limit"],hr.length?hr.map(r=>[r.param,r.method,r.limit]):[["Arsenic (As)","AOAC 2015.01","≤ 3 ppm"],["Lead (Pb)","AOAC 2015.01","≤ 4 ppm"],["Cadmium (Cd)","AOAC 2015.01","≤ 2 ppm"],["Mercury (Hg)","AOAC 2015.01","≤ 1 ppm"]]));}
  if(en.allergen){secs.push(hdr("Allergen, Dietary & Regulatory Status"));secs.push(twoCol([["Allergen Status",sp.allergen],["Gluten Status",sp.gluten],["GMO Status",sp.gmo],["Vegan / Vegetarian",sp.vegan],["Kosher Status",sp.kosher],["Halal Status",sp.halal]]));secs.push(cfRows("allergen"));}
  if(en.nutrition){secs.push(hdr("Nutrition Facts"));secs.push(`<div style="display:flex;flex-direction:column;gap:16px;padding:4px 0 8px">${nfHTML}<div><div style="font-size:10px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Ingredient List</div><div style="font-size:10.5px;line-height:1.6;color:#1a1a1a"><b>INGREDIENTS:</b> ${ingFinal}</div>${sp.nf_showIngredientCanada?`<div style="font-size:10px;color:#6B7280;margin-top:8px"><b>Canada / Ingrédients:</b> ${ingFinal}</div>`:""}</div></div>`);secs.push(cfRows("nutrition"));}
  if(en.facility){secs.push(hdr("Facility Qualifications & Compliance"));secs.push(twoCol([["FDA Registration",sp.fdaRegistration||"Certified"],["GMP Certification",sp.gmpCertification||"Certified"],["HACCP Certification",sp.haccpCertification||"Certified"],["SQF Certifications",sp.sqfCertification],["FSMA Compliance",sp.fsmaCompliance]]));secs.push(cfRows("facility"));}
  if(en.storage){secs.push(hdr("Storage & Shelf Life"));secs.push(twoCol([["Storage",sp.storage||"Store in a tightly sealed container, away from direct sunlight, moisture, heat, and freezing temperatures."],["Shelf Life",sp.shelfLife||"Minimum 12–18 months from manufacture date under proper storage conditions."],["Lot Code Format",sp.lotCodeFormat||"YYMMDD (Year, Month, Day of Manufacture)"]]));secs.push(cfRows("storage"));}

  /* ── custom sections — appear before Statement of Compliance ── */
  (customSections||[]).filter(cs=>cs.label?.trim()&&sectionsEnabled[cs.id]!==false).forEach(cs=>{
    secs.push(hdr(cs.label));
    const fields=(cs.fields||[]).filter(f=>f.label?.trim());
    if(!fields.length){secs.push(`<p style="font-size:10.5px;color:#9CA3AF;font-style:italic">No fields added yet.</p>`);}
    else if(cs.style==="paragraph"){secs.push(`<div style="font-size:10.5px;line-height:1.7;color:#374151">${fields.map(f=>`<p style="margin-bottom:6px"><strong>${f.label}:</strong> ${f.value||"—"}</p>`).join("")}</div>`);}
    else{secs.push(twoCol(fields.map(f=>[f.label,f.value||""])));}
  });

  if(en.compliance){secs.push(hdr("Statement of Compliance"));secs.push(`<p style="font-size:10.5px;line-height:1.7;color:#374151;padding:0 2px">${compliance}</p>`);secs.push(cfRows("compliance"));}
  if(en.approval){secs.push(hdr("Final Approval & Authorization"));secs.push(twoCol([["Name",sp.approvalName],["Title",sp.approvalTitle],["Date",sp.approvalDate]]));secs.push(cfRows("approval"));}

  const footer=`The information contained here is the Private & Intellectual Property of ${B.name}. · Confidential`;

  return`<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>${sp.productName||"Spec Sheet"} — ${B.name}</title><style>${css}</style></head><body>
<div class="page">${secs.join("\n")}<div style="margin-top:24px;padding-top:8px;border-top:1px solid #E5E7EB;font-size:8px;color:#9CA3AF;text-align:center;font-style:italic" class="ss-footer">${footer}</div></div>
</body></html>`;
}

/* ════════════════════════════════════════════════════════════════
   MODAL CSS
════════════════════════════════════════════════════════════════ */
const MODAL_CSS=`
.ss-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:300}
.ss-modal{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:2px solid #111;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 -8px 40px rgba(0,0,0,.18);z-index:301;transition:top .2s cubic-bezier(.4,0,.2,1)}
.ss-topbar{background:var(--g800,#1F2937);padding:0 14px;height:50px;display:flex;align-items:center;gap:10px;flex-shrink:0;border-bottom:2px solid #111}
.ss-title{font-size:14px;font-weight:700;color:#F9FAFB}
.ss-sub{font-size:11px;color:#6B7280}
.ss-spacer{flex:1}
.ss-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 13px;border-radius:5px;border:none;font-family:'IBM Plex Sans',sans-serif;font-size:12px;font-weight:600;cursor:pointer;transition:all .15s;white-space:nowrap}
.ss-btn-green{background:#15803D;color:#fff}.ss-btn-green:hover{background:#166534}
.ss-btn-blue{background:#2563EB;color:#fff}.ss-btn-blue:hover{background:#1D4ED8}
.ss-btn-ghost{background:rgba(255,255,255,.08);color:#D1D5DB;border:1px solid rgba(255,255,255,.14)}.ss-btn-ghost:hover{background:rgba(255,255,255,.16);color:#fff}
.ss-btn-icon{width:32px;height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:5px;border:none;cursor:pointer;transition:all .15s;background:rgba(255,255,255,.08);color:#D1D5DB}.ss-btn-icon:hover{background:rgba(255,255,255,.18);color:#fff}

/* ── preview header bar (now holds brand + format + actions) ── */
.ss-preview-hdr{padding:7px 12px;background:var(--g50,#F8F9FA);border-bottom:1px solid var(--g200,#E9ECEF);display:flex;align-items:center;gap:8px;flex-shrink:0;flex-wrap:wrap}
.ss-preview-lbl{font-size:10px;font-weight:700;color:var(--g600,#4B5563);text-transform:uppercase;letter-spacing:.8px;margin-right:4px;white-space:nowrap}
.ss-brand-btn{padding:3px 8px;border-radius:5px;font-size:11px;font-weight:600;cursor:pointer;border:2px solid transparent;background:var(--g100,#F1F3F5);color:var(--g600,#4B5563);transition:all .12s;font-family:'IBM Plex Sans',sans-serif;display:flex;align-items:center;gap:5px;height:30px}
.ss-brand-logo{height:18px;width:auto;object-fit:contain;display:block}
.ss-brand-sep{width:1px;height:18px;background:var(--g300,#DEE2E6);margin:0 2px;flex-shrink:0}
.ss-toggle{display:inline-flex;align-items:center;gap:2px;padding:3px;background:var(--g200,#E9ECEF);border-radius:999px;flex-shrink:0}
.ss-toggle button{padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:none;background:transparent;color:var(--g500,#6B7280);font-family:'IBM Plex Sans',sans-serif;transition:all .12s}
.ss-toggle button.active{background:#2563EB;color:#fff}

/* ── three-pane resizable body ── */
.ss-body{display:flex;flex:1;min-height:0;overflow:hidden;position:relative}

/* Resize handle — always visible, grabbable */
.ss-resize-handle{width:5px;flex-shrink:0;cursor:col-resize;background:var(--g200,#E9ECEF);position:relative;z-index:10;transition:background .1s}
.ss-resize-handle:hover,.ss-resize-handle.dragging{background:#2563EB}
.ss-resize-handle::after{content:'';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:3px;height:32px;border-radius:2px;background:rgba(0,0,0,.15)}

.ss-sections{flex-shrink:0;background:var(--g100,#F1F3F5);border-right:none;display:flex;flex-direction:column;overflow:hidden;min-width:140px;max-width:360px}
.ss-sections-hdr{padding:10px 12px 6px;font-size:9px;font-weight:800;color:var(--g500,#6B7280);text-transform:uppercase;letter-spacing:1.2px;border-bottom:1px solid var(--g200,#E9ECEF);flex-shrink:0}
.ss-sections-list{flex:1;overflow-y:auto;padding:6px 8px}
.ss-sections-list::-webkit-scrollbar{width:3px}
.ss-sections-list::-webkit-scrollbar-thumb{background:var(--g300,#DEE2E6)}
.ss-section-row{display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:5px;cursor:pointer;transition:background .1s;border:1px solid transparent;margin-bottom:1px}
.ss-section-row:hover{background:var(--g200,#E9ECEF)}
.ss-section-row.active{background:#EFF6FF;border-color:#BFDBFE}
.ss-check{width:16px;height:16px;border-radius:3px;border:1.5px solid var(--g300,#DEE2E6);flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all .12s;background:#fff}
.ss-check.on{background:#2563EB;border-color:#2563EB}
.ss-check.on::after{content:'';width:8px;height:5px;border-left:1.5px solid #fff;border-bottom:1.5px solid #fff;transform:rotate(-45deg) translate(1px,-1px);display:block}
.ss-section-icon{font-size:13px;flex-shrink:0}
.ss-section-label{font-size:12px;color:var(--g700,#374151);flex:1;line-height:1.2}
.ss-section-row.active .ss-section-label{color:#1D4ED8;font-weight:600}
.ss-sections-foot{padding:8px 12px;border-top:1px solid var(--g200,#E9ECEF);font-size:10px;color:var(--g500,#6B7280);line-height:1.55}

.ss-form{flex-shrink:0;overflow-y:auto;padding:18px 20px;background:#fff;border-right:none;min-width:260px;max-width:600px}
.ss-form::-webkit-scrollbar{width:4px}
.ss-form::-webkit-scrollbar-thumb{background:var(--g300,#DEE2E6);border-radius:2px}

/* Preview pane: flex:none with explicit width controlled by state */
.ss-preview{flex-shrink:0;display:flex;flex-direction:column;background:var(--g100,#F1F3F5);overflow:hidden;min-width:0}

.ss-section-title{font-size:11px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:.8px;margin-bottom:14px;padding-bottom:8px;border-bottom:2px solid var(--g200,#E9ECEF);display:flex;align-items:center;gap:6px}
.ss-field{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}
.ss-label{font-size:10px;font-weight:700;color:var(--g600,#4B5563);text-transform:uppercase;letter-spacing:.6px}
.ss-input{background:#FFFBEB;border:1.5px solid #FCD34D;border-radius:4px;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:13px;padding:7px 9px;outline:none;width:100%;transition:border-color .12s;box-sizing:border-box}
.ss-input:focus{border-color:#D97706;box-shadow:0 0 0 3px rgba(217,119,6,.12)}
.ss-input::placeholder{color:#D9CBB4}
.ss-textarea{background:#FFFBEB;border:1.5px solid #FCD34D;border-radius:4px;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:13px;padding:7px 9px;outline:none;width:100%;resize:vertical;transition:border-color .12s;box-sizing:border-box}
.ss-textarea:focus{border-color:#D97706;box-shadow:0 0 0 3px rgba(217,119,6,.12)}
.ss-disabled-warn{background:#FFFBEB;border:1px solid #FCD34D;border-radius:6px;padding:8px 12px;margin-bottom:14px;font-size:11px;color:#92400E;display:flex;align-items:center;gap:7px}
.ss-error-banner{background:#FEF2F2;border:1px solid #FECACA;border-radius:6px;padding:10px 14px;margin-bottom:14px;font-size:12px;color:#DC2626;display:flex;align-items:center;gap:8px;animation:shake .3s ease}
@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
.nf-profile-table{overflow-x:auto;border-radius:5px;border:1px solid var(--g200,#E9ECEF)}
.nf-profile-table table{border-collapse:separate;border-spacing:0;font-size:11px;width:max-content;min-width:100%}
.nf-profile-table th{background:var(--g50,#F8F9FA);color:var(--g600,#4B5563);font-size:10px;font-weight:700;padding:6px 8px;text-align:right;white-space:nowrap;position:sticky;top:0;border-bottom:1px solid var(--g200,#E9ECEF)}
.nf-profile-table th.sticky-left{position:sticky;left:0;z-index:2;text-align:left;background:var(--g50,#F8F9FA)}
.nf-profile-table td{padding:5px 6px;border-top:1px solid var(--g100,#F1F3F5);background:#fff}
.nf-profile-table td.sticky-left{position:sticky;left:0;z-index:1;font-weight:600;color:#111827;min-width:180px;background:#fff}
.nf-profile-table input[type=number]{width:72px;background:#FFFBEB;border:1.5px solid #FCD34D;border-radius:3px;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:11px;padding:4px 5px;outline:none;text-align:right}
.nf-profile-table input[type=number]:focus{border-color:#D97706}
.ss-inline-table{width:100%;border-collapse:collapse;font-size:11px}
.ss-inline-table th{background:var(--g50,#F8F9FA);color:var(--g600,#4B5563);font-size:10px;font-weight:700;padding:7px 10px;text-align:left;border-bottom:1px solid var(--g200,#E9ECEF)}
.ss-inline-table td{padding:4px 6px;border-top:1px solid var(--g100,#F1F3F5)}
.ss-table-wrap{border:1px solid var(--g200,#E9ECEF);border-radius:5px;overflow:hidden}
.ss-mode-toggle{display:inline-flex;align-items:center;gap:2px;padding:3px;background:var(--g200,#E9ECEF);border-radius:6px;margin-bottom:12px}
.ss-mode-toggle button{padding:5px 14px;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;border:none;background:transparent;color:var(--g500,#6B7280);font-family:'IBM Plex Sans',sans-serif;transition:all .12s}
.ss-mode-toggle button.active{background:#2563EB;color:#fff}
.ss-popout-banner{background:#EFF6FF;border-bottom:1px solid #BFDBFE;padding:7px 14px;font-size:11px;color:#1D4ED8;display:flex;align-items:center;gap:8px;flex-shrink:0}
.ss-autofill-badge{display:inline-flex;align-items:center;gap:4px;font-size:9px;color:#15803D;background:#DCFCE7;border:1px solid #86EFAC;border-radius:3px;padding:1px 6px;margin-left:6px;font-weight:600;vertical-align:middle}
/* save flash */
.ss-save-flash{background:#DCFCE7;color:#15803D;border-color:#86EFAC}
/* custom fields */
.ss-custom-fields{margin-top:18px;padding-top:14px;border-top:2px dashed var(--g200,#E9ECEF)}
.ss-custom-field-row{display:flex;gap:8px;align-items:flex-start;margin-bottom:10px;background:var(--g50,#F8F9FA);border:1px solid var(--g200,#E9ECEF);border-radius:5px;padding:8px 10px}
.ss-custom-field-row .ss-input{font-size:11px;padding:5px 7px}
.ss-custom-field-row .ss-textarea{font-size:11px;padding:5px 7px;resize:vertical}
.ss-add-field-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:5px;border:1.5px dashed var(--g300,#DEE2E6);background:transparent;color:var(--g500,#6B7280);font-size:11px;font-weight:600;cursor:pointer;font-family:'IBM Plex Sans',sans-serif;transition:all .12s;margin-top:4px}
.ss-add-field-btn:hover{border-color:#2563EB;color:#2563EB;background:#EFF6FF}
/* add section dialog */
.ss-add-section-wrap{padding:8px 8px 10px;border-top:1px solid var(--g200,#E9ECEF);flex-shrink:0}
.ss-add-section-form{background:#EFF6FF;border:1px solid #BFDBFE;border-radius:6px;padding:10px;display:flex;flex-direction:column;gap:7px}
.ss-add-section-form input{background:#fff;border:1.5px solid #BFDBFE;border-radius:4px;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:12px;padding:5px 8px;outline:none;width:100%}
.ss-add-section-form input:focus{border-color:#2563EB}
.ss-add-section-form select{background:#fff;border:1.5px solid #BFDBFE;border-radius:4px;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:12px;padding:5px 8px;outline:none;width:100%;cursor:pointer}
.ss-custom-section-row{display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:5px;cursor:pointer;transition:background .1s;border:1px solid transparent;margin-bottom:1px;background:var(--g50,#F8F9FA)}
.ss-custom-section-row:hover{background:var(--g200,#E9ECEF)}
.ss-custom-section-row.active{background:#EFF6FF;border-color:#BFDBFE}
.ss-custom-section-badge{font-size:9px;background:#DBEAFE;color:#1D4ED8;border-radius:3px;padding:1px 5px;font-weight:700;flex-shrink:0}
.ss-del-section-btn{margin-left:auto;width:18px;height:18px;border-radius:3px;border:none;background:transparent;color:var(--g400,#9CA3AF);cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;padding:0}
.ss-del-section-btn:hover{background:#FEE2E2;color:#DC2626}
`;

/* ════════════════════════════════════════════════════════════════
   STABLE FIELD COMPONENTS — defined OUTSIDE component
════════════════════════════════════════════════════════════════ */
function FInput({label,fieldKey,value,onChange,placeholder,type="text",autoFilled}){
  return(
    <div className="ss-field">
      <label className="ss-label">
        {label}
        {autoFilled&&<span className="ss-autofill-badge">⚡ auto-filled</span>}
      </label>
      <input
        type={type}
        className="ss-input"
        value={value||""}
        onChange={e=>onChange(fieldKey,e.target.value)}
        placeholder={placeholder||""}
      />
    </div>
  );
}

function FTextarea({label,fieldKey,value,onChange,placeholder,rows=3}){
  return(
    <div className="ss-field">
      <label className="ss-label">{label}</label>
      <textarea
        className="ss-textarea"
        rows={rows}
        value={value||""}
        onChange={e=>onChange(fieldKey,e.target.value)}
        placeholder={placeholder||""}
      />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────
   CUSTOM FIELD ROWS — reusable add/remove for any section
   customFields: { [sectionId]: [{id,label,value}] }
   setCustomFields: state setter
─────────────────────────────────────────────────────────────── */
function CustomFieldRows({sectionId, customFields, setCustomFields}){
  const rows = customFields[sectionId]||[];
  const uid  = ()=>`cf_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;

  const addRow = ()=>setCustomFields(prev=>({
    ...prev,
    [sectionId]:[...(prev[sectionId]||[]),{id:uid(),label:"",value:""}]
  }));

  const removeRow = (id)=>setCustomFields(prev=>({
    ...prev,
    [sectionId]:(prev[sectionId]||[]).filter(r=>r.id!==id)
  }));

  const updateRow = (id,field,val)=>setCustomFields(prev=>({
    ...prev,
    [sectionId]:(prev[sectionId]||[]).map(r=>r.id===id?{...r,[field]:val}:r)
  }));

  return(
    <div className="ss-custom-fields">
      {rows.length>0&&(
        <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".6px",marginBottom:8}}>
          Additional Fields
        </div>
      )}
      {rows.map(row=>(
        <div key={row.id} className="ss-custom-field-row">
          <div style={{display:"flex",flexDirection:"column",gap:5,flex:1}}>
            <input
              className="ss-input"
              value={row.label||""}
              onChange={e=>updateRow(row.id,"label",e.target.value)}
              placeholder="Field label…"
              style={{fontSize:11,padding:"5px 7px"}}
            />
            <textarea
              className="ss-textarea"
              rows={2}
              value={row.value||""}
              onChange={e=>updateRow(row.id,"value",e.target.value)}
              placeholder="Field value…"
              style={{fontSize:11,padding:"5px 7px",resize:"vertical"}}
            />
          </div>
          <button
            onClick={()=>removeRow(row.id)}
            style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:4,padding:"4px 8px",cursor:"pointer",fontSize:12,flexShrink:0,alignSelf:"flex-start",marginTop:2}}
            title="Remove field"
          >✕</button>
        </div>
      ))}
      <button className="ss-add-field-btn" onClick={addRow}>+ Add Field</button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════
   DRAG-RESIZE HOOK — refs-based, no stale closure
   direction: "right" = dragging right grows pane (sections, form)
              "left"  = dragging left grows pane (preview shrinks when dragged right)
════════════════════════════════════════════════════════════════ */
function useDragResize(initialPx, minPx, maxPx){
  const [width, setWidth] = useState(initialPx);
  const widthRef  = useRef(initialPx);
  const dragging  = useRef(false);
  const startX    = useRef(0);
  const startW    = useRef(0);
  const handleRef = useRef(null);

  // keep widthRef in sync
  useEffect(()=>{ widthRef.current = width; },[width]);

  const onMouseDown = useCallback(e=>{
    e.preventDefault();
    dragging.current = true;
    startX.current   = e.clientX;
    startW.current   = widthRef.current;
    document.body.style.cursor     = "col-resize";
    document.body.style.userSelect = "none";
    handleRef.current?.classList.add("dragging");
  },[]); // no deps — uses refs only

  useEffect(()=>{
    const onMove = e=>{
      if(!dragging.current) return;
      const delta = e.clientX - startX.current;
      const next  = Math.max(minPx, Math.min(maxPx, startW.current + delta));
      widthRef.current = next;
      setWidth(next);
    };
    const onUp = ()=>{
      if(!dragging.current) return;
      dragging.current = false;
      document.body.style.cursor     = "";
      document.body.style.userSelect = "";
      handleRef.current?.classList.remove("dragging");
    };
    document.addEventListener("mousemove", onMove, {passive:true});
    document.addEventListener("mouseup",   onUp);
    return()=>{
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup",   onUp);
    };
  },[]); // mount once — refs keep values fresh

  return [width, onMouseDown, handleRef];
}

/* ════════════════════════════════════════════════════════════════
   MAIN COMPONENT
════════════════════════════════════════════════════════════════ */
function SpecSheetModal({ings,onClose,initialState,onStateChange,scenarioData}){

  const DEFAULT_BATCH=[
    {test:"Total Plate Count",method:"USP61",upperLimit:"< 1,000 cfu/g",results:"Conforms"},
    {test:"Yeast / Mold",method:"USP61",upperLimit:"< 100 cfu/g",results:"Conforms"},
    {test:"Coliforms",method:"USP62",upperLimit:"< 10 cfu/g",results:"Conforms"},
    {test:"E. Coli",method:"USP62",upperLimit:"< 10 cfu/g",results:"Conforms"},
    {test:"Staphylococcus aureus",method:"USP62",upperLimit:"Absent",results:"Conforms"},
    {test:"Salmonella",method:"USP62",upperLimit:"Absent",results:"Conforms"},
  ];
  const DEFAULT_HM=[
    {param:"Arsenic (As)",method:"AOAC 2015.01",limit:"≤ 3 ppm"},
    {param:"Lead (Pb)",method:"AOAC 2015.01",limit:"≤ 4 ppm"},
    {param:"Cadmium (Cd)",method:"AOAC 2015.01",limit:"≤ 2 ppm"},
    {param:"Mercury (Hg)",method:"AOAC 2015.01",limit:"≤ 1 ppm"},
  ];

  const [brand,           setBrand]           = useState(initialState?.brand||"brewglitter");
  const [specFormat,      setFmt]             = useState(initialState?.specFormat||"sales");
  const [activeSection,   setActiveSection]   = useState("productInfo");
  const [sectionsEnabled, setSectionsEnabled] = useState(initialState?.sectionsEnabled||{...DEFAULT_SECTIONS_ENABLED});
  const [img,             setImg]             = useState(initialState?.img||null);
  const [customBrand,     setCustomBrand]     = useState(initialState?.customBrand||{name:"",logo:null});
  const [nfInputMode,     setNfInputMode]     = useState(initialState?.nfInputMode||"profile");
  const [maximized,       setMaximized]       = useState(false);
  const [isPoppedOut,     setIsPoppedOut]     = useState(false);
  const [previewVisible,  setPreviewVisible]  = useState(true);
  const [saveLabel,       setSaveLabel]       = useState("💾 Save");
  const [printError,      setPrintError]      = useState("");
  const [nutrientProfiles,setNutrientProfiles]= useState(
    initialState?.nutrientProfiles||(ings||[]).map(i=>blankNP(i.name||""))
  );
  const [customFields,    setCustomFields]    = useState(initialState?.customFields||{});
  const [customSections,  setCustomSections]  = useState(initialState?.customSections||[]);
  const [addSectionOpen,  setAddSectionOpen]  = useState(false);
  const [newSectionName,  setNewSectionName]  = useState("");
  const [newSectionStyle, setNewSectionStyle] = useState("table");

  /* ── layout sizes ──
     Left half (sections + form): shared within 50vw
     Preview: starts at 50vw, can only shrink (min 200px)
     The resize handle between preview and form controls preview width.
     Dragging RIGHT = preview shrinks (delta is negative for preview).
  ── */
  const totalW       = typeof window!=="undefined" ? window.innerWidth : 1200;
  const halfW        = Math.floor(totalW * 0.5);

  // sections pane: resizes within the left half
  const [sectW, onSectDrag, sectHandleRef] = useDragResize(200, 140, 340);
  // form pane width = leftHalf - sectW - handle (5px), clamped
  // We don't resize form separately; it fills remaining left space.
  // preview pane: starts at halfW, can only shrink toward right (min 200px)
  // The handle is between form and preview.
  // Dragging RIGHT increases handle position → preview shrinks.
  // We track previewW; dragging the handle right = previewW decreases.
  const [previewW, setPreviewW] = useState(halfW);
  const previewWRef    = useRef(halfW);
  const pvDragging     = useRef(false);
  const pvStartX       = useRef(0);
  const pvStartW       = useRef(0);
  const pvHandleRef    = useRef(null);

  useEffect(()=>{ previewWRef.current = previewW; },[previewW]);

  const onPvMouseDown = useCallback(e=>{
    e.preventDefault();
    pvDragging.current = true;
    pvStartX.current   = e.clientX;
    pvStartW.current   = previewWRef.current;
    document.body.style.cursor     = "col-resize";
    document.body.style.userSelect = "none";
    pvHandleRef.current?.classList.add("dragging");
  },[]);

  useEffect(()=>{
    const onMove = e=>{
      if(!pvDragging.current) return;
      // dragging right (positive delta) → preview shrinks
      const delta = e.clientX - pvStartX.current;
      const next  = Math.max(200, Math.min(halfW, pvStartW.current - delta));
      previewWRef.current = next;
      setPreviewW(next);
    };
    const onUp = ()=>{
      if(!pvDragging.current) return;
      pvDragging.current = false;
      document.body.style.cursor     = "";
      document.body.style.userSelect = "";
      pvHandleRef.current?.classList.remove("dragging");
    };
    document.addEventListener("mousemove", onMove, {passive:true});
    document.addEventListener("mouseup",   onUp);
    return()=>{
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup",   onUp);
    };
  },[]); // mount once

  const [sp,setSp]=useState(()=>({
    productName:      scenarioData?.productName||"",
    productId:        scenarioData?.productId||"",
    productCategory:  scenarioData?.productCategory||"",
    countryOfOrigin:"",
    physicalForm:"",color:"",taste:"Sweet",odor:"Sweet",appearance:"",
    ingredientsOverride:"",
    storage:"Store in a tightly sealed container, away from direct sunlight, moisture, heat, and freezing temperatures.",
    shelfLife:"Minimum 12–18 months from manufacture date under proper storage conditions.",
    lotCodeFormat:"YYMMDD (Year, Month, Day of manufacture)",
    kosher:"",
    halal:"",
    vegan:"",
    allergen:"Does not contain any of the 9 Major Food Allergens as defined by FALCPA and FASTER Act 2021.",
    gluten:"Gluten Free",gmo:"Non-GMO",
    fdaRegistration:"Certified",gmpCertification:"Certified",haccpCertification:"Certified",
    sqfCertification:"",fsmaCompliance:"",complianceText:"",
    moistureContent:"",waterActivity:"",pH:"",particleSize:"",bulkDensity:"",
    approvalName:"",approvalTitle:"",approvalDate:"",approvalVersion:"1.0",
    nf_servingSize:"100 grams (100g)",nf_servings:"~113",
    nf_directCalories:"",nf_directTotalFat:"",nf_directSatFat:"",nf_directTransFat:"",
    nf_directCholesterol:"",nf_directSodium:"",nf_directTotalCarb:"",nf_directFiber:"",
    nf_directSugars:"",nf_directAddedSugars:"",nf_directProtein:"",nf_directVitD:"",
    nf_directCalcium:"",nf_directIron:"",nf_directPotassium:"",
    nf_showIngredientCanada:false,
    batchRows:DEFAULT_BATCH,heavyMetalRows:DEFAULT_HM,
    ...(initialState?.sp||{}),
  }));

  /* auto-fill from scenarioData */
  useEffect(()=>{
    if(!scenarioData)return;
    setSp(prev=>({
      ...prev,
      ...(scenarioData.productName     &&!prev._userEditedProductName    ?{productName:    scenarioData.productName}:{}),
      ...(scenarioData.productId       &&!prev._userEditedProductId      ?{productId:      scenarioData.productId}:{}),
      ...(scenarioData.productCategory &&!prev._userEditedProductCategory?{productCategory:scenarioData.productCategory}:{}),
    }));
  },[scenarioData]);

  /* sync ingredient profiles */
  useEffect(()=>{
    setNutrientProfiles(prev=>{
      const m=new Map((prev||[]).map(p=>[String(p.name||"").trim().toLowerCase(),p]));
      return(ings||[]).filter(i=>i.name?.trim()).map(i=>{
        const k=i.name.trim().toLowerCase();
        const ex=m.get(k);
        return ex?{...ex,name:i.name}:blankNP(i.name);
      });
    });
  },[ings]);

  /* propagate state to parent (auto-save on every change) */
  useEffect(()=>{
    onStateChange?.({brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections});
  },[brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,onStateChange]);

  /* stable setters */
  const set=useCallback((k,v)=>setSp(p=>({...p,[k]:v})),[]);
  const setWithFlag=useCallback((k,v)=>{
    const flagMap={productName:"_userEditedProductName",productId:"_userEditedProductId",productCategory:"_userEditedProductCategory"};
    setSp(p=>({...p,[k]:v,...(flagMap[k]?{[flagMap[k]]:true}:{})}));
  },[]);

  const calcNF=useMemo(()=>nfInputMode==="direct"
    ?buildDirectNF(sp)
    :calcNutritionFromProfiles(ings,nutrientProfiles,sp.nf_servingSize),
    [ings,nutrientProfiles,sp,nfInputMode]);

  const spWithNf=useMemo(()=>({...sp,_nfFields:calcNF?.fields||{},imageDataUrl:img}),[sp,calcNF,img]);

  const previewHTML=useMemo(()=>
    buildSpecHTML(brand,spWithNf,ings,customBrand,[],specFormat,sectionsEnabled,customFields,customSections),
    [brand,spWithNf,ings,customBrand,specFormat,sectionsEnabled,customFields,customSections]);

  const iframeRef=useRef(null);

  /* ── print: requires approver name ── */
  const doPrint=useCallback(()=>{
    if(!sp.approvalName?.trim()){
      setPrintError("Approver name is required before printing. Please fill in Final Approval & Authorization.");
      setActiveSection("approval");
      // auto-enable the section if it's off
      setSectionsEnabled(p=>p.approval?p:{...p,approval:true});
      setTimeout(()=>setPrintError(""),5000);
      return;
    }
    setPrintError("");
    const w=iframeRef.current?.contentWindow;
    if(!w)return;
    w.focus();
    setTimeout(()=>w.print(),100);
  },[sp.approvalName]);

  /* ── explicit save button ── */
  const doSave=useCallback(()=>{
    onStateChange?.({brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,_savedAt:Date.now()});
    setSaveLabel("✓ Saved");
    setTimeout(()=>setSaveLabel("💾 Save"),2000);
  },[brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,onStateChange]);

  /* ── pop-out ── */
  const doPopOut=useCallback(()=>{
    try{localStorage.setItem(POPOUT_KEY,JSON.stringify({brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,ings,timestamp:Date.now()}));}
    catch(e){alert("Could not serialize state.");return;}
    const w=window.open(window.location.href+"#specsheet-popout",`sb_${Date.now()}`,`scrollbars=yes,resizable=yes,width=${Math.floor(screen.availWidth*.72)},height=${Math.floor(screen.availHeight*.9)},left=${Math.floor(screen.availWidth*.14)},top=30`);
    if(!w){alert("Pop-up blocked.");return;}
    setIsPoppedOut(true);
    const h=e=>{
      if(e.key===POPOUT_KEY+"_sync"){try{const b=JSON.parse(e.newValue||"{}");if(b.sp)setSp(b.sp);if(b.img)setImg(b.img);if(b.nutrientProfiles)setNutrientProfiles(b.nutrientProfiles);if(b.sectionsEnabled)setSectionsEnabled(b.sectionsEnabled);if(b.brand)setBrand(b.brand);if(b.specFormat)setFmt(b.specFormat);if(b.customFields)setCustomFields(b.customFields);if(b.customSections)setCustomSections(b.customSections);}catch(_){}}
      if(e.key===POPOUT_KEY+"_closed"){setIsPoppedOut(false);window.removeEventListener("storage",h);}
    };
    window.addEventListener("storage",h);
  },[brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,ings]);

  const handleImg=useCallback(e=>{const f=e.target.files?.[0];if(!f)return;const r=new FileReader();r.onload=ev=>setImg(ev.target.result);r.readAsDataURL(f);},[]);
  const toggleSection=useCallback(id=>setSectionsEnabled(p=>({...p,[id]:!p[id]})),[]);

  const TOPBAR_H=50;

  const isAutoFilled=(k)=>{
    const map={productName:"_userEditedProductName",productId:"_userEditedProductId",productCategory:"_userEditedProductCategory"};
    return scenarioData?.[k]&&!sp[map[k]];
  };

  /* ── form renderer ── */
  const renderForm=()=>{
    switch(activeSection){
      case "productInfo":return(<>
        <div className="ss-section-title">Product Information</div>
        <FInput label="Product Name" fieldKey="productName" value={sp.productName} onChange={setWithFlag} placeholder="e.g. Chocolate Rimming Sugar" autoFilled={isAutoFilled("productName")}/>
        <FInput label="Product ID / SKU" fieldKey="productId" value={sp.productId} onChange={setWithFlag} placeholder="e.g. CRS208" autoFilled={isAutoFilled("productId")}/>
        <FInput label="Product Type / Category" fieldKey="productCategory" value={sp.productCategory} onChange={setWithFlag} placeholder="e.g. Rimming Sugar" autoFilled={isAutoFilled("productCategory")}/>
        <FInput label="Country of Origin" fieldKey="countryOfOrigin" value={sp.countryOfOrigin} onChange={set} placeholder="e.g. United States"/>
        <div className="ss-field">
          <label className="ss-label">Product Image</label>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            {img
              ?<img src={img} style={{width:72,height:72,objectFit:"cover",borderRadius:6,border:"1px solid var(--g200)"}}/>
              :<div style={{width:72,height:72,background:"var(--g100)",border:"2px dashed var(--g300)",borderRadius:6,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>📷</div>}
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <label className="ss-btn ss-btn-green" style={{cursor:"pointer"}}>{img?"Change Image":"Upload Image"}<input type="file" accept="image/*" onChange={handleImg} style={{display:"none"}}/></label>
              {img&&<button onClick={()=>setImg(null)} className="ss-btn" style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA"}}>Remove</button>}
            </div>
          </div>
        </div>
        <CustomFieldRows sectionId="productInfo" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "description":return(<>
        <div className="ss-section-title">Product Description</div>
        <FTextarea label="Description / Appearance" fieldKey="appearance" value={sp.appearance} onChange={set} placeholder="Describe the product…"/>
        <FInput label="Physical Form" fieldKey="physicalForm" value={sp.physicalForm} onChange={set} placeholder="e.g. Free-flowing granular sugar"/>
        <FInput label="Color" fieldKey="color" value={sp.color} onChange={set} placeholder="e.g. Brown"/>
        <FInput label="Taste" fieldKey="taste" value={sp.taste} onChange={set} placeholder="e.g. Sweet, chocolate"/>
        <FInput label="Odor" fieldKey="odor" value={sp.odor} onChange={set} placeholder="e.g. Sweet, chocolate"/>
        <CustomFieldRows sectionId="description" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "ingredients":return(<>
        <div className="ss-section-title">Ingredients & Formulation</div>
        <div style={{fontSize:11,color:"var(--g500)",marginBottom:8}}>Auto-filled from recipe matrix. Override below if needed.</div>
        <div style={{background:"var(--g50)",border:"1px solid var(--g200)",borderRadius:4,padding:"8px 10px",fontFamily:"'IBM Plex Mono',monospace",fontSize:12,color:"var(--g700)",marginBottom:12,lineHeight:1.6}}>
          {(ings||[]).filter(i=>i.name?.trim()).map(i=>i.name.trim().toUpperCase()).join(", ")||"No ingredients in recipe matrix"}
        </div>
        <FTextarea label="Ingredients Override (leave blank to use recipe matrix)" fieldKey="ingredientsOverride" value={sp.ingredientsOverride} onChange={set} placeholder="Override here if needed…"/>
        <CustomFieldRows sectionId="ingredients" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "physChem":return(<>
        <div className="ss-section-title">Physical & Chemical Specifications</div>
        <FInput label="Moisture Content" fieldKey="moistureContent" value={sp.moistureContent} onChange={set} placeholder="e.g. ≤ 0.5%"/>
        <FInput label="Water Activity (Aw)" fieldKey="waterActivity" value={sp.waterActivity} onChange={set} placeholder="e.g. ≤ 0.55"/>
        <FInput label="pH (10% solution)" fieldKey="pH" value={sp.pH} onChange={set} placeholder="e.g. 5.0–7.0"/>
        <FInput label="Particle Size" fieldKey="particleSize" value={sp.particleSize} onChange={set} placeholder="e.g. 20–40 mesh"/>
        <FInput label="Bulk Density" fieldKey="bulkDensity" value={sp.bulkDensity} onChange={set} placeholder="e.g. 0.70–0.85 g/mL"/>
        <CustomFieldRows sectionId="physChem" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "micro":return(<>
        <div className="ss-section-title">Microbiological Specifications</div>
        <div className="ss-table-wrap">
          <table className="ss-inline-table">
            <thead><tr>{["Test","Method","Upper Limit","Results"].map(h=><th key={h}>{h}</th>)}<th style={{width:36}}/></tr></thead>
            <tbody>{(sp.batchRows||DEFAULT_BATCH).map((row,i)=>(
              <tr key={i}>{["test","method","upperLimit","results"].map(k=>(
                <td key={k}><input className="ss-input" style={{fontSize:11,padding:"4px 6px"}} value={row[k]||""} onChange={e=>{const a=[...(sp.batchRows||DEFAULT_BATCH)];a[i]={...a[i],[k]:e.target.value};set("batchRows",a);}}/></td>
              ))}<td style={{textAlign:"center"}}><button onClick={()=>set("batchRows",(sp.batchRows||DEFAULT_BATCH).filter((_,j)=>j!==i))} style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:3,padding:"3px 7px",cursor:"pointer",fontSize:11}}>✕</button></td></tr>
            ))}</tbody>
          </table>
        </div>
        <button onClick={()=>set("batchRows",[...(sp.batchRows||DEFAULT_BATCH),{test:"",method:"",upperLimit:"",results:""}])} className="ss-btn" style={{marginTop:8,background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)"}}>+ Add Row</button>
      </>);

      case "heavyMetals":return(<>
        <div className="ss-section-title">Heavy Metals Specifications</div>
        <div className="ss-table-wrap">
          <table className="ss-inline-table">
            <thead><tr>{["Parameter","Method","Upper Limit"].map(h=><th key={h}>{h}</th>)}<th style={{width:36}}/></tr></thead>
            <tbody>{(sp.heavyMetalRows||DEFAULT_HM).map((row,i)=>(
              <tr key={i}>{["param","method","limit"].map(k=>(
                <td key={k}><input className="ss-input" style={{fontSize:11,padding:"4px 6px"}} value={row[k]||""} onChange={e=>{const a=[...(sp.heavyMetalRows||DEFAULT_HM)];a[i]={...a[i],[k]:e.target.value};set("heavyMetalRows",a);}}/></td>
              ))}<td style={{textAlign:"center"}}><button onClick={()=>set("heavyMetalRows",(sp.heavyMetalRows||DEFAULT_HM).filter((_,j)=>j!==i))} style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:3,padding:"3px 7px",cursor:"pointer",fontSize:11}}>✕</button></td></tr>
            ))}</tbody>
          </table>
        </div>
        <button onClick={()=>set("heavyMetalRows",[...(sp.heavyMetalRows||DEFAULT_HM),{param:"",method:"",limit:""}])} className="ss-btn" style={{marginTop:8,background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)"}}>+ Add Row</button>
      </>);

      case "allergen":return(<>
        <div className="ss-section-title">Allergen, Dietary & Regulatory Status</div>
        <FTextarea label="Allergen Status" fieldKey="allergen" value={sp.allergen} onChange={set} rows={2}/>
        <FInput label="Gluten Status" fieldKey="gluten" value={sp.gluten} onChange={set} placeholder="e.g. Gluten Free"/>
        <FInput label="GMO Status" fieldKey="gmo" value={sp.gmo} onChange={set} placeholder="e.g. Non-GMO"/>
        <FTextarea label="Vegan / Vegetarian" fieldKey="vegan" value={sp.vegan} onChange={set} rows={2}/>
        <FInput label="Kosher Status" fieldKey="kosher" value={sp.kosher} onChange={set}/>
        <FInput label="Halal Status" fieldKey="halal" value={sp.halal} onChange={set}/>
        <CustomFieldRows sectionId="allergen" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "nutrition":return(<>
        <div className="ss-section-title">Nutrition Facts</div>
        <div className="ss-mode-toggle">
          <button className={nfInputMode==="profile"?"active":""} onClick={()=>setNfInputMode("profile")}>Profile Table</button>
          <button className={nfInputMode==="direct"?"active":""} onClick={()=>setNfInputMode("direct")}>Direct Entry</button>
        </div>
        <FInput label="Serving Size" fieldKey="nf_servingSize" value={sp.nf_servingSize} onChange={set} placeholder="e.g. 100 grams (100g)"/>
        <FInput label="Servings Per Container" fieldKey="nf_servings" value={sp.nf_servings} onChange={set} placeholder="e.g. ~113"/>
        <label style={{display:"flex",alignItems:"center",gap:7,fontSize:12,color:"var(--g700)",cursor:"pointer",marginBottom:14}}>
          <input type="checkbox" checked={!!sp.nf_showIngredientCanada} onChange={e=>set("nf_showIngredientCanada",e.target.checked)}/>
          Include Canada / French ingredient list on label
        </label>
        {nfInputMode==="profile"?(<>
          <div style={{fontSize:11,color:"var(--g500)",marginBottom:6}}>Enter per-100g values for each ingredient</div>
          <div className="nf-profile-table" style={{maxHeight:"38vh"}}>
            <table>
              <thead><tr><th className="sticky-left" style={{minWidth:180}}>Ingredient</th><th style={{minWidth:80,textAlign:"right"}}>Formula %</th>{NUTRIENT_PROFILE_FIELDS.map(f=><th key={f.key} style={{minWidth:72}}>{f.label}{f.unit?` (${f.unit})`:""}</th>)}</tr></thead>
              <tbody>{(ings||[]).filter(i=>i.name?.trim()).map((ing,idx)=>{
                const pr=nutrientProfiles[idx]||blankNP(ing.name);
                return(<tr key={`np-${idx}`}>
                  <td className="sticky-left">{ing.name}</td>
                  <td style={{textAlign:"right",fontFamily:"monospace",fontSize:10,color:"var(--g500)"}}>{parseFloat(((parseFloat(ing.pct)||0)*100).toFixed(4))}%</td>
                  {NUTRIENT_PROFILE_FIELDS.map(f=>(
                    <td key={f.key}><input type="number" value={pr[f.key]??""} onChange={e=>setNutrientProfiles(prev=>prev.map((row,ri)=>ri===idx?{...row,name:ing.name,[f.key]:e.target.value}:row))} style={{width:70,background:"#FFFBEB",border:"1.5px solid #FCD34D",borderRadius:3,color:"#111827",fontFamily:"'IBM Plex Sans',sans-serif",fontSize:11,padding:"4px 5px",outline:"none",textAlign:"right"}}/></td>
                  ))}
                </tr>);
              })}</tbody>
            </table>
          </div>
        </>):(<>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {[["Calories","nf_directCalories"],["Total Fat (g)","nf_directTotalFat"],["Sat Fat (g)","nf_directSatFat"],["Trans Fat (g)","nf_directTransFat"],["Cholesterol (mg)","nf_directCholesterol"],["Sodium (mg)","nf_directSodium"],["Total Carb (g)","nf_directTotalCarb"],["Fiber (g)","nf_directFiber"],["Total Sugars (g)","nf_directSugars"],["Added Sugars (g)","nf_directAddedSugars"],["Protein (g)","nf_directProtein"],["Vitamin D (mcg)","nf_directVitD"],["Calcium (mg)","nf_directCalcium"],["Iron (mg)","nf_directIron"],["Potassium (mg)","nf_directPotassium"]].map(([label,k])=>(
              <div key={k} className="ss-field"><label className="ss-label">{label}</label><input type="number" className="ss-input" value={sp[k]||""} onChange={e=>set(k,e.target.value)}/></div>
            ))}
          </div>
        </>)}
        <CustomFieldRows sectionId="nutrition" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "facility":return(<>
        <div className="ss-section-title">Facility Qualifications & Compliance</div>
        <FInput label="FDA Registration" fieldKey="fdaRegistration" value={sp.fdaRegistration} onChange={set}/>
        <FInput label="GMP Certification" fieldKey="gmpCertification" value={sp.gmpCertification} onChange={set}/>
        <FInput label="HACCP Certification" fieldKey="haccpCertification" value={sp.haccpCertification} onChange={set}/>
        <FInput label="SQF Certifications" fieldKey="sqfCertification" value={sp.sqfCertification} onChange={set}/>
        <FInput label="FSMA Compliance" fieldKey="fsmaCompliance" value={sp.fsmaCompliance} onChange={set}/>
        <CustomFieldRows sectionId="facility" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "storage":return(<>
        <div className="ss-section-title">Storage & Shelf Life</div>
        <FTextarea label="Storage Instructions" fieldKey="storage" value={sp.storage} onChange={set} rows={3}/>
        <FInput label="Shelf Life" fieldKey="shelfLife" value={sp.shelfLife} onChange={set} placeholder="e.g. Minimum 12–18 months from manufacture date"/>
        <FInput label="Lot Code Format" fieldKey="lotCodeFormat" value={sp.lotCodeFormat} onChange={set} placeholder="e.g. YYMMDD"/>
        <CustomFieldRows sectionId="storage" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "compliance":return(<>
        <div className="ss-section-title">Statement of Compliance</div>
        <div style={{fontSize:11,color:"var(--g500)",marginBottom:8}}>Leave blank to use the standard US & Canada GRAS statement.</div>
        <FTextarea label="Custom Compliance Statement" fieldKey="complianceText" value={sp.complianceText} onChange={set} rows={6} placeholder="Leave blank for default…"/>
        <CustomFieldRows sectionId="compliance" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "approval":return(<>
        <div className="ss-section-title">Final Approval & Authorization</div>
        {printError&&<div className="ss-error-banner"><span>⚠️</span>{printError}</div>}
        <FInput label="Approver Name *" fieldKey="approvalName" value={sp.approvalName} onChange={set}/>
        <FInput label="Title" fieldKey="approvalTitle" value={sp.approvalTitle} onChange={set}/>
        <FInput label="Date" fieldKey="approvalDate" value={sp.approvalDate} onChange={set} type="date"/>
        <CustomFieldRows sectionId="approval" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      default:{
        /* custom section editor */
        const cs=customSections.find(s=>s.id===activeSection);
        if(!cs)return <div style={{color:"var(--g500)",fontSize:12}}>Select a section from the left panel.</div>;
        const updateCSField=(fieldId,key,val)=>setCustomSections(prev=>prev.map(s=>s.id===cs.id
          ?{...s,fields:(s.fields||[]).map(f=>f.id===fieldId?{...f,[key]:val}:f)}
          :s));
        const addCSField=()=>{
          const uid=`cf_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
          setCustomSections(prev=>prev.map(s=>s.id===cs.id?{...s,fields:[...(s.fields||[]),{id:uid,label:"",value:""}]}:s));
        };
        const removeCSField=(fieldId)=>setCustomSections(prev=>prev.map(s=>s.id===cs.id
          ?{...s,fields:(s.fields||[]).filter(f=>f.id!==fieldId)}
          :s));
        return(<>
          <div className="ss-section-title" style={{justifyContent:"space-between"}}>
            <span>{cs.label}</span>
            <span className="ss-custom-section-badge">Custom</span>
          </div>
          <div className="ss-field" style={{marginBottom:16}}>
            <label className="ss-label">Section Name</label>
            <input
              className="ss-input"
              value={cs.label||""}
              onChange={e=>setCustomSections(prev=>prev.map(s=>s.id===cs.id?{...s,label:e.target.value}:s))}
              placeholder="Section name…"
            />
          </div>
          <div className="ss-field" style={{marginBottom:16}}>
            <label className="ss-label">PDF Style</label>
            <div className="ss-mode-toggle">
              <button className={cs.style==="table"?"active":""} onClick={()=>setCustomSections(prev=>prev.map(s=>s.id===cs.id?{...s,style:"table"}:s))}>Two-Column Table</button>
              <button className={cs.style==="paragraph"?"active":""} onClick={()=>setCustomSections(prev=>prev.map(s=>s.id===cs.id?{...s,style:"paragraph"}:s))}>Paragraph</button>
            </div>
          </div>
          <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".6px",marginBottom:8}}>Fields</div>
          {(cs.fields||[]).map(field=>(
            <div key={field.id} className="ss-custom-field-row">
              <div style={{display:"flex",flexDirection:"column",gap:5,flex:1}}>
                <input
                  className="ss-input"
                  value={field.label||""}
                  onChange={e=>updateCSField(field.id,"label",e.target.value)}
                  placeholder="Field label…"
                  style={{fontSize:11,padding:"5px 7px"}}
                />
                <textarea
                  className="ss-textarea"
                  rows={2}
                  value={field.value||""}
                  onChange={e=>updateCSField(field.id,"value",e.target.value)}
                  placeholder="Field value…"
                  style={{fontSize:11,padding:"5px 7px",resize:"vertical"}}
                />
              </div>
              <button
                onClick={()=>removeCSField(field.id)}
                style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:4,padding:"4px 8px",cursor:"pointer",fontSize:12,flexShrink:0,alignSelf:"flex-start",marginTop:2}}
              >✕</button>
            </div>
          ))}
          <button className="ss-add-field-btn" onClick={addCSField}>+ Add Field</button>
        </>);
      }
    }
  };

  /* Compute left pane widths */
  // total available = window width - preview width - 2 handles (10px)
  // sections = sectW (drag-controlled), form = remainder
  const leftTotal  = totalW - (previewVisible ? previewW : 0) - 10; // 2 handles
  const formW      = Math.max(260, leftTotal - sectW - 5);

  return(<>
    <style>{MODAL_CSS}</style>
    <div className="ss-overlay" onClick={e=>{if(e.target.classList.contains("ss-overlay"))onClose();}}/>
    <div className="ss-modal" style={{top:maximized?TOPBAR_H:`${Math.max(TOPBAR_H+8,Math.floor(window.innerHeight*.08))}px`}}>

      {isPoppedOut&&(
        <div className="ss-popout-banner">
          <span>↗</span><span>Builder is open in a separate window. Changes will sync back here.</span>
          <button onClick={()=>setIsPoppedOut(false)} className="ss-btn" style={{marginLeft:"auto",padding:"3px 10px",background:"transparent",border:"1px solid #BFDBFE",color:"#1D4ED8",fontSize:11}}>Dismiss</button>
        </div>
      )}

      {/* ── topbar: no brand bar here anymore ── */}
      <div className="ss-topbar">
        <span style={{fontSize:18,flexShrink:0}}>📋</span>
        <div style={{minWidth:0}}>
          <div className="ss-title">Spec Sheet Builder</div>
          <div className="ss-sub">Toggle sections · Fill fields · Preview &amp; Print</div>
        </div>
        <div className="ss-spacer"/>
        {/* Save button */}
        <button
          className={`ss-btn ${saveLabel.startsWith("✓")?"ss-save-flash":"ss-btn-blue"}`}
          onClick={doSave}
          style={{transition:"all .2s"}}
        >{saveLabel}</button>
        <button className="ss-btn-icon" onClick={()=>setMaximized(v=>!v)} title={maximized?"Restore":"Maximize"}>
          {maximized
            ?<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="1" y="5" width="10" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M5 5V3a1.5 1.5 0 011.5-1.5h6.5A1.5 1.5 0 0114.5 3v7A1.5 1.5 0 0113 11.5H11" stroke="currentColor" strokeWidth="1.5"/></svg>
            :<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="1.5" y="1.5" width="13" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5"/></svg>}
        </button>
        <button className="ss-btn-icon" onClick={doPopOut} title="Open in new window" style={{marginLeft:2}}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M7 2H3a1.5 1.5 0 00-1.5 1.5v9.5A1.5 1.5 0 003 14.5h9.5A1.5 1.5 0 0014 13V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M10 2h4v4M14 2L8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <button className="ss-btn ss-btn-green" onClick={doPrint} style={{marginLeft:6}}>🖨 Print / Save PDF</button>
        <button className="ss-btn ss-btn-ghost" onClick={onClose} style={{marginLeft:4}}>✕ Close</button>
      </div>

      {/* ── body: three resizable panes ── */}
      <div className="ss-body">

        {/* pane 1: sections */}
        <div className="ss-sections" style={{width:sectW,flexShrink:0}}>
          <div className="ss-sections-hdr">Sections in PDF</div>
          <div className="ss-sections-list">
            {SECTIONS.map(s=>(
              <div key={s.id} className={`ss-section-row${activeSection===s.id?" active":""}`} onClick={()=>setActiveSection(s.id)}>
                <div className={`ss-check${sectionsEnabled[s.id]?" on":""}`} onClick={e=>{e.stopPropagation();toggleSection(s.id);}}/>
                <span className="ss-section-icon">{s.icon}</span>
                <span className="ss-section-label">{s.label}</span>
              </div>
            ))}
            {customSections.map(cs=>(
              <div key={cs.id} className={`ss-custom-section-row${activeSection===cs.id?" active":""}`} onClick={()=>setActiveSection(cs.id)}>
                <div className={`ss-check${sectionsEnabled[cs.id]!==false?" on":""}`} onClick={e=>{e.stopPropagation();setSectionsEnabled(p=>({...p,[cs.id]:p[cs.id]===false}));}}/>
                <span className="ss-section-label">{cs.label||"Untitled Section"}</span>
                <span className="ss-custom-section-badge">Custom</span>
                <button
                  className="ss-del-section-btn"
                  onClick={e=>{
                    e.stopPropagation();
                    if(activeSection===cs.id)setActiveSection("productInfo");
                    setCustomSections(prev=>prev.filter(s=>s.id!==cs.id));
                    setSectionsEnabled(p=>{const n={...p};delete n[cs.id];return n;});
                  }}
                  title="Delete section"
                >✕</button>
              </div>
            ))}
          </div>
          <div className="ss-sections-foot">☑ checked = included in PDF<br/>Click label to edit section</div>
          {/* Add Section */}
          <div className="ss-add-section-wrap">
            {!addSectionOpen?(
              <button
                className="ss-add-field-btn"
                style={{width:"100%",justifyContent:"center"}}
                onClick={()=>setAddSectionOpen(true)}
              >+ Add Section</button>
            ):(
              <div className="ss-add-section-form">
                <div style={{fontSize:10,fontWeight:700,color:"#1D4ED8",textTransform:"uppercase",letterSpacing:".6px"}}>New Section</div>
                <input
                  autoFocus
                  value={newSectionName}
                  onChange={e=>setNewSectionName(e.target.value)}
                  placeholder="Section name…"
                  onKeyDown={e=>{
                    if(e.key==="Enter")e.currentTarget.nextSibling?.focus();
                    if(e.key==="Escape"){setAddSectionOpen(false);setNewSectionName("");}
                  }}
                />
                <select value={newSectionStyle} onChange={e=>setNewSectionStyle(e.target.value)}>
                  <option value="table">Two-Column Table</option>
                  <option value="paragraph">Paragraph</option>
                </select>
                <div style={{display:"flex",gap:6}}>
                  <button
                    className="ss-btn ss-btn-blue"
                    style={{flex:1,fontSize:11,padding:"5px 8px"}}
                    onClick={()=>{
                      if(!newSectionName.trim())return;
                      const id=`cs_${Date.now()}`;
                      const newCS={id,label:newSectionName.trim(),style:newSectionStyle,fields:[]};
                      setCustomSections(prev=>[...prev,newCS]);
                      setSectionsEnabled(p=>({...p,[id]:true}));
                      setActiveSection(id);
                      setNewSectionName("");
                      setNewSectionStyle("table");
                      setAddSectionOpen(false);
                    }}
                  >Add</button>
                  <button
                    className="ss-btn"
                    style={{fontSize:11,padding:"5px 8px",background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)"}}
                    onClick={()=>{setAddSectionOpen(false);setNewSectionName("");}}
                  >Cancel</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* resize handle 1: between sections and form */}
        <div
          ref={sectHandleRef}
          className="ss-resize-handle"
          onMouseDown={onSectDrag}
        />

        {/* pane 2: form */}
        <div className="ss-form" style={{width:formW,flexShrink:0}}>
          {!sectionsEnabled[activeSection]&&(
            <div className="ss-disabled-warn"><span>⚠️</span><span>This section is <strong>disabled</strong> — it won't appear in the PDF. Check the box on the left to enable it.</span></div>
          )}
          {/* show print error at top of form when not on approval section */}
          {printError&&activeSection!=="approval"&&(
            <div className="ss-error-banner"><span>⚠️</span>{printError}</div>
          )}
          {renderForm()}
        </div>

        {/* resize handle 2: between form and preview — always visible */}
        <div
          ref={pvHandleRef}
          className="ss-resize-handle"
          onMouseDown={onPvMouseDown}
          style={{cursor:"col-resize"}}
        />

        {/* pane 3: preview */}
        <div
          className="ss-preview"
          style={{width:previewVisible?previewW:0,flexShrink:0,overflow:"hidden",transition:"width .15s ease"}}
        >
          {/* Preview header: brand + format + actions */}
          <div className="ss-preview-hdr">
            <span className="ss-preview-lbl">📄 Preview</span>

            {/* Brand buttons */}
            {Object.entries(BRANDS).map(([k,b])=>(
              <button
                key={k}
                className="ss-brand-btn"
                onClick={()=>setBrand(k)}
                style={brand===k?{borderColor:b.color,background:b.color+"18",color:b.color}:{}}
              >
                {b.logo
                  ?<img src={b.logo} alt={b.name} className="ss-brand-logo" style={{opacity:brand===k?1:.5}}/>
                  :<span style={{fontSize:11}}>{b.name}</span>}
              </button>
            ))}

            <div className="ss-brand-sep"/>

            {/* Sales / Pre-Sales */}
            <div className="ss-toggle">
              <button className={specFormat==="sales"?"active":""} onClick={()=>setFmt("sales")}>Sales</button>
              <button className={specFormat==="pre-sales"?"active":""} onClick={()=>setFmt("pre-sales")}>Pre-Sales</button>
            </div>

            <div style={{flex:1}}/>

            {/* Toggle preview visibility */}
            <button
              className="ss-btn"
              onClick={()=>setPreviewVisible(v=>!v)}
              style={{background:"var(--g200)",color:"var(--g700)",border:"1px solid var(--g300)",fontSize:11,padding:"4px 10px"}}
            >{previewVisible?"Hide Preview":"Show Preview"}</button>

            {/* Print */}
            <button className="ss-btn ss-btn-green" onClick={doPrint} style={{fontSize:11,padding:"5px 12px"}}>🖨 Print</button>
          </div>

          <iframe
            ref={iframeRef}
            srcDoc={previewHTML}
            title="Spec Sheet Preview"
            style={{flex:1,border:"none",background:"#fff",display:"block",width:"100%",height:"100%",minHeight:0}}
            sandbox="allow-same-origin allow-scripts allow-modals"
          />
        </div>

        {/* When preview is hidden, show a small re-open tab on the right edge */}
        {!previewVisible&&(
          <button
            onClick={()=>setPreviewVisible(true)}
            style={{
              position:"absolute",right:0,top:"50%",transform:"translateY(-50%)",
              background:"#2563EB",color:"#fff",border:"none",borderRadius:"6px 0 0 6px",
              padding:"12px 6px",cursor:"pointer",fontSize:11,fontWeight:700,
              writingMode:"vertical-rl",letterSpacing:1,zIndex:20,
              boxShadow:"-2px 0 8px rgba(0,0,0,.15)"
            }}
          >▶ Preview</button>
        )}

      </div>
    </div>
  </>);
}