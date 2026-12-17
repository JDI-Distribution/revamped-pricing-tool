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
import kosherBanner    from "./assets/banners/kosher.png";
import halalBanner     from "./assets/banners/halal.png";
import veganBanner     from "./assets/banners/vegan.png";
import fdaBanner       from "./assets/banners/fda.png";
import gmpBanner       from "./assets/banners/gmp-certified.png";
import haccpBanner     from "./assets/banners/haccp.png";
import madeInUSBanner    from "./assets/banners/made-in-usa.png";
import packagedInUSBanner from "./assets/banners/packaged-in-usa.png";

export { SpecSheetModal };

/* ─── constants ─── */
const NF_DV={fat:78,satFat:20,chol:300,sodium:2300,carbs:275,fiber:28,addSugar:50,vitD:20,calcium:1300,iron:18,potassium:4700,
  thiamin:1.2,riboflavin:1.3,niacin:16,vitB6:1.7,folate:400,vitB12:2.4,biotin:30,pantoAcid:5,phosphorus:1250,iodine:150,
  magnesium:420,zinc:11,selenium:55,copper:0.9,manganese:2.3,chromium:35,molybdenum:45,chloride:2300};

/* label type options */
const NF_LABEL_TYPES=[
  {value:"vertical",   label:"FDA Vertical (default)"},
  {value:"linear",     label:"FDA Linear"},
  {value:"100grams",   label:"FDA 100 Grams"},
];

/* optional nutrients available to add */
const OPTIONAL_NUTRIENTS=[
  {key:"thiamin",    label:"Thiamin",          unit:"mg",  dvKey:"thiamin"},
  {key:"riboflavin", label:"Riboflavin",        unit:"mg",  dvKey:"riboflavin"},
  {key:"niacin",     label:"Niacin",            unit:"mg",  dvKey:"niacin"},
  {key:"vitB6",      label:"Vitamin B6",        unit:"mg",  dvKey:"vitB6"},
  {key:"folate",     label:"Folate",            unit:"mcg DFE",dvKey:"folate"},
  {key:"vitB12",     label:"Vitamin B12",       unit:"mcg", dvKey:"vitB12"},
  {key:"biotin",     label:"Biotin",            unit:"mcg", dvKey:"biotin"},
  {key:"pantoAcid",  label:"Pantothenic Acid",  unit:"mg",  dvKey:"pantoAcid"},
  {key:"phosphorus", label:"Phosphorus",        unit:"mg",  dvKey:"phosphorus"},
  {key:"iodine",     label:"Iodine",            unit:"mcg", dvKey:"iodine"},
  {key:"magnesium",  label:"Magnesium",         unit:"mg",  dvKey:"magnesium"},
  {key:"zinc",       label:"Zinc",              unit:"mg",  dvKey:"zinc"},
  {key:"selenium",   label:"Selenium",          unit:"mcg", dvKey:"selenium"},
  {key:"copper",     label:"Copper",            unit:"mg",  dvKey:"copper"},
  {key:"manganese",  label:"Manganese",         unit:"mg",  dvKey:"manganese"},
  {key:"chromium",   label:"Chromium",          unit:"mcg", dvKey:"chromium"},
  {key:"molybdenum", label:"Molybdenum",        unit:"mcg", dvKey:"molybdenum"},
  {key:"chloride",   label:"Chloride",          unit:"mg",  dvKey:"chloride"},
];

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
  bakell:     {name:"Bakell",          color:"#D4A020",accentColor:"#A67A10",logo:bakellLogo},
  jdi:        {name:"JDI Distribution",color:"#E8472A",accentColor:"#C23420",logo:jdiLogo},
  
//   custom:     {name:"Custom Brand",    color:"#1E3A7B",accentColor:"#0F2C5E",logo:null},
};

const SECTIONS=[
  {id:"productInfo",  label:"Product Information"},
  {id:"description",  label:"Product Description"},
  {id:"ingredients",  label:"Ingredients"},
  {id:"physChem",     label:"Physical & Chemical Specifications"},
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
const buildNfFields=(raw,optNutrients={})=>{
  const base={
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
  };
  // optional nutrients
  (OPTIONAL_NUTRIENTS||[]).forEach(n=>{
    const v=nfNum(optNutrients[n.key]);
    base[`nf_opt_${n.key}`]=`${v}${n.unit}`;
    if(NF_DV[n.dvKey])base[`nf_opt_${n.key}_dv`]=dv(v,NF_DV[n.dvKey]);
  });
  return base;
};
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
const buildDirectNF=(sp,optNutrients={})=>{
  const raw={cal:nfNum(sp.nf_directCalories),fat:nfNum(sp.nf_directTotalFat),satFat:nfNum(sp.nf_directSatFat),transFat:nfNum(sp.nf_directTransFat),chol:nfNum(sp.nf_directCholesterol),sodium:nfNum(sp.nf_directSodium),carbs:nfNum(sp.nf_directTotalCarb),fiber:nfNum(sp.nf_directFiber),tSugar:nfNum(sp.nf_directSugars),addSugar:nfNum(sp.nf_directAddedSugars),protein:nfNum(sp.nf_directProtein),vitD:nfNum(sp.nf_directVitD),calcium:nfNum(sp.nf_directCalcium),iron:nfNum(sp.nf_directIron),potassium:nfNum(sp.nf_directPotassium)};
  // merge in optional nutrients from sp keys
  const merged={...optNutrients};
  (sp.nf_optKeys||[]).forEach(k=>{merged[k]=nfNum(sp[`nf_opt_${k}`]);});
  return{raw,fields:buildNfFields(raw,merged)};
};

/* ════════════════════════════════════════════════════════════════
   BUILD SPEC HTML
   Header redesign: contact info LEFT, logo RIGHT
════════════════════════════════════════════════════════════════ */
export function buildSpecHTML(brandKey,sp,ings,customBrand,_b=[],specFormat="sales",sectionsEnabled={},customFields={},customSections=[],nfSelectedLabels=["vertical"],nfOptionalNutrients={},nfLabelImages=[],fieldsEnabled={},analysisName=""){
  const fe=fieldsEnabled||{};
  const preset=BRANDS[brandKey]||BRANDS.brewglitter;
  const B=brandKey==="custom"?{...preset,name:customBrand?.name?.trim()||"Custom Brand"}:preset;
  const en={...DEFAULT_SECTIONS_ENABLED,...sectionsEnabled};
  const color=B.color;

  const ingUpper=ings.filter(i=>i.name?.trim()).map(i=>i.name.trim()).join(", ");
  const ingFinal=sp.ingredientsOverride?.trim()||ingUpper||"—";

  const logoHTML=(brandKey==="custom"&&customBrand?.logo)
    ?`<img src="${customBrand.logo}" style="max-height:52px;width:auto;max-width:180px;object-fit:contain;display:block"/>`
    :B.logo
      ?`<img src="${B.logo}" style="max-height:52px;width:auto;max-width:180px;object-fit:contain;display:block"/>`
      :`<div style="font-size:22px;font-weight:900;color:${color}">${B.name}</div>`;

  const bInfo={
    pfg:        {website:"www.profoodsgroup.com", address:"Redlands, CA 92373", phone:"(877) 355-0695", email:"sales@profoodsgroup.com"},
    bakell:     {website:"www.bakell.com",         address:"Redlands, CA 92373", phone:"(800) 292-2137", email:"sales@bakell.com"},
    jdi:        {website:"www.jdidistribution.com",address:"Redlands, CA 92373", phone:"(877) 355-0695", email:"sales@jdidistribution.com"},
    brewglitter:{website:"www.brewglitter.com",    address:"Redlands, CA 92373",    phone:"(877) 316-5913", email:"sales@brewglitter.com"},
    custom:     {},
  }[brandKey]||{};

  /* ── Header: left = contact block, right = logo ── */
  const contactHTML=`
    <div style="display:flex;flex-direction:column;gap:3px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
      <div style="font-size:12.5px;font-weight:700;color:#111827">${B.name}</div>
      ${bInfo.website?`<a href="https://${bInfo.website}" style="font-size:11.5px;color:#2563EB;text-decoration:underline">${bInfo.website}</a>`:""}
      ${bInfo.address?`<div style="font-size:11.5px;color:#374151">${bInfo.address}</div>`:""}
      ${bInfo.phone?`<div style="font-size:11.5px;color:#374151">${bInfo.phone}</div>`:""}
      ${bInfo.email?`<a href="mailto:${bInfo.email}" style="font-size:11.5px;color:#2563EB;text-decoration:underline">${bInfo.email}</a>`:""}
    </div>`;
/*text on spec sheet styling*/
  const hdr=title=>`<div style="background:${color};color:#fff;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:6px 14px;margin:20px 0 7px;border-radius:2px;page-break-after:avoid;break-after:avoid">${title}</div>`;

  const twoCol=rows=>`<div style="border:1px solid #D1D5DB;border-radius:4px;overflow:hidden;page-break-inside:avoid;break-inside:avoid"><table style="width:100%;border-collapse:collapse;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">${rows.map(([l,v],i,a)=>`<tr style="page-break-inside:avoid;break-inside:avoid"><td style="font-weight:700;font-size:11.5px;color:#1a1a1a;padding:5px 10px;${i<a.length-1?"border-bottom:1px solid #D1D5DB;":""}border-right:1px solid #D1D5DB;min-width:140px;width:140px;background:#F9FAFB;white-space:nowrap;vertical-align:middle">${l}</td><td style="font-size:11.5px;font-weight:400;color:#1a1a1a;padding:5px 10px;${i<a.length-1?"border-bottom:1px solid #D1D5DB;":""}line-height:1.5;vertical-align:middle">${v||"—"}</td></tr>`).join("")}</table></div>`;

  const threeCol=(headers,rows)=>`<div style="border:1px solid #D1D5DB;border-radius:4px;overflow:hidden;page-break-inside:avoid;break-inside:avoid"><table style="width:100%;border-collapse:collapse;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif"><tr>${headers.map((h,i,a)=>`<th style="font-weight:700;font-size:11.5px;color:#1a1a1a;padding:5px 10px;border-bottom:1px solid #D1D5DB;${i<a.length-1?"border-right:1px solid #D1D5DB;":""}background:#F9FAFB;text-align:left">${h}</th>`).join("")}</tr>${rows.map((r,ri,ra)=>`<tr style="page-break-inside:avoid;break-inside:avoid">${r.map((c,ci,ca)=>`<td style="font-size:11.5px;font-weight:400;padding:5px 10px;${ri<ra.length-1?"border-bottom:1px solid #D1D5DB;":""}${ci<ca.length-1?"border-right:1px solid #D1D5DB;":""}line-height:1.5">${c||"—"}</td>`).join("")}</tr>`).join("")}</table></div>`;

  const f=sp._nfFields||{};

  /* custom nutrients (free-form, user-typed) */
  const customNutrients=(sp.nf_customNutrients||[]).filter(n=>n.name?.trim());

  /* helper: single-column vitamin rows (used in vertical/100g) */
  const vitRowsHTML=()=>{
    const standard=[
      ["Vitamin D",f.nf_vitD||"0mcg",f.nf_vitDDV||"0%"],
      ["Calcium",f.nf_calcium||"0mg",f.nf_calciumDV||"0%"],
      ["Iron",f.nf_iron||"0mg",f.nf_ironDV||"0%"],
      ["Potassium",f.nf_potassium||"0mg",f.nf_potassiumDV||"0%"],
    ];
    const custom=customNutrients.map(n=>[n.name,`${n.value||0}${n.unit||""}`,""]);
    const all=[...standard,...custom];
    return all.map(([n,v,d2],i)=>`<div style="display:flex;justify-content:space-between;font-size:8px;padding:1.5px 0;border-bottom:1px solid ${i<all.length-1?"#ccc":"#111"}"><span>${n} ${v}</span>${d2?`<span><b>${d2}</b></span>`:""}</div>`).join("");
  };


  /* ══════════════ FDA VERTICAL (default) ══════════════ */
  const nfVerticalHTML=(servSizeLabel)=>`<div style="border:1.5px solid #111;padding:4px 6px 5px;width:210px;max-width:210px;background:#fff;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;page-break-inside:avoid;break-inside:avoid;box-sizing:border-box">
    <div style="font-size:24px;font-weight:900;line-height:1;border-bottom:1px solid #111;padding-bottom:2px;margin-bottom:2px;letter-spacing:-0.5px">Nutrition Facts</div>
    <div style="font-size:9px;line-height:1.4;padding-bottom:2px">${sp.nf_servings||"—"} servings per container</div>
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:8px solid #111;padding-bottom:3px;margin-bottom:3px">
      <span style="font-size:10px;font-weight:800">Serving size</span>
      <span style="font-size:10px;font-weight:800">${servSizeLabel}</span>
    </div>
    <div style="font-size:7px;font-weight:700;line-height:1.2;margin-bottom:0px">Amount per serving</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #111;padding-bottom:2px;margin-bottom:1px">
      <span style="font-size:16px;font-weight:900">Calories</span>
      <span style="font-size:22px;font-weight:900">${f.nf_calories||"0"}</span>
    </div>
    <div style="font-size:7px;text-align:right;font-weight:700;border-bottom:1px solid #111;padding-bottom:1px;margin-bottom:0px">% Daily Value*</div>
    ${[[`<b>Total Fat</b> ${f.nf_totalFat||"0g"}`,`<b>${f.nf_totalFatDV||"0%"}</b>`,""],
       [`Saturated Fat ${f.nf_satFat||"0g"}`,`<b>${f.nf_satFatDV||"0%"}</b>`,"ind"],
       [`<i>Trans</i> Fat ${f.nf_transFat||"0g"}`,"","ind"],
       [`<b>Cholesterol</b> ${f.nf_cholesterol||"0mg"}`,`<b>${f.nf_cholesterolDV||"0%"}</b>`,""],
       [`<b>Sodium</b> ${f.nf_sodium||"0mg"}`,`<b>${f.nf_sodiumDV||"0%"}</b>`,""],
       [`<b>Total Carbohydrate</b> ${f.nf_totalCarb||"0g"}`,`<b>${f.nf_totalCarbDV||"0%"}</b>`,""],
       [`Dietary Fiber ${f.nf_fiber||"0g"}`,`<b>${f.nf_fiberDV||"0%"}</b>`,"ind"],
       [`Total Sugars ${f.nf_sugars||"0g"}`,"","ind"],
       [`&nbsp;&nbsp;Includes ${f.nf_addedSugars||"0g"} Added Sugars`,`<b>${f.nf_addedSugarsDV||"0%"}</b>`,"ind2"],
    ].map(([left,right,cls])=>`<div style="display:flex;justify-content:space-between;font-size:8.5px;line-height:1.35;padding:1.5px 0 1.5px ${cls==="ind"?"10px":cls==="ind2"?"20px":"0"};border-bottom:1px solid ${cls?"#ccc":"#999"}"><span>${left}</span><span>${right}</span></div>`).join("")}
    <div style="display:flex;justify-content:space-between;font-size:8.5px;padding:1.5px 0;border-bottom:7px solid #111"><span><b>Protein</b> ${f.nf_protein||"0g"}</span></div>
    <div style="padding-top:2px">
      ${vitRowsHTML()}
    </div>
    <div style="font-size:6.5px;margin-top:2px;padding-top:2px;line-height:1.4">* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.</div>
  </div>`

  /* ══════════════ FDA LINEAR ══════════════ */
  const nfLinearHTML=`<div style="border:2px solid #111;padding:5px 7px;width:auto;flex:1;min-width:260px;background:#fff;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;page-break-inside:avoid;break-inside:avoid;box-sizing:border-box">
    <div style="font-size:8px;line-height:1.5">
      <b style="font-size:10px">Nutrition Facts</b>
      &nbsp;Servings: ${sp.nf_servings||"—"},
      <b>Serv. Size: (${sp.nf_servingSize||"0.0g"}),</b>
      Amount Per Serving:
      <b>Calories ${f.nf_calories||"0"},</b>
      <b>Total Fat</b> ${f.nf_totalFat||"0g"} (${f.nf_totalFatDV||"0%"} DV),
      Sat. Fat ${f.nf_satFat||"0g"} (${f.nf_satFatDV||"0%"} DV),
      <i>Trans</i> Fat ${f.nf_transFat||"0g"},
      <b>Cholest.</b> ${f.nf_cholesterol||"0mg"} (${f.nf_cholesterolDV||"0%"} DV),
      <b>Sodium</b> ${f.nf_sodium||"0mg"} (${f.nf_sodiumDV||"0%"} DV),
      <b>Total Carb.</b> ${f.nf_totalCarb||"0g"} (${f.nf_totalCarbDV||"0%"} DV),
      Fiber ${f.nf_fiber||"0g"} (${f.nf_fiberDV||"0%"} DV),
      Total Sugars ${f.nf_sugars||"0g"} (Incl. ${f.nf_addedSugars||"0g"} Added Sugars, ${f.nf_addedSugarsDV||"0%"} DV),
      <b>Protein</b> ${f.nf_protein||"0g"},
      Vit. D (${f.nf_vitDDV||"0%"} DV),
      Calcium (${f.nf_calciumDV||"0%"} DV),
      Iron (${f.nf_ironDV||"0%"} DV),
      Potas. (${f.nf_potassiumDV||"0%"} DV)${customNutrients.length?", "+customNutrients.map(n=>`${n.name} ${n.value||0}${n.unit||""}`).join(", "):""}.</div>
  </div>`;

  /* ══════════════ FDA 100 GRAMS ══════════════ */
  const nf100gHTML=nfVerticalHTML("100 grams (100g)");

  /* collect labels:
     - 100g selected  → vertical labels side-by-side, linear below
     - 100g not selected → all labels side-by-side                */
  const allLabelsHTML=(()=>{
    const has100g=(nfSelectedLabels||[]).includes("100grams");
    const hasLinear=(nfSelectedLabels||[]).includes("linear");
    const vertParts=[];
    if((nfSelectedLabels||[]).includes("vertical")) vertParts.push(nfVerticalHTML(sp.nf_servingSize||"—"));
    if(has100g) vertParts.push(nf100gHTML);
    for(const img of (nfLabelImages||[])){
      if(img.checked!==false) vertParts.push(`<img src="${img.dataUrl}" style="max-width:340px;max-height:480px;object-fit:contain;border:1px solid #D1D5DB;border-radius:4px;display:block"/>`);
    }
    if(has100g){
      const sections=[];
      if(vertParts.length===1) sections.push(vertParts[0]);
      else if(vertParts.length>1) sections.push(`<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">${vertParts.join("")}</div>`);
      if(hasLinear) sections.push(nfLinearHTML);
      if(!sections.length) return "";
      if(sections.length===1) return sections[0];
      return`<div style="display:flex;flex-direction:column;gap:16px">${sections.join("")}</div>`;
    } else {
      const allParts=[...vertParts];
      if(hasLinear) allParts.push(nfLinearHTML);
      if(!allParts.length) return "";
      if(allParts.length===1) return allParts[0];
      return`<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">${allParts.join("")}</div>`;
    }
  })();

  const imgHTML=sp.imageDataUrl
    ?`<img src="${sp.imageDataUrl}" style="width:160px;height:160px;object-fit:cover;border-radius:6px;border:1px solid #D1D5DB;display:block"/>`
    :`<div style="width:160px;height:160px;background:#F3F4F6;border:2px dashed #D1D5DB;border-radius:6px;display:flex;align-items:center;justify-content:center;color:#9CA3AF;font-size:10px;text-align:center">No Image</div>`;

  const compliance=sp.complianceText?.trim()||"The ingredients used in this product are food-grade and permitted for use in food products sold in both the United States and Canada. They are considered Generally Recognized as Safe (GRAS) in the United States, or approved under the Canadian Food and Drug Regulations and the Safe Food for Canadians Regulations, when used in accordance with good manufacturing practices.";

  /* helper: returns custom field [label,value] pairs for merging into the section's twoCol table */
  const cfData=(sectionId)=>(customFields[sectionId]||[]).filter(f=>f.label?.trim()&&!f.hidden).map(f=>[f.label,f.value||""]);

  const ipEntity=brandKey==="bakell"?"Bakell, LLC":B.name;

  const css=`*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11.5px;color:#1a1a1a;background:#fff;-webkit-font-smoothing:antialiased}.page{width:100%;padding:.5in .55in .5in;background:#fff}
@media print{
  @page{margin:.2in .35in .35in;size:letter;@bottom-left{content:"The information contained here is the Private & Intellectual Property of ${ipEntity}.  ·  Confidential";font-size:9px;font-family:-apple-system,sans-serif;color:#374151;font-style:italic}@bottom-right{content:"Page " counter(page) " of " counter(pages);font-size:9px;font-family:-apple-system,sans-serif;color:#374151;font-weight:600}}
  html,body{background:#fff;counter-reset:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .page{padding:.2in .4in .1in}
  .ip-footer-print{display:none}
  .ip-footer-inline{display:none}
}`;

  const secs=[];

  /* ── Redesigned header: contact LEFT, logo RIGHT, divider below ── */
  secs.push(`
    <div style="display:flex;justify-content:space-between;align-items:center;min-height:72px;padding-bottom:10px;margin-bottom:8px;border-bottom:2px solid ${color}">
      <div style="display:flex;flex-direction:column;gap:2px">
        ${contactHTML}
      </div>
      <div style="display:flex;align-items:center">
        ${logoHTML}
      </div>
    </div>
    <div style="margin-bottom:8px">
      <div style="font-size:22px;font-weight:700;color:#111827;line-height:1.2;text-transform:uppercase;letter-spacing:1px;text-align:center">${specFormat==="coa"?"Certificate of Analysis":specFormat==="pre-sales"?"Pre-Sales Product Specification Sheet":"Product Specification Sheet"}</div>
      <div style="width:100%;height:2px;background:${color};margin-top:10px;border-radius:2px"></div>
      ${(()=>{
        const badges=[
          sp.fdaRegistration!=="not_certified"?fdaBanner:null,
          sp.gmpCertification!=="not_certified"?gmpBanner:null,
          sp.haccpCertification!=="not_certified"?haccpBanner:null,
          sp.kosher==="yes"?kosherBanner:null,
          sp.halal==="yes"?halalBanner:null,
          sp.vegan==="yes"?veganBanner:null,
          sp.madeInUS==="yes"?madeInUSBanner:null,
          sp.packagedInUS==="yes"?packagedInUSBanner:null,
        ].filter(Boolean);
        return badges.length
          ?`<div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:12px;padding:8px 0 0">${badges.map(src=>`<img src="${src}" style="height:80px;width:auto;object-fit:contain"/>`).join("")}</div>`
          :"";
      })()}
    </div>
  `);

  const sec=(id,html)=>`<div style="page-break-inside:avoid;break-inside:avoid;margin-bottom:32px"><span id="sec-${id}"></span>${html}</div>`;

  if(en.productInfo){const piAllRows=[["Product Name",sp.productName],["Product ID / SKU",sp.productId],["Product Type / Category",sp.productCategory],...cfData("productInfo")];const piTable=`<div style="border:1px solid #D1D5DB;border-radius:4px;overflow:hidden;page-break-inside:avoid;break-inside:avoid;height:100%"><table style="width:100%;height:100%;border-collapse:collapse;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">${piAllRows.map(([l,v],i,a)=>`<tr style="page-break-inside:avoid;break-inside:avoid"><td style="font-weight:700;font-size:11.5px;color:#1a1a1a;padding:5px 10px;${i<a.length-1?"border-bottom:1px solid #D1D5DB;":""}border-right:1px solid #D1D5DB;min-width:140px;width:140px;background:#F9FAFB;white-space:nowrap;vertical-align:middle">${l}</td><td style="font-size:11.5px;font-weight:400;color:#1a1a1a;padding:5px 10px;${i<a.length-1?"border-bottom:1px solid #D1D5DB;":""}line-height:1.5;vertical-align:middle">${v||"—"}</td></tr>`).join("")}</table></div>`;secs.push(sec("productInfo",hdr("Product Information")+`<div style="display:grid;grid-template-columns:1fr 170px;gap:16px">${piTable}${imgHTML}</div>`));}
  if(en.description){const dRows=[...([["Description",sp.appearance,"appearance"],["Physical Form",sp.physicalForm,"physicalForm"],["Color",sp.color,"color"],["Taste",sp.taste,"taste"],["Odor",sp.odor,"odor"]].filter(([,,k])=>fe[k]!==false).map(([l,v])=>[l,v])),...cfData("description")];secs.push(sec("description",hdr("Product Description")+twoCol(dRows)));}
  if(en.ingredients){secs.push(sec("ingredients",hdr("Ingredients & Formulation")+twoCol([["Ingredients",ingFinal],...cfData("ingredients")])));}
  if(en.physChem){const pr=(sp.physChemRows||[]).filter(r=>r.param||r.value);const pcDef=[["Moisture Content",sp.moistureContent,"moistureContent"],["Water Activity (Aw)",sp.waterActivity,"waterActivity"],["pH (10% solution)",sp.pH,"pH"],["Particle Size",sp.particleSize,"particleSize"],["Bulk Density",sp.bulkDensity,"bulkDensity"]].filter(([,,k])=>fe[k]!==false).map(([l,v])=>[l,v]);secs.push(sec("physChem",hdr("Physical & Chemical Specifications")+twoCol([...(pr.length?pr.map(r=>[r.param,r.value]):pcDef),...cfData("physChem")])));}
  if(en.micro){const br=(sp.batchRows||[]).filter(r=>r.test&&!r.hidden);secs.push(sec("micro",hdr("Microbiological Specifications")+threeCol(["Parameter","Method","Upper Limit","Results"],br.length?br.map(r=>[r.test,r.method,r.upperLimit,r.results]):[["Total Plate Count","USP61","< 1,000 cfu/g","Conforms"],["Yeast / Mold","USP61","< 100 cfu/g","Conforms"],["Coliforms","USP62","< 10 cfu/g","Conforms"],["E. Coli","USP62","< 10 cfu/g","Conforms"],["Staphylococcus aureus","USP62","Absent","Conforms"],["Salmonella","USP62","Absent","Conforms"]])));}
  if(en.heavyMetals){const hr=(sp.heavyMetalRows||[]).filter(r=>r.param&&!r.hidden);secs.push(sec("heavyMetals",hdr("Heavy Metals Specifications")+threeCol(["Parameter","Method","Upper Limit"],hr.length?hr.map(r=>[r.param,r.method,r.limit]):[["Arsenic (As)","AOAC 2015.01","≤ 3 ppm"],["Lead (Pb)","AOAC 2015.01","≤ 4 ppm"],["Cadmium (Cd)","AOAC 2015.01","≤ 2 ppm"],["Mercury (Hg)","AOAC 2015.01","≤ 1 ppm"]])));}
  if(en.allergen){
    const fmtBadge=v=>v==="yes"?"Yes":v==="no"?"No":v==="upon_request"?"Upon Request":v||"—";
    const showCert=v=>v==="yes"||v==="upon_request"||v==="no";
    const allergenRows=[
      fe.allergen!==false&&["Allergen Status",sp.allergen],
      fe.gluten!==false&&["Gluten Status",sp.gluten],
      fe.gmo!==false&&["GMO Status",sp.gmo],
      ...(showCert(sp.vegan)&&fe.vegan!==false?[["Vegan",fmtBadge(sp.vegan)]]:[ ]),
      ...(showCert(sp.kosher)&&fe.kosher!==false?[["Kosher Status",fmtBadge(sp.kosher)]]:[ ]),
      ...(showCert(sp.halal)&&fe.halal!==false?[["Halal Status",fmtBadge(sp.halal)]]:[ ]),
    ].filter(Boolean);
    secs.push(sec("allergen",hdr("Allergen, Dietary & Regulatory Status")+twoCol([...allergenRows,...cfData("allergen")])));
  }
  if(en.nutrition){const nfCf=cfData("nutrition");secs.push(sec("nutrition",hdr("Nutrition Facts")+`<div style="padding:4px 0 8px;page-break-inside:avoid;break-inside:avoid">${allLabelsHTML}</div>`+(nfCf.length?twoCol(nfCf):"")));}
  if(en.facility){
    const facilityRows=[
      ...([["FDA Registration","fdaRegistration"],["GMP Certification","gmpCertification"],["HACCP Certification","haccpCertification"]].filter(([,k])=>sp[k]!=="not_certified"&&fe[k]!==false).map(([l,k])=>[l,sp[k]==="certified"?"Certified":sp[k]||"—"])),
      ...(fe.sqfCertification!==false?[["SQF Certifications",sp.sqfCertification]]:[]),
    ];
    secs.push(sec("facility",hdr("Facility Qualifications & Compliance")+twoCol([...facilityRows,...cfData("facility")])));
  }
  if(en.storage){const stRows=[...([["Storage",sp.storage||"Store in a tightly sealed container, away from direct sunlight, moisture, heat, and freezing temperatures.","storage"],["Shelf Life",sp.shelfLife||"Minimum 12–18 months from manufacture date under proper storage conditions.","shelfLife"],["Lot Code Format",sp.lotCodeFormat||"YYMMDD (Year, Month, Day of Manufacture)","lotCodeFormat"]].filter(([,,k])=>fe[k]!==false).map(([l,v])=>[l,v])),...cfData("storage")];secs.push(sec("storage",hdr("Storage & Shelf Life")+twoCol(stRows)));}
  (customSections||[]).filter(cs=>cs.label?.trim()&&sectionsEnabled[cs.id]!==false).forEach(cs=>{
    const fields=(cs.fields||[]).filter(f=>f.label?.trim()&&!f.hidden);
    const body=!fields.length
      ?`<p style="font-size:11px;color:#9CA3AF;font-style:italic">No fields added yet.</p>`
      :cs.style==="paragraph"
        ?`<div style="font-size:11px;line-height:1.7;color:#374151">${fields.map(f=>`<p style="margin-bottom:6px"><strong>${f.label}:</strong> ${f.value||"—"}</p>`).join("")}</div>`
        :twoCol(fields.map(f=>[f.label,f.value||""]));
    secs.push(sec(cs.id,hdr(cs.label)+body));
  });
  if(en.compliance){const complianceBody=fe.complianceText!==false?`<div style="border:1px solid #D1D5DB;border-radius:4px;padding:12px 14px;background:#F9FAFB"><p style="font-size:11px;line-height:1.7;color:#374151">${compliance}</p></div>`:"";const cfComp=cfData("compliance");secs.push(sec("compliance",hdr("Statement of Compliance")+complianceBody+(cfComp.length?twoCol(cfComp):"")));}
  if(en.approval){const apRows=[...([["Name",sp.approvalName,"approvalName"],["Title",sp.approvalTitle,"approvalTitle"],["Date",sp.approvalDate,"approvalDate"],["Version",sp.approvalVersion||"1.0","approvalVersion"]].filter(([,,k])=>fe[k]!==false).map(([l,v])=>[l,v])),...cfData("approval")];secs.push(sec("approval",hdr("Final Approval & Authorization")+twoCol(apRows)));}

  const _de={
    pfg:        {full:"Pro Foods Group",  short:"Pro Foods Group",  legal:"Pro Foods Group"},
    brewglitter:{full:"Brew Glitter",     short:"Brew Glitter",     legal:"Brew Glitter"},
    bakell:     {full:"Bakell",            short:"Bakell",           legal:"Bakell"},
    jdi:        {full:"JDI Distribution", short:"JDI Distribution", legal:"JDI Distribution"},
  };
  const _e=_de[brandKey]||{full:B.name,short:B.name,legal:B.name};
  secs.push(`<div style="margin-top:20px;padding:10px 14px;border-top:1px solid #D1D5DB;page-break-inside:avoid;break-inside:avoid">
    <p style="font-size:8.5px;line-height:1.65;color:#6B7280;font-style:italic">*Please always refer to the FDA&#39;s latest information.&nbsp; The information within this document is furnished by ${_e.full}. It is believed to be accurate and represents the best information currently available. However, no warranty, either expressed or implied, is made with respect to said information, and we assume no liability resulting from its use. Users should make their own investigations to determine the suitability of the information for their particular purposes. In no event shall ${_e.short} be liable for any claims, losses, or damages of any third party or for lost profits or any special, indirect, incidental, consequential, or exemplary damages, howsoever arising, even if ${_e.legal} has been advised of the possibility of such damages.</p>
  </div>`);

  const _docTitle=(analysisName||sp.productName||"Spec Sheet").trim()+(sp.approvalVersion?` - ${sp.approvalVersion}`:"");
  return`<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>${_docTitle}</title><style>${css}</style></head><body>
<div class="page">${secs.join("\n")}</div>
</body></html>`;
}

/* ════════════════════════════════════════════════════════════════
   MODAL CSS
════════════════════════════════════════════════════════════════ */
const MODAL_CSS=`
.ss-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:300}
.ss-modal{position:fixed;inset:0;background:#fff;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 -8px 40px rgba(0,0,0,.18);z-index:301}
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
/* the sidebar's own handle: no visible separator, still draggable (cursor + hit area only) */
.ss-resize-handle-sidebar,.ss-resize-handle-sidebar:hover,.ss-resize-handle-sidebar.dragging{background:transparent}
.ss-resize-handle-sidebar::after{display:none}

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

.ss-form{flex-shrink:0;overflow-y:auto;padding:18px 20px;background:#fff;border-right:none;min-width:260px}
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
.ss-custom-fields{margin-top:24px;padding-top:16px;border-top:1px solid var(--g200,#E9ECEF)}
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
const FEyeOpen=()=><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;
const FEyeOff=()=><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>;

function FInput({label,fieldKey,value,onChange,placeholder,type="text",autoFilled,hidden,onToggleHide}){
  return(
    <div className="ss-field" style={hidden?{opacity:0.45}:undefined}>
      <label className="ss-label" style={{display:"flex",alignItems:"center",gap:4}}>
        <span>{label}</span>
        {autoFilled&&<span className="ss-autofill-badge">auto-filled</span>}
        {onToggleHide&&<button
          title={hidden?"Show in PDF":"Hide from PDF"}
          onClick={onToggleHide}
          style={{marginLeft:"auto",background:"none",border:"none",cursor:"pointer",padding:"1px 3px",borderRadius:3,color:hidden?"#DC2626":"#9CA3AF",display:"flex",alignItems:"center",flexShrink:0}}
        >{hidden?<FEyeOff/>:<FEyeOpen/>}</button>}
      </label>
      <input
        type={type}
        className="ss-input"
        value={value||""}
        onChange={e=>onChange(fieldKey,e.target.value)}
        placeholder={placeholder||""}
        style={hidden?{background:"var(--g50)",color:"var(--g400)"}:undefined}
      />
    </div>
  );
}

function FTextarea({label,fieldKey,value,onChange,placeholder,rows=3,hidden,onToggleHide}){
  return(
    <div className="ss-field" style={hidden?{opacity:0.45}:undefined}>
      <label className="ss-label" style={{display:"flex",alignItems:"center",gap:4}}>
        <span>{label}</span>
        {onToggleHide&&<button
          title={hidden?"Show in PDF":"Hide from PDF"}
          onClick={onToggleHide}
          style={{marginLeft:"auto",background:"none",border:"none",cursor:"pointer",padding:"1px 3px",borderRadius:3,color:hidden?"#DC2626":"#9CA3AF",display:"flex",alignItems:"center",flexShrink:0}}
        >{hidden?<FEyeOff/>:<FEyeOpen/>}</button>}
      </label>
      <textarea
        className="ss-textarea"
        rows={rows}
        value={value||""}
        onChange={e=>onChange(fieldKey,e.target.value)}
        placeholder={placeholder||""}
        style={hidden?{background:"var(--g50)",color:"var(--g400)"}:undefined}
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

  const toggleHide = (id)=>setCustomFields(prev=>({
    ...prev,
    [sectionId]:(prev[sectionId]||[]).map(r=>r.id===id?{...r,hidden:!r.hidden}:r)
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
        <div key={row.id} className="ss-custom-field-row" style={row.hidden?{opacity:0.45}:undefined}>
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
            onClick={()=>toggleHide(row.id)}
            title={row.hidden?"Show in PDF":"Hide from PDF"}
            style={{background:"none",border:"none",cursor:"pointer",padding:"4px 6px",borderRadius:4,color:row.hidden?"#DC2626":"#9CA3AF",flexShrink:0,alignSelf:"flex-start",marginTop:2,display:"flex",alignItems:"center"}}
          >{row.hidden?<FEyeOff/>:<FEyeOpen/>}</button>
        </div>
      ))}
      <button className="ss-add-field-btn" onClick={addRow}>+ Add Field</button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════
   DRAG-RESIZE HOOK — iframe-safe, no passive listeners
   maxPxFn can be a function (evaluated at drag time) or a number.
   An invisible overlay is injected during drag so the preview
   iframe never swallows mousemove / mouseup events.
════════════════════════════════════════════════════════════════ */
function useDragResize(initialPx, minPx, maxPxFn){
  const [width, setWidth] = useState(initialPx);
  const widthRef   = useRef(initialPx);
  const dragging   = useRef(false);
  const startX     = useRef(0);
  const startW     = useRef(0);
  const handleRef  = useRef(null);
  const overlayRef = useRef(null);

  useEffect(()=>{ widthRef.current = width; },[width]);

  const stopDrag = useCallback(()=>{
    dragging.current = false;
    document.body.style.cursor     = "";
    document.body.style.userSelect = "";
    handleRef.current?.classList.remove("dragging");
    if(overlayRef.current){ overlayRef.current.remove(); overlayRef.current = null; }
  },[]);

  const onMouseDown = useCallback(e=>{
    e.preventDefault();
    dragging.current = true;
    startX.current   = e.clientX;
    startW.current   = widthRef.current;
    document.body.style.cursor     = "col-resize";
    document.body.style.userSelect = "none";
    handleRef.current?.classList.add("dragging");
    const ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:9999;cursor:col-resize";
    document.body.appendChild(ov);
    overlayRef.current = ov;
  },[]);

  useEffect(()=>{
    const onMove = e=>{
      if(!dragging.current) return;
      const maxPx = typeof maxPxFn === "function" ? maxPxFn() : maxPxFn;
      const delta = e.clientX - startX.current;
      const next  = Math.max(minPx, Math.min(maxPx, startW.current + delta));
      widthRef.current = next;
      setWidth(next);
    };
    const onUp = ()=>{ if(dragging.current) stopDrag(); };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup",   onUp);
    return()=>{
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup",   onUp);
    };
  },[stopDrag]);

  return [width, onMouseDown, handleRef];
}

// Downscales+recompresses an uploaded image so saved analyses stay under Catalyst's
// 400KB NoSQL item-size limit (raw camera photos can be several MB as base64).
// Starts at high quality/resolution and only backs off as much as actually needed to
// fit under maxBytes, so most images keep near-original clarity.
function resizeImageFile(file,maxBytes=150000,startDim=1600,minDim=500,startQuality=0.92,minQuality=0.6){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=reject;
    reader.onload=ev=>{
      const img=new Image();
      img.onerror=reject;
      img.onload=()=>{
        let dim=startDim,quality=startQuality;
        const encode=()=>{
          const scale=Math.min(1,dim/Math.max(img.width,img.height));
          const w=Math.max(1,Math.round(img.width*scale));
          const h=Math.max(1,Math.round(img.height*scale));
          const canvas=document.createElement("canvas");
          canvas.width=w;canvas.height=h;
          const ctx=canvas.getContext("2d");
          ctx.imageSmoothingEnabled=true;
          ctx.imageSmoothingQuality="high";
          ctx.drawImage(img,0,0,w,h);
          const dataUrl=canvas.toDataURL("image/jpeg",quality);
          if(dataUrl.length<=maxBytes||(dim<=minDim&&quality<=minQuality)){
            resolve(dataUrl);
            return;
          }
          if(quality>minQuality) quality=Math.max(minQuality,quality-0.07);
          else dim=Math.max(minDim,Math.round(dim*0.85));
          encode();
        };
        encode();
      };
      img.src=ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Empty string and 0 are real values, not "missing" — only null/undefined/"" show as "—".
const specDispVal=v=>(v===""||v===null||v===undefined)?"—":String(v);

// Turns an unlabeled key like "moistureContent" into "Moisture Content" so every
// field is presentable even without an explicit entry in SP_FIELD_LABELS below.
const prettifyKey=k=>k.replace(/^nf_/,"Nutrition: ").replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase()).trim();

const SP_FIELD_LABELS={
  productName:"Product Name",productId:"Product ID / SKU",productCategory:"Product Type / Category",
  countryOfOrigin:"Country of Origin",physicalForm:"Physical Form",color:"Color",taste:"Taste",odor:"Odor",
  appearance:"Appearance",ingredientsOverride:"Ingredients",storage:"Storage",shelfLife:"Shelf Life",
  lotCodeFormat:"Lot Code Format",kosher:"Kosher Status",halal:"Halal Status",vegan:"Vegan Status",
  allergen:"Allergen Status",gluten:"Gluten Status",gmo:"GMO Status",
  fdaRegistration:"FDA Registration",gmpCertification:"GMP Certification",haccpCertification:"HACCP Certification",
  sqfCertification:"SQF Certification",complianceText:"Statement of Compliance",
  moistureContent:"Moisture Content",waterActivity:"Water Activity",pH:"pH",particleSize:"Particle Size",
  bulkDensity:"Bulk Density",approvalName:"Approval Name",approvalTitle:"Approval Title",
  approvalDate:"Approval Date",approvalVersion:"Approval Version",
};

const SECTION_LABELS=Object.fromEntries(SECTIONS.map(s=>[s.id,s.label]));

// Generic row-table diff (used for every editable table in the spec sheet: Micro
// Specs, Heavy Metals, Custom Nutrients, Label Images, Nutrient Profiles, Custom
// Fields, Custom Sections). Identifies rows by idKey, diffs every other field —
// except any in excludeFields (e.g. image data that can't be shown as text).
function diffRowTable(oldRows,newRows,idKey,fieldLabels,excludeFields){
  oldRows=oldRows||[]; newRows=newRows||[];
  const exclude=new Set([idKey,...(excludeFields||[])]);
  const oldIds=new Set(oldRows.map(r=>r[idKey]).filter(Boolean));
  const newIds=new Set(newRows.map(r=>r[idKey]).filter(Boolean));
  const added=[...newIds].filter(id=>!oldIds.has(id));
  const removed=[...oldIds].filter(id=>!newIds.has(id));
  const changed=newRows
    .filter(r=>r[idKey]&&oldIds.has(r[idKey]))
    .flatMap(r=>{
      const prev=oldRows.find(p=>p[idKey]===r[idKey]);
      const keys=new Set([...Object.keys(prev||{}),...Object.keys(r||{})]);
      const fieldChanges=[];
      for(const key of keys){
        if(exclude.has(key)) continue;
        const oldVal=prev?.[key],newVal=r?.[key];
        const normEmpty=v=>(v===undefined||v===null||v==="")?"":v;
        if(normEmpty(oldVal)===normEmpty(newVal)) continue;
        fieldChanges.push({field:fieldLabels?.[key]||prettifyKey(key),oldVal,newVal});
      }
      return fieldChanges.map(fc=>({rowName:r[idKey],...fc}));
    });
  return {added,removed,changed};
}

const rowTableHasChanges=d=>d.added.length||d.removed.length||d.changed.length;

// Diffs a flat key->value map, e.g. sectionsEnabled/fieldsEnabled toggles.
function diffFlatMap(oldObj,newObj,labelFn){
  oldObj=oldObj||{}; newObj=newObj||{};
  const changes=[];
  const keys=new Set([...Object.keys(oldObj),...Object.keys(newObj)]);
  for(const key of [...keys].sort()){
    const oldVal=oldObj[key],newVal=newObj[key];
    if(oldVal===newVal) continue;
    changes.push({field:labelFn?labelFn(key):prettifyKey(key),oldVal,newVal});
  }
  return changes;
}

// Compares the spec sheet's true last-saved state against its current live-edited
// state, so "Show Changes" reads as "what's changed since last save." Covers every
// editable field — simple sp fields, all row-tables, toggles, and custom content.
export function diffSpecSheet(initialState,current){
  const changes=[];
  const oldSp=initialState?.sp||{},newSp=current?.sp||{};
  const keys=new Set([...Object.keys(oldSp),...Object.keys(newSp)]);
  for(const key of [...keys].sort()){
    if(key==="batchRows"){
      const rowDiff=diffRowTable(oldSp.batchRows,newSp.batchRows,"test",{method:"Method",upperLimit:"Upper Limit",results:"Results",hidden:"Hidden from PDF"});
      if(rowTableHasChanges(rowDiff)) changes.push({field:"Microbiological Specifications",rowDiff});
      continue;
    }
    if(key==="heavyMetalRows"){
      const rowDiff=diffRowTable(oldSp.heavyMetalRows,newSp.heavyMetalRows,"param",{method:"Method",limit:"Limit"});
      if(rowTableHasChanges(rowDiff)) changes.push({field:"Heavy Metals",rowDiff});
      continue;
    }
    if(key==="physChemRows"){
      const rowDiff=diffRowTable(oldSp.physChemRows,newSp.physChemRows,"param",{value:"Value"});
      if(rowTableHasChanges(rowDiff)) changes.push({field:"Physical & Chemical Specifications",rowDiff});
      continue;
    }
    if(key==="nf_customNutrients"){
      const rowDiff=diffRowTable(oldSp.nf_customNutrients,newSp.nf_customNutrients,"name",{value:"Value",unit:"Unit"});
      if(rowTableHasChanges(rowDiff)) changes.push({field:"Custom Nutrients",rowDiff});
      continue;
    }
    if(key==="nf_labelImages"){
      const rowDiff=diffRowTable(oldSp.nf_labelImages,newSp.nf_labelImages,"name",{checked:"Shown in PDF"},["dataUrl","id"]);
      if(rowTableHasChanges(rowDiff)) changes.push({field:"Nutrition Label Images",rowDiff});
      continue;
    }
    if(key==="nf_selectedLabels"){
      const oldJoined=(oldSp.nf_selectedLabels||[]).join(", "),newJoined=(newSp.nf_selectedLabels||[]).join(", ");
      if(oldJoined!==newJoined) changes.push({field:"Nutrition Label Style",oldVal:oldJoined,newVal:newJoined});
      continue;
    }
    if(key==="nf_optKeys"){
      const optLabel=k=>OPTIONAL_NUTRIENTS.find(n=>n.key===k)?.label||prettifyKey(k);
      const oldKeys=oldSp.nf_optKeys||[],newKeys=newSp.nf_optKeys||[];
      const added=newKeys.filter(k=>!oldKeys.includes(k)).map(optLabel);
      const removed=oldKeys.filter(k=>!newKeys.includes(k)).map(optLabel);
      if(added.length||removed.length) changes.push({field:"Optional Nutrients Shown",rowDiff:{added,removed,changed:[]}});
      continue;
    }
    const oldVal=oldSp[key],newVal=newSp[key];
    const normEmpty=v=>(v===undefined||v===null||v==="")?"":v;
    if(normEmpty(oldVal)===normEmpty(newVal)) continue;
    changes.push({field:SP_FIELD_LABELS[key]||prettifyKey(key),oldVal,newVal});
  }

  if((initialState?.brand||"")!==(current?.brand||"")) changes.push({field:"Brand",oldVal:initialState?.brand,newVal:current?.brand});
  if((initialState?.specFormat||"")!==(current?.specFormat||"")) changes.push({field:"Spec Format",oldVal:initialState?.specFormat,newVal:current?.specFormat});

  changes.push(...diffFlatMap(initialState?.sectionsEnabled,current?.sectionsEnabled,id=>`Section shown: ${SECTION_LABELS[id]||prettifyKey(id)}`));
  changes.push(...diffFlatMap(initialState?.fieldsEnabled,current?.fieldsEnabled,id=>`Field shown: ${prettifyKey(id)}`));

  const npDiff=diffRowTable(initialState?.nutrientProfiles,current?.nutrientProfiles,"name",{
    cal:"Calories",fat:"Total Fat",satFat:"Sat Fat",transFat:"Trans Fat",chol:"Cholesterol",sodium:"Sodium",
    carbs:"Total Carbs",fiber:"Fiber",tSugar:"Total Sugars",addSugar:"Added Sugars",protein:"Protein",
    vitD:"Vitamin D",calcium:"Calcium",iron:"Iron",potassium:"Potassium",
  });
  if(rowTableHasChanges(npDiff)) changes.push({field:"Nutrient Profiles",rowDiff:npDiff});

  const oldCB=initialState?.customBrand||{},newCB=current?.customBrand||{};
  if((oldCB.name||"")!==(newCB.name||"")) changes.push({field:"Custom Brand Name",oldVal:oldCB.name,newVal:newCB.name});
  if(JSON.stringify(oldCB.logo)!==JSON.stringify(newCB.logo)) changes.push({field:"Custom Brand Logo",complex:true});

  // Product Photo is intentionally excluded: history snapshots never store images
  // (see backend's _strip_image), so comparing against a historical version would
  // always show a false "differs" regardless of whether the photo actually changed.

  // Custom Fields: nested per-section arrays — diff each section's rows separately.
  const oldCF=initialState?.customFields||{},newCF=current?.customFields||{};
  for(const sectionId of new Set([...Object.keys(oldCF),...Object.keys(newCF)])){
    const rowDiff=diffRowTable(oldCF[sectionId],newCF[sectionId],"label",{value:"Value"});
    if(rowTableHasChanges(rowDiff)) changes.push({field:`Custom Fields — ${SECTION_LABELS[sectionId]||prettifyKey(sectionId)}`,rowDiff});
  }

  // Custom Sections: which sections were added/removed/renamed, plus each
  // matching section's own fields diffed separately.
  const oldCS=initialState?.customSections||[],newCS=current?.customSections||[];
  const csDiff=diffRowTable(oldCS,newCS,"id",{label:"Section Name",style:"Layout Style"},["fields"]);
  if(rowTableHasChanges(csDiff)){
    const nameOf=(id,rows)=>rows.find(r=>r.id===id)?.label||"Untitled Section";
    changes.push({field:"Custom Sections",rowDiff:{
      added:csDiff.added.map(id=>nameOf(id,newCS)),
      removed:csDiff.removed.map(id=>nameOf(id,oldCS)),
      changed:csDiff.changed.map(c=>({...c,rowName:nameOf(c.rowName,newCS)})),
    }});
  }
  newCS.forEach(cs=>{
    const prevCS=oldCS.find(p=>p.id===cs.id);
    if(!prevCS) return; // brand-new section — already covered above
    const rowDiff=diffRowTable(prevCS.fields,cs.fields,"label",{value:"Value"});
    if(rowTableHasChanges(rowDiff)) changes.push({field:`Custom Section Fields — ${cs.label||"Untitled Section"}`,rowDiff});
  });

  return changes;
}

// Click-to-edit title, mirroring the main page's InlineTitle (duplicated locally to
// avoid a circular import — App.jsx already imports from this file).
function SsInlineTitle({value,onChange,placeholder}){
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState(value);
  useEffect(()=>{setDraft(value);},[value]);
  const commit=()=>{setEditing(false);onChange?.(draft.trim()||"");};
  if(editing){
    return(
      <input
        autoFocus
        value={draft}
        onChange={e=>setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e=>{if(e.key==="Enter")commit();if(e.key==="Escape"){setDraft(value);setEditing(false);}}}
        placeholder={placeholder}
        style={{background:"rgba(255,255,255,.1)",border:"1.5px solid #FCD34D",borderRadius:5,color:"#fff",fontFamily:"'IBM Plex Sans',sans-serif",fontSize:15,fontWeight:700,padding:"4px 8px",outline:"none",minWidth:0}}
      />
    );
  }
  return(
    <span style={{display:"flex",alignItems:"center",gap:6,cursor:onChange?"pointer":"default",minWidth:0}} onClick={()=>onChange&&setEditing(true)}>
      <span style={{fontSize:15,fontWeight:700,color:"#F9FAFB",fontFamily:"'IBM Plex Sans',sans-serif",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{value||placeholder}</span>
      {onChange&&<span style={{fontSize:12,color:"#6B7280",flexShrink:0}}>✎</span>}
    </span>
  );
}

/* ════════════════════════════════════════════════════════════════
   MAIN COMPONENT
════════════════════════════════════════════════════════════════ */
function SpecSheetModal({ings,onClose,initialState,onStateChange,onSave,scenarioData,analysisName="",onRename=null,onOpenHistory=null,analysisId=null,currentUser=null}){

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

  const [userMenuOpen,    setUserMenuOpen]     = useState(false);
  const [brand,           setBrand]           = useState(initialState?.brand||"brewglitter");
  const [specFormat,      setFmt]             = useState(initialState?.specFormat||"sales");
  const [activeSection,   setActiveSection]   = useState("productInfo");
  const [sectionsEnabled, setSectionsEnabled] = useState(initialState?.sectionsEnabled||{...DEFAULT_SECTIONS_ENABLED});
  const [img,             setImg]             = useState(initialState?.img||null);
  const [customBrand,     setCustomBrand]     = useState(initialState?.customBrand||{name:"",logo:null});
  const [nfInputMode,     setNfInputMode]     = useState(()=>{const m=initialState?.nfInputMode||"profile";return m==="image"?"profile":m;});
  const [isPoppedOut,     setIsPoppedOut]     = useState(false);
  const [previewVisible,  setPreviewVisible]  = useState(true);
  const [saveLabel,       setSaveLabel]       = useState("Save");
  const [isSaving,        setIsSaving]        = useState(false);
  const [lastSavedAt,     setLastSavedAt]     = useState(null);
  const [printError,      setPrintError]      = useState("");
  const [nutrientProfiles,setNutrientProfiles]= useState(
    initialState?.nutrientProfiles||(ings||[]).map(i=>blankNP(i.name||""))
  );
  const [customFields,    setCustomFields]    = useState(initialState?.customFields||{});
  const [customSections,  setCustomSections]  = useState(initialState?.customSections||[]);
  const [fieldsEnabled,   setFieldsEnabled]   = useState(initialState?.fieldsEnabled||{});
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

  // sections pane: defaults to 260px to match the main page's sidebar width exactly
  // (no visible width jump when opening/closing the Spec Sheet Builder).
  // max = totalW minus preview minus form min (260) minus 2 handles (10)
  const [sectW, onSectDrag, sectHandleRef] = useDragResize(260, 140, ()=>totalW - (previewVisible ? previewW : 0) - 260 - 10);
  // form pane width = leftHalf - sectW - handle (5px), clamped
  // We don't resize form separately; it fills remaining left space.
  // preview pane: starts at halfW, can only shrink toward right (min 200px)
  // The handle is between form and preview.
  // Dragging RIGHT increases handle position → preview shrinks.
  // We track previewW; dragging the handle right = previewW decreases.
  // preview pane drag — dragging right shrinks preview; closes at 25% screen width
  const [previewW, setPreviewW] = useState(halfW);
  const previewWRef    = useRef(halfW);
  const pvDragging     = useRef(false);
  const pvStartX       = useRef(0);
  const pvStartW       = useRef(0);
  const pvHandleRef    = useRef(null);
  const pvOverlayRef   = useRef(null);

  useEffect(()=>{ previewWRef.current = previewW; },[previewW]);

  const stopPvDrag = useCallback(()=>{
    pvDragging.current = false;
    document.body.style.cursor     = "";
    document.body.style.userSelect = "";
    pvHandleRef.current?.classList.remove("dragging");
    if(pvOverlayRef.current){ pvOverlayRef.current.remove(); pvOverlayRef.current = null; }
  },[]);

  const onPvMouseDown = useCallback(e=>{
    e.preventDefault();
    pvDragging.current = true;
    pvStartX.current   = e.clientX;
    pvStartW.current   = previewWRef.current;
    document.body.style.cursor     = "col-resize";
    document.body.style.userSelect = "none";
    pvHandleRef.current?.classList.add("dragging");
    const ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:9999;cursor:col-resize";
    document.body.appendChild(ov);
    pvOverlayRef.current = ov;
  },[]);

  useEffect(()=>{
    const onMove = e=>{
      if(!pvDragging.current) return;
      const delta = e.clientX - pvStartX.current;
      // dragging right = positive delta = preview shrinks
      const next  = Math.max(200, Math.min(totalW - sectW - 260 - 10, pvStartW.current - delta));
      const threshold = Math.floor(window.innerWidth * 0.25);
      if(next <= threshold){
        stopPvDrag();
        setPreviewVisible(false);
        return;
      }
      previewWRef.current = next;
      setPreviewW(next);
    };
    const onUp = ()=>{ if(pvDragging.current) stopPvDrag(); };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup",   onUp);
    return()=>{
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup",   onUp);
    };
  },[stopPvDrag, sectW]);

  const [sp,setSp]=useState(()=>{
    const raw=initialState?.sp||{};
    const merged={
      productName:      scenarioData?.productName||"",
      productId:        scenarioData?.productId||"",
      productCategory:  scenarioData?.productCategory||"",
      countryOfOrigin:"",
      physicalForm:"",color:"",taste:"Sweet",odor:"Sweet",appearance:"",
      ingredientsOverride:"",
      storage:"Store in a tightly sealed container, away from direct sunlight, moisture, heat, and freezing temperatures.",
      shelfLife:"Minimum 12–18 months from manufacture date under proper storage conditions.",
      lotCodeFormat:"YYMMDD (Year, Month, Day of manufacture)",
      kosher:"Can be added to Kosher Certificate upon request",
      halal:"Halal",
      vegan:"This product is not suitable for Vegan & Vegetarian diets.",
      allergen:"This product does not contain any Major Food Allergens (as defined in the Food Allergen Labeling and Consumer Protection Act)",
      gluten:"Gluten Free",gmo:"Non-GMO",
      fdaRegistration:"certified",gmpCertification:"certified",haccpCertification:"certified",
      sqfCertification:"Certified - Level III",complianceText:"",
      moistureContent:"",waterActivity:"",pH:"",particleSize:"",bulkDensity:"",
      approvalName:"",approvalTitle:"",approvalDate:"",approvalVersion:"1.0",
      nf_servingSize:"100 grams (100g)",nf_servingWeightG:"",nf_servings:"~113",
      nf_directCalories:"",nf_directTotalFat:"",nf_directSatFat:"",nf_directTransFat:"",
      nf_directCholesterol:"",nf_directSodium:"",nf_directTotalCarb:"",nf_directFiber:"",
      nf_directSugars:"",nf_directAddedSugars:"",nf_directProtein:"",nf_directVitD:"",
      nf_directCalcium:"",nf_directIron:"",nf_directPotassium:"",
      nf_showIngredientCanada:false,
      nf_selectedLabels:["vertical"],
      nf_optKeys:[],
      nf_customNutrients:[],
      nf_labelScale:100,
      nf_labelImages:[],
      batchRows:DEFAULT_BATCH,heavyMetalRows:DEFAULT_HM,
      ...raw,
      /* migration: old nf_labelType string → nf_selectedLabels array */
      ...(raw.nf_selectedLabels?{}:{nf_selectedLabels:raw.nf_labelType?[raw.nf_labelType]:["vertical"]}),
      /* migration: old single nf_labelImage → nf_labelImages array */
      ...(raw.nf_labelImages?{}:{nf_labelImages:raw.nf_labelImage?[{id:"legacy",dataUrl:raw.nf_labelImage,name:"Uploaded Label",checked:true}]:[]}),
    };
    return merged;
  });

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
    onStateChange?.({brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,fieldsEnabled});
  },[brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,fieldsEnabled,onStateChange]);

  /* stable setters */
  const set=useCallback((k,v)=>setSp(p=>({...p,[k]:v})),[]);
  const setWithFlag=useCallback((k,v)=>{
    const flagMap={productName:"_userEditedProductName",productId:"_userEditedProductId",productCategory:"_userEditedProductCategory"};
    setSp(p=>({...p,[k]:v,...(flagMap[k]?{[flagMap[k]]:true}:{})}));
  },[]);

  const calcNF=useMemo(()=>{
    const optNutrients=Object.fromEntries((sp.nf_optKeys||[]).map(k=>[k,sp[`nf_opt_${k}`]||""]));
    const servText=(()=>{
      const wg=parseFloat(sp.nf_servingWeightG);
      return(Number.isFinite(wg)&&wg>0)?`${wg}g`:sp.nf_servingSize;
    })();
    return nfInputMode==="direct"
      ?buildDirectNF(sp,optNutrients)
      :calcNutritionFromProfiles(ings,nutrientProfiles,servText);
  },[ings,nutrientProfiles,sp,nfInputMode]);

  const spWithNf=useMemo(()=>({...sp,_nfFields:calcNF?.fields||{},_nfOptKeys:sp.nf_optKeys||[],imageDataUrl:img}),[sp,calcNF,img]);

  const previewHTML=useMemo(()=>
    buildSpecHTML(brand,spWithNf,ings,customBrand,[],specFormat,sectionsEnabled,customFields,customSections,sp.nf_selectedLabels||["vertical"],{},sp.nf_labelImages||[],fieldsEnabled,analysisName),
    [brand,spWithNf,ings,customBrand,specFormat,sectionsEnabled,customFields,customSections,sp.nf_selectedLabels,sp.nf_labelImages,fieldsEnabled,analysisName]);

  const iframeRef=useRef(null);
  const lastPreviewHeadRef=useRef(null);

  // Update the preview iframe's <body> in place instead of swapping `srcDoc` on every
  // keystroke — assigning srcDoc forces a full navigation/reload of the iframe (visible
  // flash, lost scroll position). The <head>/CSS only actually changes when brand or
  // format changes, so only do a full document rewrite then; otherwise patch the body.
  useEffect(()=>{
    const iframe=iframeRef.current;
    if(!iframe)return;
    const doc=iframe.contentDocument||iframe.contentWindow?.document;
    if(!doc)return;
    const headMatch=previewHTML.match(/<head[^>]*>([\s\S]*?)<\/head>/);
    const bodyMatch=previewHTML.match(/<body[^>]*>([\s\S]*)<\/body>/);
    const headHTML=headMatch?headMatch[1]:"";
    const bodyHTML=bodyMatch?bodyMatch[1]:previewHTML;
    const needsFullReload=lastPreviewHeadRef.current===null||lastPreviewHeadRef.current!==headHTML||!doc.body;
    if(needsFullReload){
      doc.open(); doc.write(previewHTML); doc.close();
      lastPreviewHeadRef.current=headHTML;
    }else{
      doc.body.innerHTML=bodyHTML;
    }
  },[previewHTML]);

  const prevSectionRef=useRef(activeSection);

  /* ── auto-scroll preview only when section changes, not on every keystroke ── */
  useEffect(()=>{
    if(activeSection===prevSectionRef.current)return;
    prevSectionRef.current=activeSection;
    const iframe=iframeRef.current;
    if(!iframe)return;
    const scroll=()=>{
      try{
        const doc=iframe.contentDocument||iframe.contentWindow?.document;
        if(!doc)return;
        const anchor=doc.getElementById(`sec-${activeSection}`);
        if(anchor)anchor.scrollIntoView({behavior:"smooth",block:"start"});
      }catch(_){}
    };
    const t=setTimeout(scroll,150);
    return()=>clearTimeout(t);
  },[activeSection]);

  /* ── print: requires approver name ── */
  const doPrint=useCallback(async()=>{
    if(!sp.approvalName?.trim()){
      setPrintError("Approver name is required before printing. Please fill in Final Approval & Authorization.");
      setActiveSection("approval");
      setSectionsEnabled(p=>p.approval?p:{...p,approval:true});
      setTimeout(()=>setPrintError(""),5000);
      return;
    }
    setPrintError("");
    // Inline all relative image URLs as base64 so they resolve inside a blob: URL
    const toBase64=async(url)=>{
      try{
        const res=await fetch(url);
        const b=await res.blob();
        return await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(b);});
      }catch{return url;}
    };
    let html=previewHTML;
    const matches=[...html.matchAll(/src="([^"]+)"/g)];
    const seen=new Map();
    for(const m of matches){
      const src=m[1];
      if(src.startsWith("data:"))continue;
      if(!seen.has(src))seen.set(src,await toBase64(src));
      html=html.split(`src="${src}"`).join(`src="${seen.get(src)}"`);
    }
    const selfPrint=html.replace("</body>","<script>window.onload=function(){setTimeout(function(){window.print();},300);}<\/script></body>");
    const blob=new Blob([selfPrint],{type:"text/html;charset=utf-8"});
    const blobUrl=URL.createObjectURL(blob);
    const pw=window.open(blobUrl,"_blank");
    if(!pw){URL.revokeObjectURL(blobUrl);setPrintError("Pop-up blocked — please allow pop-ups for this site.");return;}
    setTimeout(()=>URL.revokeObjectURL(blobUrl),10000);
  },[sp.approvalName,previewHTML]);

  /* ── explicit save button — persists to backend via onSave ── */
  const doSave=useCallback(async()=>{
    const newState={brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,fieldsEnabled,_savedAt:Date.now()};
    onStateChange?.(newState);
    if(onSave){
      setIsSaving(true);
      setSaveLabel("Saving...");
      try{
        await onSave(newState);
        setSaveLabel("✓ Saved");
        setLastSavedAt(Date.now());
      }catch(e){
        const msg=String(e?.message||"Error");
        setSaveLabel("⚠ "+(msg.length>22?msg.slice(0,22)+"…":msg));
      }
      setIsSaving(false);
    }else{
      setSaveLabel("✓ Applied");
      setLastSavedAt(Date.now());
    }
    setTimeout(()=>setSaveLabel("Save"),2500);
  },[brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,fieldsEnabled,onStateChange,onSave]);

  /* ── pop-out ── */
  const doPopOut=useCallback(()=>{
    try{localStorage.setItem(POPOUT_KEY,JSON.stringify({brand,specFormat,sectionsEnabled,img,customBrand,nfInputMode,nutrientProfiles,sp,customFields,customSections,fieldsEnabled,ings,timestamp:Date.now()}));}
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

  const handleImg=useCallback(e=>{const f=e.target.files?.[0];if(!f)return;resizeImageFile(f).then(setImg);},[]);
  const toggleSection=useCallback(id=>setSectionsEnabled(p=>({...p,[id]:!p[id]})),[]);

  const TOPBAR_H=50;

  const isAutoFilled=(k)=>{
    const map={productName:"_userEditedProductName",productId:"_userEditedProductId",productCategory:"_userEditedProductCategory"};
    return scenarioData?.[k]&&!sp[map[k]];
  };

  /* ── field visibility helper — returns hidden + onToggleHide props for FInput/FTextarea ── */
  const fv=(fieldKey)=>({
    hidden: fieldsEnabled[fieldKey]===false,
    onToggleHide: ()=>setFieldsEnabled(p=>({...p,[fieldKey]:p[fieldKey]===false?undefined:false})),
  });

  /* ── form renderer ── */
  const renderForm=()=>{
    const SectionTitle=({children,style={}})=>(
      <div className="ss-section-title" style={style}>
        {children}
      </div>
    );
    switch(activeSection){
      case "productInfo":return(<>
        <SectionTitle>Product Information</SectionTitle>
        <div className="ss-field">
          <label className="ss-label">Product Name</label>
          <div className="ss-input" style={{background:"var(--g100)",borderColor:"var(--g200)",color:"var(--g500)",cursor:"not-allowed"}}>{sp.productName||<em style={{color:"var(--g400)"}}>Set in main form</em>}</div>
        </div>
        <div className="ss-field">
          <label className="ss-label">Product ID / SKU</label>
          <div className="ss-input" style={{background:"var(--g100)",borderColor:"var(--g200)",color:"var(--g500)",cursor:"not-allowed"}}>{sp.productId||<em style={{color:"var(--g400)"}}>Set in main form</em>}</div>
        </div>
        <div className="ss-field">
          <label className="ss-label">Product Type / Category</label>
          <div className="ss-input" style={{background:"var(--g100)",borderColor:"var(--g200)",color:"var(--g500)",cursor:"not-allowed"}}>{sp.productCategory||<em style={{color:"var(--g400)"}}>Set in main form</em>}</div>
        </div>
        <div className="ss-field">
          <label className="ss-label">Product Image</label>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            {img
              ?<img src={img} style={{width:72,height:72,objectFit:"cover",borderRadius:6,border:"1px solid var(--g200)"}}/>
              :<div style={{width:72,height:72,background:"var(--g100)",border:"2px dashed var(--g300)",borderRadius:6,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>📷</div>}
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <label className="ss-btn ss-btn-blue" style={{cursor:"pointer"}}>
                Upload Image
                <input type="file" accept="image/*" style={{display:"none"}} onChange={handleImg}/>
              </label>
              {img&&<button onClick={()=>setImg(null)} className="ss-btn" style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA"}}>Remove</button>}
            </div>
          </div>
        </div>

        {[
          {label:"Made in US",     fieldKey:"madeInUS",     logo:madeInUSBanner},
          {label:"Packaged in US", fieldKey:"packagedInUS", logo:packagedInUSBanner},
        ].map(({label,fieldKey,logo})=>(
          <div className="ss-field" key={fieldKey}>
            <label className="ss-label">{label}</label>
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              {["yes","no"].map(opt=>{
                const active=sp[fieldKey]===opt;
                const c=opt==="yes"
                  ?{bg:"#DCFCE7",border:"#16A34A",color:"#15803D"}
                  :{bg:"#F1F5F9",border:"#94A3B8",color:"#475569"};
                return(
                  <button key={opt} onClick={()=>set(fieldKey,active?null:opt)} style={{padding:"5px 16px",fontSize:11,fontWeight:600,borderRadius:4,cursor:"pointer",border:`1.5px solid ${active?c.border:"var(--g200)"}`,background:active?c.bg:"var(--g50)",color:active?c.color:"var(--g500)",transition:"all .12s"}}>
                    {opt==="yes"?"Yes":"No"}
                  </button>
                );
              })}
              {sp[fieldKey]==="yes"&&(
                <img src={logo} alt={label} style={{height:36,width:"auto",objectFit:"contain",borderRadius:4,border:"1px solid var(--g200)",padding:"2px 6px",background:"#fff"}}/>
              )}
            </div>
          </div>
        ))}

        <CustomFieldRows sectionId="productInfo" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "description":return(<>
        <SectionTitle>Product Description</SectionTitle>
        <FTextarea label="Description / Appearance" fieldKey="appearance" value={sp.appearance} onChange={set} placeholder="Describe the product…" {...fv("appearance")}/>
        <FInput label="Physical Form" fieldKey="physicalForm" value={sp.physicalForm} onChange={set} placeholder="e.g. Free-flowing granular sugar" {...fv("physicalForm")}/>
        <FInput label="Color" fieldKey="color" value={sp.color} onChange={set} placeholder="e.g. Brown" {...fv("color")}/>
        <FInput label="Taste" fieldKey="taste" value={sp.taste} onChange={set} placeholder="e.g. Sweet, chocolate" {...fv("taste")}/>
        <FInput label="Odor" fieldKey="odor" value={sp.odor} onChange={set} placeholder="e.g. Sweet, chocolate" {...fv("odor")}/>
        <CustomFieldRows sectionId="description" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "ingredients":return(<>
        <SectionTitle>Ingredients</SectionTitle>
        <div style={{fontSize:11,color:"var(--g500)",marginBottom:8}}>Auto-filled from recipe matrix. Override below if needed.</div>
        <div style={{background:"var(--g50)",border:"1px solid var(--g200)",borderRadius:4,padding:"8px 10px",fontFamily:"'IBM Plex Mono',monospace",fontSize:12,color:"var(--g700)",marginBottom:12,lineHeight:1.6}}>
          {(ings||[]).filter(i=>i.name?.trim()).map(i=>i.name.trim()).join(", ")||"No ingredients in recipe matrix"}
        </div>
        <FTextarea label="Ingredients Override (leave blank to use recipe matrix)" fieldKey="ingredientsOverride" value={sp.ingredientsOverride} onChange={set} placeholder="Override here if needed…" {...fv("ingredientsOverride")}/>
        <CustomFieldRows sectionId="ingredients" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "physChem":return(<>
        <SectionTitle>Physical & Chemical Specifications</SectionTitle>
        <FInput label="Moisture Content" fieldKey="moistureContent" value={sp.moistureContent} onChange={set} placeholder="e.g. ≤ 0.5%" {...fv("moistureContent")}/>
        <FInput label="Water Activity (Aw)" fieldKey="waterActivity" value={sp.waterActivity} onChange={set} placeholder="e.g. ≤ 0.55" {...fv("waterActivity")}/>
        <FInput label="pH (10% solution)" fieldKey="pH" value={sp.pH} onChange={set} placeholder="e.g. 5.0–7.0" {...fv("pH")}/>
        <FInput label="Particle Size" fieldKey="particleSize" value={sp.particleSize} onChange={set} placeholder="e.g. 20–40 mesh" {...fv("particleSize")}/>
        <FInput label="Bulk Density" fieldKey="bulkDensity" value={sp.bulkDensity} onChange={set} placeholder="e.g. 0.70–0.85 g/mL" {...fv("bulkDensity")}/>
        <CustomFieldRows sectionId="physChem" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "micro":return(<>
        <SectionTitle>Microbiological Specifications</SectionTitle>
        <div className="ss-table-wrap">
          <table className="ss-inline-table">
            <thead><tr>{["Test","Method","Upper Limit","Results"].map(h=><th key={h}>{h}</th>)}<th style={{width:36}}/></tr></thead>
            <tbody>{(sp.batchRows||DEFAULT_BATCH).map((row,i)=>(
              <tr key={i} style={row.hidden?{opacity:0.4}:undefined}>{["test","method","upperLimit","results"].map(k=>(
                <td key={k}><input className="ss-input" style={{fontSize:11,padding:"4px 6px"}} value={row[k]||""} onChange={e=>{const a=[...(sp.batchRows||DEFAULT_BATCH)];a[i]={...a[i],[k]:e.target.value};set("batchRows",a);}}/></td>
              ))}<td style={{textAlign:"center"}}>
                <button title={row.hidden?"Show in PDF":"Hide from PDF"} onClick={()=>{const a=[...(sp.batchRows||DEFAULT_BATCH)];a[i]={...a[i],hidden:!a[i].hidden};set("batchRows",a);}} style={{background:"none",border:"none",cursor:"pointer",padding:"3px 5px",borderRadius:3,color:row.hidden?"#DC2626":"#9CA3AF",display:"inline-flex",alignItems:"center"}}>{row.hidden?<FEyeOff/>:<FEyeOpen/>}</button>
              </td></tr>
            ))}</tbody>
          </table>
        </div>
        <button onClick={()=>set("batchRows",[...(sp.batchRows||DEFAULT_BATCH),{test:"",method:"",upperLimit:"",results:""}])} className="ss-btn" style={{marginTop:8,background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)"}}>+ Add Row</button>
      </>);

      case "heavyMetals":return(<>
        <SectionTitle>Heavy Metals Specifications</SectionTitle>
        <div className="ss-table-wrap">
          <table className="ss-inline-table">
            <thead><tr>{["Parameter","Method","Upper Limit"].map(h=><th key={h}>{h}</th>)}<th style={{width:36}}/></tr></thead>
            <tbody>{(sp.heavyMetalRows||DEFAULT_HM).map((row,i)=>(
              <tr key={i} style={row.hidden?{opacity:0.4}:undefined}>{["param","method","limit"].map(k=>(
                <td key={k}><input className="ss-input" style={{fontSize:11,padding:"4px 6px"}} value={row[k]||""} onChange={e=>{const a=[...(sp.heavyMetalRows||DEFAULT_HM)];a[i]={...a[i],[k]:e.target.value};set("heavyMetalRows",a);}}/></td>
              ))}<td style={{textAlign:"center"}}>
                <button title={row.hidden?"Show in PDF":"Hide from PDF"} onClick={()=>{const a=[...(sp.heavyMetalRows||DEFAULT_HM)];a[i]={...a[i],hidden:!a[i].hidden};set("heavyMetalRows",a);}} style={{background:"none",border:"none",cursor:"pointer",padding:"3px 5px",borderRadius:3,color:row.hidden?"#DC2626":"#9CA3AF",display:"inline-flex",alignItems:"center"}}>{row.hidden?<FEyeOff/>:<FEyeOpen/>}</button>
              </td></tr>
            ))}</tbody>
          </table>
        </div>
        <button onClick={()=>set("heavyMetalRows",[...(sp.heavyMetalRows||DEFAULT_HM),{param:"",method:"",limit:""}])} className="ss-btn" style={{marginTop:8,background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)"}}>+ Add Row</button>
      </>);

      case "allergen":return(<>
        <SectionTitle>Allergen, Dietary & Regulatory Status</SectionTitle>
        <FTextarea label="Allergen Status" fieldKey="allergen" value={sp.allergen} onChange={set} rows={2} {...fv("allergen")}/>
        <FInput label="Gluten Status" fieldKey="gluten" value={sp.gluten} onChange={set} placeholder="e.g. Gluten Free" {...fv("gluten")}/>
        <FInput label="GMO Status" fieldKey="gmo" value={sp.gmo} onChange={set} placeholder="e.g. Non-GMO" {...fv("gmo")}/>
        {[
          {label:"Vegan Status", fieldKey:"vegan"},
          {label:"Kosher Status", fieldKey:"kosher"},
          {label:"Halal Status",  fieldKey:"halal"},
        ].map(({label,fieldKey})=>{
          const {hidden,onToggleHide}=fv(fieldKey);
          return(
            <div className="ss-field" key={fieldKey} style={hidden?{opacity:0.45}:undefined}>
              <label className="ss-label" style={{display:"flex",alignItems:"center",gap:4}}>
                <span>{label}</span>
                <button title={hidden?"Show in PDF":"Hide from PDF"} onClick={onToggleHide}
                  style={{marginLeft:"auto",background:"none",border:"none",cursor:"pointer",padding:"1px 3px",borderRadius:3,color:hidden?"#DC2626":"#9CA3AF",display:"flex",alignItems:"center",flexShrink:0}}
                >{hidden?<FEyeOff/>:<FEyeOpen/>}</button>
              </label>
              <div style={{display:"flex",gap:6}}>
                {["yes","no","upon_request"].map(opt=>{
                  const active=sp[fieldKey]===opt;
                  const colors={
                    yes:   {bg:"#DCFCE7",border:"#16A34A",color:"#15803D"},
                    no:    {bg:"#FEF2F2",border:"#DC2626",color:"#B91C1C"},
                    upon_request:{bg:"#EFF6FF",border:"#2563EB",color:"#1D4ED8"},
                  };
                  const c=colors[opt];
                  const display=opt==="upon_request"?"Upon Request":opt.charAt(0).toUpperCase()+opt.slice(1);
                  return(
                    <button key={opt} onClick={()=>set(fieldKey,active?null:opt)}
                      style={{padding:"5px 12px",fontSize:11,fontWeight:600,borderRadius:4,cursor:"pointer",border:`1.5px solid ${active?c.border:"var(--g200)"}`,background:active?c.bg:"var(--g50)",color:active?c.color:"var(--g500)",transition:"all .12s"}}
                    >{display}</button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <CustomFieldRows sectionId="allergen" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "nutrition":return(<>
        <SectionTitle>Nutrition Facts</SectionTitle>

        {/* Label Format — multi-select checkboxes */}
        <div className="ss-field" style={{marginBottom:14}}>
          <label className="ss-label">Label Formats (check all to include in spec sheet)</label>
          <div style={{display:"flex",flexDirection:"column",gap:7,marginTop:4}}>
            {NF_LABEL_TYPES.map(t=>{
              const checked=(sp.nf_selectedLabels||["vertical"]).includes(t.value);
              return(
                <label key={t.value} style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:12,color:"var(--g700)",userSelect:"none"}}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={()=>{
                      const cur=sp.nf_selectedLabels||["vertical"];
                      set("nf_selectedLabels",checked?cur.filter(x=>x!==t.value):[...cur,t.value]);
                    }}
                    style={{width:15,height:15,accentColor:"#2563EB",cursor:"pointer",flexShrink:0}}
                  />
                  {t.label}
                </label>
              );
            })}
          </div>
        </div>

        {/* Input Mode Tabs — only profile / direct now */}
        <div className="ss-mode-toggle">
          <button className={nfInputMode==="profile"?"active":""} onClick={()=>setNfInputMode("profile")}>Profile Table</button>
          <button className={nfInputMode==="direct"?"active":""} onClick={()=>setNfInputMode("direct")}>Direct Entry</button>
        </div>

        <FInput label="Serving Size (label display)" fieldKey="nf_servingSize" value={sp.nf_servingSize} onChange={set} placeholder="e.g. 1/2 cup or 100 grams (100g)"/>
        <FInput label="Weight per serving (g) — for calculation" fieldKey="nf_servingWeightG" value={sp.nf_servingWeightG} onChange={set} placeholder="e.g. 56  (leave blank if grams in serving size above)"/>
        <FInput label="Servings Per Container" fieldKey="nf_servings" value={sp.nf_servings} onChange={set} placeholder="e.g. ~113"/>

        {nfInputMode==="profile"?(<>
          <div style={{fontSize:11,color:"var(--g500)",marginBottom:6}}>Enter per-100g values for each ingredient</div>
          <div className="nf-profile-table" style={{maxHeight:"38vh"}}>
            <table>
              <thead><tr><th className="sticky-left" style={{minWidth:180}}>Ingredient</th><th style={{minWidth:80,textAlign:"right"}}>Formula %</th>{NUTRIENT_PROFILE_FIELDS.map(f=><th key={f.key} style={{minWidth:72}}>{f.label}{f.unit?` (${f.unit})`:""}</th>)}</tr></thead>
              <tbody>{(ings||[]).filter(i=>i.name?.trim()).map((ing,idx)=>{
                const pr=nutrientProfiles.find(p=>p.name?.trim().toLowerCase()===ing.name.trim().toLowerCase())||blankNP(ing.name);
                return(<tr key={`np-${idx}`}>
                  <td className="sticky-left">{ing.name}</td>
                  <td style={{textAlign:"right",fontFamily:"monospace",fontSize:10,color:"var(--g500)"}}>{parseFloat(((parseFloat(ing.pct)||0)*100).toFixed(4))}%</td>
                  {NUTRIENT_PROFILE_FIELDS.map(f=>(
                    <td key={f.key}>
                      <input type="number" value={pr[f.key]??""} onChange={e=>{
                        const name=ing.name.trim().toLowerCase();
                        setNutrientProfiles(prev=>{
                          const exists=prev.some(p=>p.name?.trim().toLowerCase()===name);
                          if(exists)return prev.map(p=>p.name?.trim().toLowerCase()===name?{...p,[f.key]:e.target.value}:p);
                          return[...prev,{...blankNP(ing.name),[f.key]:e.target.value}];
                        });
                      }} style={{width:70,background:"#FFFBEB",border:"1.5px solid #FCD34D",borderRadius:3,color:"#111827",fontFamily:"'IBM Plex Sans',sans-serif",fontSize:11,padding:"4px 5px",outline:"none",textAlign:"right"}}/>
                    </td>
                  ))}
                </tr>);
              })}</tbody>
            </table>
          </div>
        </>):(
          /* ── Direct Entry — label-mirroring layout ── */
          <div style={{border:"1.5px solid #D1D5DB",borderRadius:6,overflow:"hidden",marginBottom:4}}>
            <div style={{background:"#F9FAFB",borderBottom:"1.5px solid #D1D5DB",padding:"8px 12px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span style={{fontSize:13,fontWeight:800,color:"#111"}}>Calories</span>
              <input type="number" className="ss-input" value={sp.nf_directCalories||""} onChange={e=>set("nf_directCalories",e.target.value)}
                style={{width:80,textAlign:"right",fontSize:18,fontWeight:900,padding:"3px 8px"}} placeholder="0"/>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"5px 12px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,fontWeight:700,flex:1}}>Total Fat</span>
              <input type="number" className="ss-input" value={sp.nf_directTotalFat||""} onChange={e=>set("nf_directTotalFat",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"4px 12px 4px 28px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,flex:1}}>Saturated Fat</span>
              <input type="number" className="ss-input" value={sp.nf_directSatFat||""} onChange={e=>set("nf_directSatFat",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"4px 12px 4px 28px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,fontStyle:"italic",flex:1}}>Trans Fat</span>
              <input type="number" className="ss-input" value={sp.nf_directTransFat||""} onChange={e=>set("nf_directTransFat",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"5px 12px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,fontWeight:700,flex:1}}>Cholesterol</span>
              <input type="number" className="ss-input" value={sp.nf_directCholesterol||""} onChange={e=>set("nf_directCholesterol",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>mg</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"5px 12px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,fontWeight:700,flex:1}}>Sodium</span>
              <input type="number" className="ss-input" value={sp.nf_directSodium||""} onChange={e=>set("nf_directSodium",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>mg</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"5px 12px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,fontWeight:700,flex:1}}>Total Carbohydrate</span>
              <input type="number" className="ss-input" value={sp.nf_directTotalCarb||""} onChange={e=>set("nf_directTotalCarb",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"4px 12px 4px 28px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,flex:1}}>Dietary Fiber</span>
              <input type="number" className="ss-input" value={sp.nf_directFiber||""} onChange={e=>set("nf_directFiber",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"4px 12px 4px 28px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,flex:1}}>Total Sugars</span>
              <input type="number" className="ss-input" value={sp.nf_directSugars||""} onChange={e=>set("nf_directSugars",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"1px solid #E5E7EB",padding:"4px 12px 4px 42px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,flex:1}}>Includes Added Sugars</span>
              <input type="number" className="ss-input" value={sp.nf_directAddedSugars||""} onChange={e=>set("nf_directAddedSugars",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{borderBottom:"4px solid #111",padding:"5px 12px",display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,fontWeight:700,flex:1}}>Protein</span>
              <input type="number" className="ss-input" value={sp.nf_directProtein||""} onChange={e=>set("nf_directProtein",e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>g</span>
            </div>
            <div style={{background:"#F9FAFB",padding:"4px 0"}}>
              {[["Vitamin D","nf_directVitD","mcg"],["Calcium","nf_directCalcium","mg"],["Iron","nf_directIron","mg"],["Potassium","nf_directPotassium","mg"]].map(([label,k,unit])=>(
                <div key={k} style={{padding:"3px 12px",display:"flex",alignItems:"center",gap:8,borderBottom:"1px solid #E5E7EB"}}>
                  <span style={{fontSize:11,flex:1}}>{label}</span>
                  <input type="number" className="ss-input" value={sp[k]||""} onChange={e=>set(k,e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/><span style={{fontSize:11,color:"var(--g500)"}}>{unit}</span>
                </div>
              ))}
              {(sp.nf_optKeys||[]).map(k=>{
                const n=OPTIONAL_NUTRIENTS.find(x=>x.key===k);
                if(!n)return null;
                return(
                  <div key={k} style={{padding:"3px 12px",display:"flex",alignItems:"center",gap:8,borderBottom:"1px solid #E5E7EB"}}>
                    <span style={{fontSize:11,flex:1}}>{n.label}</span>
                    <input type="number" className="ss-input" value={sp[`nf_opt_${k}`]||""} onChange={e=>set(`nf_opt_${k}`,e.target.value)} style={{width:70,textAlign:"right"}} placeholder="0"/>
                    <span style={{fontSize:11,color:"var(--g500)"}}>{n.unit}</span>
                    <button onClick={()=>set("nf_optKeys",(sp.nf_optKeys||[]).filter(x=>x!==k))}
                      style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:3,padding:"2px 6px",cursor:"pointer",fontSize:10}}>✕</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Custom Nutrients — free-text, always visible */}
        <div style={{marginTop:14,paddingTop:12,borderTop:"1px solid var(--g200)"}}>
          <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".6px",marginBottom:6}}>Additional Nutrients</div>
          <div style={{fontSize:11,color:"var(--g500)",marginBottom:8}}>Add any nutrient to show on the label. Type the name, amount, and unit.</div>
          {(sp.nf_customNutrients||[]).map((cn,idx)=>(
            <div key={cn.id} style={{display:"flex",gap:6,marginBottom:6,alignItems:"center"}}>
              <input className="ss-input" value={cn.name||""} onChange={e=>{const a=[...(sp.nf_customNutrients||[])];a[idx]={...a[idx],name:e.target.value};set("nf_customNutrients",a);}} placeholder="Nutrient name" style={{flex:2,fontSize:11,padding:"5px 7px"}}/>
              <input type="number" className="ss-input" value={cn.value||""} onChange={e=>{const a=[...(sp.nf_customNutrients||[])];a[idx]={...a[idx],value:e.target.value};set("nf_customNutrients",a);}} placeholder="0" style={{width:64,fontSize:11,padding:"5px 7px",textAlign:"right"}}/>
              <input className="ss-input" value={cn.unit||""} onChange={e=>{const a=[...(sp.nf_customNutrients||[])];a[idx]={...a[idx],unit:e.target.value};set("nf_customNutrients",a);}} placeholder="mg" style={{width:52,fontSize:11,padding:"5px 7px"}}/>
              <button onClick={()=>set("nf_customNutrients",(sp.nf_customNutrients||[]).filter((_,j)=>j!==idx))} style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:3,padding:"4px 8px",cursor:"pointer",fontSize:12,flexShrink:0}}>✕</button>
            </div>
          ))}
          <button className="ss-add-field-btn" onClick={()=>set("nf_customNutrients",[...(sp.nf_customNutrients||[]),{id:`cn_${Date.now()}`,name:"",value:"",unit:""}])}>+ Add Nutrient</button>
        </div>

        {/* Uploaded Label Images — always visible, independent of data entry mode */}
        <div style={{marginTop:18,paddingTop:14,borderTop:"1px solid var(--g200)"}}>
          <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".6px",marginBottom:6}}>Uploaded Label Images</div>
          <div style={{fontSize:11,color:"var(--g500)",marginBottom:10}}>Upload scans or photos of existing labels. Check each one to include it in the spec sheet alongside the generated labels above.</div>
          {(sp.nf_labelImages||[]).map((img,idx)=>(
            <div key={img.id} style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:8,background:"var(--g50)",border:"1px solid var(--g200)",borderRadius:5,padding:"8px 10px"}}>
              <input
                type="checkbox"
                checked={img.checked!==false}
                onChange={()=>{
                  const imgs=[...(sp.nf_labelImages||[])];
                  imgs[idx]={...imgs[idx],checked:imgs[idx].checked===false};
                  set("nf_labelImages",imgs);
                }}
                style={{width:15,height:15,accentColor:"#2563EB",marginTop:4,cursor:"pointer",flexShrink:0}}
              />
              <img src={img.dataUrl} style={{width:56,height:"auto",maxHeight:90,objectFit:"contain",border:"1px solid var(--g200)",borderRadius:3,flexShrink:0}}/>
              <div style={{flex:1,fontSize:11,color:"var(--g700)",wordBreak:"break-all",lineHeight:1.4,paddingTop:2}}>{img.name||`Image ${idx+1}`}</div>
              <button
                onClick={()=>set("nf_labelImages",(sp.nf_labelImages||[]).filter((_,j)=>j!==idx))}
                style={{background:"#FEF2F2",color:"#DC2626",border:"1px solid #FECACA",borderRadius:3,padding:"3px 7px",cursor:"pointer",fontSize:11,flexShrink:0}}
              >✕</button>
            </div>
          ))}
          <label className="ss-btn" style={{cursor:"pointer",background:"var(--g100)",color:"var(--g700)",border:"1px solid var(--g200)",fontSize:11,marginTop:4,display:"inline-flex",alignItems:"center",gap:5}}>
            + Upload Label Image
            <input type="file" accept="image/*" style={{display:"none"}} onChange={e=>{
              const f=e.target.files?.[0];
              if(!f)return;
              resizeImageFile(f,120000).then(dataUrl=>{
                const newImg={id:`nf_img_${Date.now()}`,dataUrl,name:f.name,checked:true};
                set("nf_labelImages",[...(sp.nf_labelImages||[]),newImg]);
              });
              e.target.value="";
            }}/>
          </label>
        </div>

        <CustomFieldRows sectionId="nutrition" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "facility":return(<>
        <SectionTitle>Facility Qualifications &amp; Compliance</SectionTitle>
        {[
          {label:"FDA Registration",   fieldKey:"fdaRegistration"},
          {label:"GMP Certification",  fieldKey:"gmpCertification"},
          {label:"HACCP Certification",fieldKey:"haccpCertification"},
        ].map(({label,fieldKey})=>{
          const {hidden,onToggleHide}=fv(fieldKey);
          return(
            <div className="ss-field" key={fieldKey} style={hidden?{opacity:0.45}:undefined}>
              <label className="ss-label" style={{display:"flex",alignItems:"center",gap:4}}>
                <span>{label}</span>
                <button title={hidden?"Show in PDF":"Hide from PDF"} onClick={onToggleHide}
                  style={{marginLeft:"auto",background:"none",border:"none",cursor:"pointer",padding:"1px 3px",borderRadius:3,color:hidden?"#DC2626":"#9CA3AF",display:"flex",alignItems:"center",flexShrink:0}}
                >{hidden?<FEyeOff/>:<FEyeOpen/>}</button>
              </label>
              <div style={{display:"flex",gap:6}}>
                {["certified","not_certified"].map(opt=>{
                  const active=sp[fieldKey]===opt;
                  const c=opt==="certified"?{bg:"#DCFCE7",border:"#16A34A",color:"#15803D"}:{bg:"#FEF2F2",border:"#DC2626",color:"#B91C1C"};
                  return(
                    <button key={opt} onClick={()=>set(fieldKey,opt)}
                      style={{padding:"5px 12px",fontSize:11,fontWeight:600,borderRadius:4,cursor:"pointer",border:`1.5px solid ${active?c.border:"var(--g200)"}`,background:active?c.bg:"var(--g50)",color:active?c.color:"var(--g500)",transition:"all .12s"}}
                    >{opt==="certified"?"Certified":"Not Certified"}</button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <FInput label="SQF Certifications" fieldKey="sqfCertification" value={sp.sqfCertification} onChange={set} {...fv("sqfCertification")}/>
        <CustomFieldRows sectionId="facility" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "storage":return(<>
        <SectionTitle>Storage &amp; Shelf Life</SectionTitle>
        <FTextarea label="Storage Instructions" fieldKey="storage" value={sp.storage} onChange={set} rows={3} {...fv("storage")}/>
        <FInput label="Shelf Life" fieldKey="shelfLife" value={sp.shelfLife} onChange={set} placeholder="e.g. Minimum 12–18 months from manufacture date" {...fv("shelfLife")}/>
        <FInput label="Lot Code Format" fieldKey="lotCodeFormat" value={sp.lotCodeFormat} onChange={set} placeholder="e.g. YYMMDD" {...fv("lotCodeFormat")}/>
        <CustomFieldRows sectionId="storage" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "compliance":return(<>
        <SectionTitle>Statement of Compliance</SectionTitle>
        <div style={{fontSize:11,color:"var(--g500)",marginBottom:8}}>Edit the compliance statement below. It will appear in the PDF exactly as written.</div>
        <FTextarea label="Compliance Statement" fieldKey="complianceText" value={sp.complianceText||"The ingredients used in this product are food-grade and permitted for use in food products sold in both the United States and Canada. They are considered Generally Recognized as Safe (GRAS) in the United States, or approved under the Canadian Food and Drug Regulations and the Safe Food for Canadians Regulations, when used in accordance with good manufacturing practices."} onChange={set} rows={7} {...fv("complianceText")}/>
        <CustomFieldRows sectionId="compliance" customFields={customFields} setCustomFields={setCustomFields}/>
      </>);

      case "approval":return(<>
        <SectionTitle>Final Approval &amp; Authorization</SectionTitle>
        {printError&&<div className="ss-error-banner"><span>⚠️</span>{printError}</div>}
        <FInput label="Approver Name *" fieldKey="approvalName" value={sp.approvalName} onChange={(k,v)=>{set(k,v);if(v.trim()&&!sp.approvalDate)set("approvalDate",new Date().toISOString().split("T")[0]);}} {...fv("approvalName")}/>
        <FInput label="Title" fieldKey="approvalTitle" value={sp.approvalTitle} onChange={set} {...fv("approvalTitle")}/>
        <FInput label="Date" fieldKey="approvalDate" value={sp.approvalDate} onChange={set} type="date" {...fv("approvalDate")}/>
        <FInput label="Version" fieldKey="approvalVersion" value={sp.approvalVersion} onChange={set} {...fv("approvalVersion")}/>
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
          <SectionTitle>
            {cs.label}<span className="ss-custom-section-badge" style={{marginLeft:6}}>Custom</span>
          </SectionTitle>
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
            <div key={field.id} className="ss-custom-field-row" style={field.hidden?{opacity:0.45}:undefined}>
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
                onClick={()=>updateCSField(field.id,"hidden",!field.hidden)}
                title={field.hidden?"Show in PDF":"Hide from PDF"}
                style={{background:"none",border:"none",cursor:"pointer",padding:"4px 6px",borderRadius:4,color:field.hidden?"#DC2626":"#9CA3AF",flexShrink:0,alignSelf:"flex-start",marginTop:2,display:"flex",alignItems:"center"}}
              >{field.hidden?<FEyeOff/>:<FEyeOpen/>}</button>
            </div>
          ))}
          <button className="ss-add-field-btn" onClick={addCSField}>+ Add Field</button>
        </>);
      }
    }
  };

  /* Compute left pane widths */
  // form uses flex:1 and fills remaining space automatically
  // leftTotal / formW no longer needed

  return(<>
    <style>{MODAL_CSS}</style>
    <div className="ss-overlay" onClick={e=>{if(e.target.classList.contains("ss-overlay"))onClose();}}/>
    <div className="ss-modal">

      {isPoppedOut&&(
        <div className="ss-popout-banner">
          <span>↗</span><span>Builder is open in a separate window. Changes will sync back here.</span>
          <button onClick={()=>setIsPoppedOut(false)} className="ss-btn" style={{marginLeft:"auto",padding:"3px 10px",background:"transparent",border:"1px solid #BFDBFE",color:"#1D4ED8",fontSize:11}}>Dismiss</button>
        </div>
      )}

      {/* ── body: sidebar (brand + sections) | right column (status/title/form/preview) ── */}
      <div className="ss-body">
        {/* pane 1: sections sidebar — mirrors the main page's left sidebar */}
        <div className="ss-sections" style={{width:sectW,flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:8,padding:"0 12px",height:52,background:"#1F2937",flexShrink:0}}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{flexShrink:0}} xmlns="http://www.w3.org/2000/svg">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M8 7h8M8 11h6" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
            <span style={{fontSize:15,fontWeight:800,color:"#F9FAFB",letterSpacing:".2px",fontFamily:"'IBM Plex Sans',sans-serif"}}>Recipe Book</span>
          </div>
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

        {/* resize handle 1: between sidebar and everything else */}
        <div
          ref={sectHandleRef}
          className="ss-resize-handle ss-resize-handle-sidebar"
          onMouseDown={onSectDrag}
        />

        {/* right column: title bar, then form + preview — starts right of the sidebar */}
        <div style={{flex:1,minWidth:0,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          {/* ── topbar: name + Save on the left, History/Close/profile on the right ── */}
          <div className="ss-topbar">
            <SsInlineTitle value={analysisName} onChange={onRename} placeholder="Untitled"/>
            <button
              className={`ss-btn ${saveLabel.startsWith("✓")?"ss-save-flash":"ss-btn-blue"}`}
              onClick={doSave}
              disabled={isSaving}
              style={{transition:"all .2s",opacity:isSaving?0.7:1,marginLeft:8,fontSize:12,padding:"5px 14px"}}
            >
              {saveLabel.startsWith("✓")||saveLabel.startsWith("⚠")?saveLabel:(
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/>
                    <path d="M17 21v-8H7v8"/>
                    <path d="M7 3v5h8"/>
                  </svg>
                  {saveLabel}
                </>
              )}
            </button>
            {/* Save-status bar, now inline between Save and the action buttons */}
            <span style={{display:"flex",alignItems:"center",gap:10,fontSize:11,color:"#9CA3AF",fontFamily:"'IBM Plex Sans',sans-serif",marginLeft:12,minWidth:0,overflow:"hidden"}}>
              <span style={{display:"flex",alignItems:"center",gap:5,flexShrink:0}}>
                {isSaving
                  ? <><span style={{width:7,height:7,borderRadius:"50%",background:"#F59E0B",display:"inline-block"}}/>Saving…</>
                  : lastSavedAt
                  ? <><span style={{width:7,height:7,borderRadius:"50%",background:"#10B981",display:"inline-block"}}/>Saved {Math.floor((Date.now()-lastSavedAt)/1000)<15?"just now":new Date(lastSavedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</>
                  : <span>Unsaved changes</span>}
              </span>
              {sp.approvalVersion && <><span style={{color:"#4B5563",flexShrink:0}}>|</span><span style={{color:"#10B981",fontWeight:600,flexShrink:0}}>{sp.approvalVersion}</span></>}
              {analysisId && <><span style={{color:"#4B5563",flexShrink:0}}>|</span><span style={{flexShrink:0}}>ID: {analysisId.slice(-8)}</span></>}
            </span>
            <span style={{fontSize:11,color:"#9CA3AF",flexShrink:0,marginLeft:8}}>· Spec Sheet Builder</span>
            <div style={{flex:1}}/>
            {onOpenHistory && <button className="ss-btn ss-btn-blue" onClick={onOpenHistory} style={{marginRight:4,fontSize:11,padding:"5px 10px"}}>⏱ History</button>}
            <button
              className="ss-btn"
              onClick={onClose}
              disabled={isSaving}
              title={isSaving?"Waiting for save to finish…":undefined}
              style={{marginLeft:4,background:"#DC2626",color:"#fff",opacity:isSaving?0.6:1,fontSize:11,padding:"5px 10px"}}
            >{isSaving?"Saving…":"✕ Close"}</button>
            {currentUser && (
              <div style={{position:"relative",marginLeft:8}}>
                <button
                  onClick={()=>setUserMenuOpen(v=>!v)}
                  title={currentUser.name}
                  style={{width:26,height:26,borderRadius:"50%",background:"transparent",border:"1px solid #4B5563",color:"#D1D5DB",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,padding:0}}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7"/>
                  </svg>
                </button>
                {userMenuOpen && (
                  <>
                    <div style={{position:"fixed",inset:0,zIndex:799}} onClick={()=>setUserMenuOpen(false)}/>
                    <div style={{position:"absolute",top:"calc(100% + 6px)",right:0,background:"#1F2937",border:"1px solid rgba(255,255,255,.12)",borderRadius:8,boxShadow:"0 6px 24px rgba(0,0,0,.4)",zIndex:800,minWidth:180,padding:"10px 12px"}}>
                      <div style={{fontSize:12,fontWeight:700,color:"#F9FAFB",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{currentUser.name}</div>
                      {currentUser.email && <div style={{fontSize:11,color:"#9CA3AF",marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{currentUser.email}</div>}
                      <div style={{height:1,background:"rgba(255,255,255,.08)",margin:"8px 0"}}/>
                      <button
                        onClick={()=>{ setUserMenuOpen(false); if(window.confirm("Sign out?")){ localStorage.setItem("rb_signout", String(Date.now())); window.catalyst.auth.signOut("/"); } }}
                        style={{width:"100%",textAlign:"left",fontSize:12,padding:"5px 6px",background:"transparent",color:"#F87171",border:"none",cursor:"pointer",borderRadius:4}}
                      >Sign out</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* inner row: form + preview */}
          <div style={{display:"flex",flex:1,minHeight:0,overflow:"hidden",position:"relative"}}>

        {/* pane 2: form */}
        <div className="ss-form" style={{flex:1,minWidth:260,width:0}}>
          {!sectionsEnabled[activeSection]&&(
            <div className="ss-disabled-warn"><span>⚠️</span><span>This section is <strong>hidden</strong> — it won't appear in the PDF. Click the eye icon in the section title to show it.</span></div>
          )}
          {/* show print error at top of form when not on approval section */}
          {printError&&activeSection!=="approval"&&(
            <div className="ss-error-banner"><span>⚠️</span>{printError}</div>
          )}
          {renderForm()}
        </div>

        {/* resize handle 2: between form and preview — hidden when preview closed */}
        {previewVisible&&<div
          ref={pvHandleRef}
          className="ss-resize-handle"
          onMouseDown={onPvMouseDown}
          style={{cursor:"col-resize"}}
        />}

        {/* pane 3: preview */}
        <div
          className="ss-preview"
          style={{width:previewVisible?previewW:0,flexShrink:0,overflow:"hidden",transition:"width .15s ease"}}
        >
          {/* Preview header: brand + format + actions */}
          <div className="ss-preview-hdr">
            <span className="ss-preview-lbl">Brand</span>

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

            {/* Sales / Pre-Sales / COA */}
            <span className="ss-preview-lbl">Doc Type</span>
            <div className="ss-toggle">
              <button className={specFormat==="sales"?"active":""} onClick={()=>setFmt("sales")}>Sales</button>
              <button className={specFormat==="pre-sales"?"active":""} onClick={()=>setFmt("pre-sales")}>Pre-Sales</button>
              <button className={specFormat==="coa"?"active":""} onClick={()=>setFmt("coa")}>COA</button>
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
          >Preview</button>
        )}

          </div>
          {/* end inner row: form + preview */}
        </div>
        {/* end right column */}
      </div>
    </div>
  </>);
}