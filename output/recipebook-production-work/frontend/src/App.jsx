import ReportBuilder from "./ReportBuilder";
import { recipeIdFromUrl, rememberRecipeLink, pendingRecipeLink, clearPendingRecipeLink, recipeLinkPath } from "./recipeLinks";
import { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import pfgLogo from "./assets/brands/PFG Pro Foods Group Logo_favicon.png";
import bakellLogo from "./assets/brands/__Bakell_Logo_Full Color.png";
import jdiLogo from "./assets/brands/JDI_Distribution_Logo.png";
import brewGlitterLogo from "./assets/brands/__Brew Glitter Logo with Tagline 1600x600.png";
import bannerVegan from "./assets/banners/vegan.png";
import bannerBiodegradable from "./assets/banners/biodegradable.png";
import bannerPackagedUSA from "./assets/banners/packaged-in-usa.png";
import bannerMadeUSA from "./assets/banners/made-in-usa.png";
import bannerEUApproved from "./assets/banners/eu-approved.png";
import bannerGMPCertified from "./assets/banners/gmp-certified.png";
import bannerHalal from "./assets/banners/halal.png";
import bannerHACCP from "./assets/banners/haccp.png";
import bannerKosher from "./assets/banners/kosher.png";
import bannerFDA from "./assets/banners/fda.png";
import { SpecSheetModal, buildSpecHTML, diffSpecSheet } from "./Specsheetmodal.jsx";

/* ─────────────────────────────────────────────────────────────────
   CORE CONFIG & NUMERIC HELPERS
───────────────────────────────────────────────────────────────── */
const API = "";
const UNIT_TO_G = { lb: 453.592, g: 1, oz: 28.34952, gal: 3785.41, kg: 1000 };
const toG      = (v, u) => parseFloat(v || 0) * (UNIT_TO_G[u] || 1);
const pf       = (v)    => parseFloat(v) || 0;
const fmt      = (v, d=2) => (v==null||isNaN(v)) ? "—" : v.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtC     = (v)    => (v==null||isNaN(v)) ? "—" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtC4    = (v)    => (v==null||isNaN(v)) ? "—" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:4,maximumFractionDigits:4});
const fmtP     = (v)    => (v==null||isNaN(v)) ? "—" : (v*100).toFixed(1)+"%";
const pctDisp  = (dec)  => { const n=pf(dec); return n===0?"":parseFloat((n*100).toFixed(6)).toString(); };
const pctParse = (s)    => { const n=parseFloat(s); return isNaN(n)?0:n/100; };
const ALL_UNITS = ["lb","kg","g","oz","gal"];

// Some legacy saved records have sectionsEnabled/fieldsEnabled stored as the strings
// "true"/"false" instead of real booleans (a NoSQL round-trip typing issue) — the
// string "false" is truthy in JS, which silently re-checked "unchecked" boxes on
// reload. Normalize on load so behavior is correct regardless of what's stored.
const normalizeBoolMap = obj => obj && typeof obj === "object"
  ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v === true || v === "true"]))
  : obj;
const normalizeSpecSheetState = spec => spec ? {
  ...spec,
  sectionsEnabled: normalizeBoolMap(spec.sectionsEnabled),
  fieldsEnabled: normalizeBoolMap(spec.fieldsEnabled),
} : spec;

const palletDisplay = (g, palletG) => {
  if (!palletG || palletG <= 0) return "—";
  const pallets = g / palletG;
  return `${fmt(pallets, pallets >= 10 ? 2 : 3)} pallets`;
};

const piGrams    = (pi,piUnit,moqUnit) => { if(!pi||pf(pi)===0)return 0; const u=(!piUnit||piUnit===moqUnit)?moqUnit:piUnit; return toG(pf(pi),u); };
const gramsToBuy = (needed,moqG,piG)  => { if(piG===0)return Math.max(needed,moqG); const n=moqG>=needed?0:Math.ceil((needed-moqG)/piG); return moqG+n*piG; };
const calcNPIs   = (needed,moqG,piG)  => { if(piG===0||moqG>=needed)return 0; return Math.ceil((needed-moqG)/piG); };

/* ─────────────────────────────────────────────────────────────────
   DEFAULT INGREDIENTS
───────────────────────────────────────────────────────────────── */
const DEFAULT_INGS = [
  {name:"Sugar Con AA",                 moq:2500,unit:"lb",pi:25,piUnit:"",costPerLb:1.86, costUnit:"lb",pct:0.6922,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Sanding Sugar",                moq:2500,unit:"lb",pi:25,piUnit:"",costPerLb:1.86, costUnit:"lb",pct:0.2307,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Blueberry Juice Powder",       moq:100, unit:"g", pi:10,piUnit:"",costPerLb:27,   costUnit:"lb",pct:0.0249,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Raspberry Juice Powder",       moq:100, unit:"g", pi:10,piUnit:"",costPerLb:27,   costUnit:"lb",pct:0.012, anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Beet Juice Powder",            moq:100, unit:"g", pi:10,piUnit:"",costPerLb:20.3, costUnit:"lb",pct:0.0055,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Citric Acid",                  moq:50,  unit:"lb",pi:5, piUnit:"",costPerLb:0.9,  costUnit:"lb",pct:0.0185,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Confectioner's glaze",         moq:5,   unit:"gal",pi:1,piUnit:"",costPerLb:35,   costUnit:"lb",pct:0.0055,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Blueberry Natural Flavor Oil", moq:1,   unit:"oz",pi:1, piUnit:"",costPerLb:31.04,costUnit:"lb",pct:0.0028,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Raspberry Natural Flavor Oil", moq:1,   unit:"oz",pi:1, piUnit:"",costPerLb:26.93,costUnit:"lb",pct:0.0028,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Strawberry Natural Flavor Oil",moq:1,   unit:"oz",pi:1, piUnit:"",costPerLb:31.04,costUnit:"lb",pct:0.0028,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
  {name:"Salt",                         moq:50,  unit:"lb",pi:2, piUnit:"",costPerLb:0.86, costUnit:"lb",pct:0.0023,anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"},
];
const blankIng = () => ({name:"",moq:"",unit:"lb",pi:"",piUnit:"",costPerLb:"",costUnit:"lb",pct:"",anchorOvr:null,totalOvr:"Y",dollarOvr:"Y",gramsOvr:"Y"});

const timeAgo = (ts) => {
  if(!ts) return "";
  const d=new Date(ts), now=new Date(), s=Math.floor((now-d)/1000);
  if(s<60) return "just now";
  if(s<3600) return `${Math.floor(s/60)}m ago`;
  if(s<86400) return `${Math.floor(s/3600)}h ago`;
  return d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
};

// Converts an ISO UTC string (from backend) or legacy "May 05, 09:31 PM" string to local time display
const fmtLocalTime = (str) => {
  if(!str) return "";
  const d = new Date(str);
  if(isNaN(d.getTime())) return str; // legacy format — show as-is
  return d.toLocaleString("en-US",{month:"short",day:"2-digit",hour:"numeric",minute:"2-digit",hour12:true});
};

/* ── BRAND PRESETS ── */
/* ─────────────────────────────────────────────────────────────────
   BRAND, BANNER & NUTRITION CONFIG
───────────────────────────────────────────────────────────────── */
const BRANDS = {
  pfg: {
    name:"PFG", tagline:"Pro Foods Group",
    website:"www.profoodsgroup.com", address:"Redlands, CA 92354",
    phone:"(877) 355-0695", email:"sales@profoodsgroup.com",
    color:"#4CAF50", accentColor:"#2E7D32", headerBg:"#EEF9F0",
    logo:pfgLogo, logoHeight:58,
  },
  bakell: {
    name:"Bakell", tagline:"Live well. bake well.",
    website:"www.bakell.com", address:"Redlands, CA 92354",
    phone:"(800) 292-2137", email:"sales@bakell.com",
    color:"#B8860B", accentColor:"#8B6914", headerBg:"#f5f0e0",
    logo:bakellLogo, logoHeight:58,
  },
  jdi: {
    name:"JDI Distribution", tagline:"Consumer products. Global brands.",
    website:"www.jdidistribution.com", address:"Redlands, CA 92354",
    phone:"(877) 355-0695", email:"sales@jdidistribution.com",
    color:"#b92e00", accentColor:"#8C2200", headerBg:"#FFF0EC",
    logo:jdiLogo, logoHeight:52,
  },
  brewglitter: {
    name:"Brew Glitter", tagline:"Every Drink Will Shimmer",
    website:"www.brewglitter.com", address:"Redlands, CA 92354",
    phone:"(877) 316-5913", email:"sales@brewglitter.com",
    color:"#B8860B", accentColor:"#8B6914", headerBg:"#f5f0e0",
    logo:brewGlitterLogo, logoHeight:60,
  },
  custom: {
    name:"Custom Brand", tagline:"",
    website:"", address:"",
    phone:"", email:"",
    color:"#1E3A7B", accentColor:"#0F2C5E", headerBg:"#EFF6FF",
    logo:null, logoHeight:56,
  },
};

const HEADER_BANNERS = [
  { id:"vegan", label:"Vegan", purpose:"Only for vegan products", img:bannerVegan },
  { id:"biodegradable", label:"Biodegradable", purpose:"Only for biodegradable products", img:bannerBiodegradable },
  { id:"packaged_usa", label:"Packaged in the USA", purpose:"For all products that we manufacture & distribute", img:bannerPackagedUSA },
  { id:"made_usa", label:"Made in the USA", purpose:"For all products that we manufacture & distribute", img:bannerMadeUSA },
  { id:"eu_approved", label:"EU Approved", purpose:"Only for EU compliant products", img:bannerEUApproved },
  { id:"gmp", label:"GMP Certified", purpose:"For all products that we manufacture & distribute", img:bannerGMPCertified },
  { id:"halal", label:"Halal", purpose:"Only for products that we have halal certified", img:bannerHalal },
  { id:"haccp", label:"HACCP", purpose:"Only for products that we manufacture in house", img:bannerHACCP },
  { id:"kosher", label:"Kosher", purpose:"Only for products on our kosher certificate", img:bannerKosher },
  { id:"fda", label:"FDA Registered Facility", purpose:"For all products that we manufacture & distribute", img:bannerFDA },
];

const NF_DV = {
  fat: 78, satFat: 20, chol: 300, sodium: 2300,
  carbs: 275, fiber: 28, addSugar: 50,
  vitD: 20, calcium: 1300, iron: 18, potassium: 4700
};

const NUTRIENT_PROFILE_FIELDS = [
  { key:"cal", label:"Cal", unit:"" },
  { key:"fat", label:"Fat", unit:"g" },
  { key:"satFat", label:"Sat Fat", unit:"g" },
  { key:"transFat", label:"Trans Fat", unit:"g" },
  { key:"chol", label:"Chol", unit:"mg" },
  { key:"sodium", label:"Sodium", unit:"mg" },
  { key:"carbs", label:"Carbs", unit:"g" },
  { key:"fiber", label:"Fiber", unit:"g" },
  { key:"tSugar", label:"T. Sugar", unit:"g" },
  { key:"addSugar", label:"Add. Sugar", unit:"g" },
  { key:"protein", label:"Protein", unit:"g" },
  { key:"vitD", label:"Vit D", unit:"mcg" },
  { key:"calcium", label:"Calcium", unit:"mg" },
  { key:"iron", label:"Iron", unit:"mg" },
  { key:"potassium", label:"Potassium", unit:"mg" },
];

const blankNutrientProfile = (name="") => ({
  name,
  cal:"", fat:"", satFat:"", transFat:"", chol:"", sodium:"",
  carbs:"", fiber:"", tSugar:"", addSugar:"", protein:"",
  vitD:"", calcium:"", iron:"", potassium:""
});

const nfNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const parseServingSizeGrams = (value) => {
  const s = String(value || "").trim();
  const paren = s.match(/\(([0-9]*\.?[0-9]+)\s*g\)/i);
  if (paren) return nfNum(paren[1]);
  const grams = s.match(/([0-9]*\.?[0-9]+)\s*g\b/i);
  if (grams) return nfNum(grams[1]);
  const first = s.match(/([0-9]*\.?[0-9]+)/);
  return first ? nfNum(first[1]) : 0;
};

const formatNfValue = (value, unit="", digits=1) => {
  const n = nfNum(value);
  if (unit === "%") return `${Math.round(n)}%`;
  if (unit === "") return `${Math.round(n)}`;
  if (unit === "g" || unit === "mcg") {
    const out = digits === 0 ? `${Math.round(n)}` : `${Math.round(n * (10 ** digits)) / (10 ** digits)}`;
    return `${parseFloat(out)}${unit}`;
  }
  return `${Math.round(n)}${unit}`;
};

const dvText = (value, dv) => `${Math.max(0, Math.round((nfNum(value) / dv) * 100))}%`;

const calcNutritionFromProfiles = (ings, nutrientProfiles, servingSizeText) => {
  const servingG = parseServingSizeGrams(servingSizeText);
  const rows = (ings || []).filter(i => i.name?.trim() && nfNum(i.pct) > 0);
  const totalPct = rows.reduce((sum, row) => sum + nfNum(row.pct), 0);
  if (!rows.length || totalPct <= 0 || servingG <= 0) return null;

  const profileMap = new Map(
    (nutrientProfiles || [])
      .filter(p => p?.name?.trim())
      .map(p => [p.name.trim().toLowerCase(), p])
  );

  const sumPer100 = (key) => rows.reduce((sum, row) => {
    const share = nfNum(row.pct) / totalPct;
    const profile = profileMap.get(row.name.trim().toLowerCase()) || {};
    return sum + share * nfNum(profile[key]);
  }, 0);

  const per100 = {
    cal: sumPer100("cal"),
    fat: sumPer100("fat"),
    satFat: sumPer100("satFat"),
    transFat: sumPer100("transFat"),
    chol: sumPer100("chol"),
    sodium: sumPer100("sodium"),
    carbs: sumPer100("carbs"),
    fiber: sumPer100("fiber"),
    tSugar: sumPer100("tSugar"),
    addSugar: sumPer100("addSugar"),
    protein: sumPer100("protein"),
    vitD: sumPer100("vitD"),
    calcium: sumPer100("calcium"),
    iron: sumPer100("iron"),
    potassium: sumPer100("potassium"),
  };

  const factor = servingG / 100;
  const raw = Object.fromEntries(Object.entries(per100).map(([k,v]) => [k, v * factor]));

  return {
    servingG,
    raw,
    fields: {
      nf_calories: `${Math.round(raw.cal)}`,
      nf_totalFat: formatNfValue(raw.fat, "g"),
      nf_totalFatDV: dvText(raw.fat, NF_DV.fat),
      nf_satFat: formatNfValue(raw.satFat, "g"),
      nf_satFatDV: dvText(raw.satFat, NF_DV.satFat),
      nf_transFat: formatNfValue(raw.transFat, "g"),
      nf_cholesterol: formatNfValue(raw.chol, "mg", 0),
      nf_cholesterolDV: dvText(raw.chol, NF_DV.chol),
      nf_sodium: formatNfValue(raw.sodium, "mg", 0),
      nf_sodiumDV: dvText(raw.sodium, NF_DV.sodium),
      nf_totalCarb: formatNfValue(raw.carbs, "g"),
      nf_totalCarbDV: dvText(raw.carbs, NF_DV.carbs),
      nf_fiber: formatNfValue(raw.fiber, "g"),
      nf_fiberDV: dvText(raw.fiber, NF_DV.fiber),
      nf_sugars: formatNfValue(raw.tSugar, "g"),
      nf_addedSugars: formatNfValue(raw.addSugar, "g"),
      nf_addedSugarsDV: dvText(raw.addSugar, NF_DV.addSugar),
      nf_protein: formatNfValue(raw.protein, "g"),
      nf_vitD: formatNfValue(raw.vitD, "mcg"),
      nf_vitDDV: dvText(raw.vitD, NF_DV.vitD),
      nf_calcium: formatNfValue(raw.calcium, "mg", 0),
      nf_calciumDV: dvText(raw.calcium, NF_DV.calcium),
      nf_iron: formatNfValue(raw.iron, "mg"),
      nf_ironDV: dvText(raw.iron, NF_DV.iron),
      nf_potassium: formatNfValue(raw.potassium, "mg", 0),
      nf_potassiumDV: dvText(raw.potassium, NF_DV.potassium),
    }
  };
};




const buildDirectNutritionFields = (sp) => {
  const raw = {
    cal: nfNum(sp.nf_directCalories),
    fat: nfNum(sp.nf_directTotalFat),
    satFat: nfNum(sp.nf_directSatFat),
    transFat: nfNum(sp.nf_directTransFat),
    chol: nfNum(sp.nf_directCholesterol),
    sodium: nfNum(sp.nf_directSodium),
    carbs: nfNum(sp.nf_directTotalCarb),
    fiber: nfNum(sp.nf_directFiber),
    tSugar: nfNum(sp.nf_directSugars),
    addSugar: nfNum(sp.nf_directAddedSugars),
    protein: nfNum(sp.nf_directProtein),
    vitD: nfNum(sp.nf_directVitD),
    calcium: nfNum(sp.nf_directCalcium),
    iron: nfNum(sp.nf_directIron),
    potassium: nfNum(sp.nf_directPotassium),
  };
  return {
    raw,
    fields: {
      nf_calories: `${Math.round(raw.cal)}`,
      nf_totalFat: formatNfValue(raw.fat, "g"),
      nf_totalFatDV: dvText(raw.fat, NF_DV.fat),
      nf_satFat: formatNfValue(raw.satFat, "g"),
      nf_satFatDV: dvText(raw.satFat, NF_DV.satFat),
      nf_transFat: formatNfValue(raw.transFat, "g"),
      nf_cholesterol: formatNfValue(raw.chol, "mg", 0),
      nf_cholesterolDV: dvText(raw.chol, NF_DV.chol),
      nf_sodium: formatNfValue(raw.sodium, "mg", 0),
      nf_sodiumDV: dvText(raw.sodium, NF_DV.sodium),
      nf_totalCarb: formatNfValue(raw.carbs, "g"),
      nf_totalCarbDV: dvText(raw.carbs, NF_DV.carbs),
      nf_fiber: formatNfValue(raw.fiber, "g"),
      nf_fiberDV: dvText(raw.fiber, NF_DV.fiber),
      nf_sugars: formatNfValue(raw.tSugar, "g"),
      nf_addedSugars: formatNfValue(raw.addSugar, "g"),
      nf_addedSugarsDV: dvText(raw.addSugar, NF_DV.addSugar),
      nf_protein: formatNfValue(raw.protein, "g"),
      nf_vitD: formatNfValue(raw.vitD, "mcg"),
      nf_vitDDV: dvText(raw.vitD, NF_DV.vitD),
      nf_calcium: formatNfValue(raw.calcium, "mg", 0),
      nf_calciumDV: dvText(raw.calcium, NF_DV.calcium),
      nf_iron: formatNfValue(raw.iron, "mg"),
      nf_ironDV: dvText(raw.iron, NF_DV.iron),
      nf_potassium: formatNfValue(raw.potassium, "mg", 0),
      nf_potassiumDV: dvText(raw.potassium, NF_DV.potassium),
    }
  };
};

/* ─────────────────────────────────────────────────────────────────
   SPEC SHEET PRINT CSS
───────────────────────────────────────────────────────────────── */
const SPEC_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Inter',sans-serif;font-size:11px;color:#1a1a1a;background:#fff}
.page{width:8.5in;min-height:11in;padding:.42in .46in .34in;background:#fff;position:relative}
.hdr{display:grid;grid-template-columns:1fr 220px;gap:20px;align-items:start;margin-bottom:14px;padding-bottom:12px;border-bottom:3px solid __COLOR__}
.hdr-left{display:flex;flex-direction:column;gap:6px}
.hdr-right{display:flex;justify-content:flex-end;align-items:flex-start}
.brand-logo{max-width:220px;max-height:74px;width:auto;height:auto;object-fit:contain;display:block}
.brand-logo-box{display:flex;align-items:flex-start;justify-content:flex-end;min-height:60px}
.brand-name-fallback{font-size:22px;font-weight:800;color:__COLOR__;letter-spacing:-.4px}
.brand-contact{font-size:9.4px;color:#444;line-height:1.62}
.brand-contact a{color:__COLOR__;text-decoration:none}
.doc-title{font-size:18px;font-weight:800;text-transform:uppercase;letter-spacing:.45px;line-height:1.18}
.doc-sub{font-size:11px;font-weight:600;color:#666;text-transform:uppercase;letter-spacing:1px;margin-top:4px}
.banner-band{margin:0 0 14px;border:1px solid #e6e6e6;border-radius:10px;padding:8px 10px;background:#fff}
.banner-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center}
.banner-item{display:flex;align-items:center;justify-content:center;padding:2px 4px}
.banner-item img{max-height:50px;max-width:94px;object-fit:contain;display:block}
.claims-block{margin-top:12px}
.claims-title{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#333;margin-bottom:4px}
.claims-table{width:100%;border-collapse:collapse}
.claims-table tr{border-bottom:1px solid #eee}
.claims-table td{padding:6px 10px;font-size:10.5px}
.claims-table td:first-child{font-weight:600;color:#444;width:170px;background:#fafafa;white-space:nowrap}
.mgrid{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:16px;margin-bottom:14px}
.itable{width:100%;border-collapse:collapse}
.itable tr{border-bottom:1px solid #e8e8e8}
.itable td{padding:7px 10px;vertical-align:top;line-height:1.5}
.itable td:first-child{font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:#333;width:136px;background:__HBGC__;white-space:nowrap}
.itable td:last-child{font-size:11px;color:#222}
.prod-img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid #e0e0e0}
.img-ph{width:100%;aspect-ratio:1;background:#f5f5f5;border:2px dashed #ccc;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#aaa;font-size:10px;text-align:center;flex-direction:column;gap:4px}
.sec-hdr{background:__COLOR__;color:#fff;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;padding:6px 12px;margin:12px 0 0}
.stable{width:100%;border-collapse:collapse}
.stable tr{border-bottom:1px solid #eee}
.stable tr:nth-child(even) td{background:#fafafa}
.stable td{padding:6px 10px;font-size:10.5px}
.stable td:first-child{font-weight:600;color:#444;width:160px}
.batch-block{margin-top:12px}
.batch-title{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#333;margin-bottom:5px}
.batch-sub{font-size:9px;color:#666;margin-bottom:6px}
.batch-table{width:100%;border-collapse:collapse}
.batch-table th,.batch-table td{border:1px solid #d9d9d9;padding:5px 8px;font-size:10px;text-align:left}
.batch-table th{background:#eef2f7;font-weight:700;color:#374151}
.batch-table .section-row td{background:#f6f7fb;font-weight:800;color:#111827;text-transform:none}
.page2-header{display:grid;grid-template-columns:1fr 180px;gap:18px;align-items:start;margin-bottom:14px;padding-bottom:10px;border-bottom:2px solid __COLOR__}
.page-break{page-break-before:always;break-before:page;height:0}
.nf-sec{display:flex;gap:14px;align-items:flex-start;margin-top:4px;page-break-inside:avoid;break-inside:avoid-page}
.nf-stack{display:flex;flex-direction:column;gap:12px;flex:0 0 300px;width:300px}
.nf-wrap{border:2.5px solid #111;padding:6px 8px 7px;width:300px;flex-shrink:0;background:#fff}
.nf-title{font-size:27px;font-weight:900;line-height:1;border-bottom:1px solid #111;padding-bottom:2px;margin-bottom:3px;letter-spacing:-0.6px}
.nf-srv{font-size:10px;line-height:1.15;border-bottom:8px solid #111;padding-bottom:4px;margin-bottom:4px}
.nf-srv b{display:block;font-size:17px;line-height:1.05}
.nf-cal{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:4px solid #111;padding-bottom:2px;margin-bottom:3px}
.nf-cal-lbl{font-size:10px;font-weight:700;line-height:1.05}
.nf-cal-lbl b{display:block;font-size:22px;line-height:1}
.nf-cal-val{font-size:30px;font-weight:900;line-height:.95}
.nf-dvh{font-size:9px;text-align:right;border-bottom:1px solid #999;padding-bottom:2px;margin-bottom:1px;font-weight:700}
.nr{display:flex;justify-content:space-between;align-items:flex-end;font-size:10px;line-height:1.15;padding:2px 0;border-bottom:1px solid #999}
.nr.thick{border-bottom:4px solid #111}
.nr.ind{padding-left:16px}
.nr.ind2{padding-left:28px}
.nr span:first-child b{font-weight:800}
.nf-vits{display:grid;grid-template-columns:1fr 1fr;border-top:8px solid #111;margin-top:3px;padding-top:2px;column-gap:8px}
.nf-vit{font-size:9px;padding:1px 0;border-bottom:1px solid #999}
.nf-foot{font-size:7.5px;border-top:1px solid #111;margin-top:3px;padding-top:4px;line-height:1.25}
.nf-linear-wrap{border:2px solid #111;padding:6px 10px;width:300px;max-width:300px;background:#fff;overflow:hidden}
.nf-linear-line{font-size:7px;line-height:1.22;word-break:break-word}
.nf-linear-facts{font-size:11px;font-weight:900;margin-right:6px;white-space:nowrap}
.nf-linear-line b{font-weight:900}
.nf-ings{flex:1;min-width:0}
.ing-title{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px}
.ing-text{font-size:10.5px;line-height:1.6;color:#222}
.compliance{font-size:9px;color:#555;line-height:1.7;margin-top:12px;padding-top:8px;border-top:1px solid #ddd}
.compliance b{color:#222}
.pg-foot{font-size:8px;color:#9aa0a6;text-align:center;margin-top:16px;padding-top:8px;border-top:1px solid #eee;font-style:italic}
@media print{
  @page{margin:0;size:letter}
  html,body{background:#fff}
  .page{padding:.38in .42in .28in}
}
`;



/* ─────────────────────────────────────────────────────────────────
   SPEC SHEET HTML HELPERS
───────────────────────────────────────────────────────────────── */
function getBannerText(spec, banner) {
  const fallback = banner.purpose || "";
  const map = {
    vegan: (spec.vegan && spec.vegan.trim()) ? spec.vegan : "Vegan",
    halal: (spec.halal && spec.halal.trim()) ? spec.halal : "Halal certified available on request",
    kosher: (spec.kosher && spec.kosher.trim()) ? spec.kosher : "Kosher certified available on request",
    biodegradable: (spec.bio && spec.bio.trim()) ? spec.bio : "Biodegradable",
    packaged_usa: (spec.packagedUSA && spec.packagedUSA.trim()) ? spec.packagedUSA : "Packaged in the USA",
    made_usa: (spec.madeUSA && spec.madeUSA.trim()) ? spec.madeUSA : "Made in the USA",
    eu_approved: (spec.euApproved && spec.euApproved.trim()) ? spec.euApproved : "EU compliant ingredients available on request",
    gmp: (spec.gmp && spec.gmp.trim()) ? spec.gmp : "GMP documentation available on request",
    haccp: (spec.haccp && spec.haccp.trim()) ? spec.haccp : "HACCP documentation available on request",
    fda: (spec.fda && spec.fda.trim()) ? spec.fda : "Manufactured in an FDA registered facility",
  };
  return map[banner.id] || fallback;
}

function getBannerClaimLabel(banner) {
  const map = {
    vegan: "Vegan Status",
    halal: "Halal Status",
    kosher: "Kosher Status",
    biodegradable: "Biodegradable Status",
    packaged_usa: "Packaged in USA",
    made_usa: "Made in USA",
    eu_approved: "EU Approved",
    gmp: "GMP Certified",
    haccp: "HACCP",
    fda: "FDA Registered Facility",
  };
  return map[banner.id] || banner.label;
}


function buildNutritionPreviewHTML(spec) {
  const showVertical = spec.nf_showVertical !== false;
  const showLinear = !!spec.nf_showLinear;
  const ingText = spec.ingredientsPreviewText || spec.ingredientsOverride || "—";
  const ingPreviews = [];
  if (spec.nf_showIngredientFDA) ingPreviews.push(`<div style="border:1px solid #ddd;border-radius:8px;padding:10px 12px;background:#fff"><div class="ing-title">FDA Ingredient List Preview</div><div class="ing-text"><b>INGREDIENTS:</b> ${ingText}</div></div>`);
  if (spec.nf_showIngredientCanada) ingPreviews.push(`<div style="border:1px solid #ddd;border-radius:8px;padding:10px 12px;background:#fff"><div class="ing-title">Canada Ingredient List Preview</div><div class="ing-text"><b>Ingredients / Ingrédients:</b> ${ingText}</div></div>`);
  if (spec.nf_showIngredientFrench) ingPreviews.push(`<div style="border:1px solid #ddd;border-radius:8px;padding:10px 12px;background:#fff"><div class="ing-title">French Ingredient List Preview</div><div class="ing-text"><b>INGRÉDIENTS :</b> ${ingText}</div></div>`);
  const vertical = `<div class="nf-wrap">
    <div class="nf-title">Nutrition Facts</div>
    <div class="nf-srv">${spec.nf_verticalServings || spec.nf_servings || "—"} servings per container<br/><b>Serving size</b> ${spec.nf_verticalServingSize || spec.nf_servingSize || "—"}</div>
    <div class="nf-cal"><span class="nf-cal-lbl">Amount per serving<br/><b>Calories</b></span><span class="nf-cal-val">${spec.nf_calories||"0"}</span></div>
    <div class="nf-dvh">% Daily Value*</div>
    <div class="nr"><span><b>Total Fat</b> ${spec.nf_totalFat||"0g"}</span><span><b>${spec.nf_totalFatDV||"0%"}</b></span></div>
    <div class="nr ind"><span>Saturated Fat ${spec.nf_satFat||"0g"}</span><span><b>${spec.nf_satFatDV||"0%"}</b></span></div>
    <div class="nr ind"><span><i>Trans</i> Fat ${spec.nf_transFat||"0g"}</span><span></span></div>
    <div class="nr"><span><b>Cholesterol</b> ${spec.nf_cholesterol||"0mg"}</span><span><b>${spec.nf_cholesterolDV||"0%"}</b></span></div>
    <div class="nr"><span><b>Sodium</b> ${spec.nf_sodium||"0mg"}</span><span><b>${spec.nf_sodiumDV||"0%"}</b></span></div>
    <div class="nr"><span><b>Total Carbohydrate</b> ${spec.nf_totalCarb||"0g"}</span><span><b>${spec.nf_totalCarbDV||"0%"}</b></span></div>
    <div class="nr ind"><span>Dietary Fiber ${spec.nf_fiber||"0g"}</span><span><b>${spec.nf_fiberDV||"0%"}</b></span></div>
    <div class="nr ind"><span>Total Sugars ${spec.nf_sugars||"0g"}</span><span></span></div>
    <div class="nr ind2"><span>Includes ${spec.nf_addedSugars||"0g"} Added Sugars</span><span><b>${spec.nf_addedSugarsDV||"0%"}</b></span></div>
    <div class="nr thick"><span><b>Protein</b> ${spec.nf_protein||"0g"}</span><span></span></div>
    <div class="nf-vits">
      <div class="nf-vit">Vitamin D ${spec.nf_vitD||"0mcg"} <span style="float:right;font-weight:800">${spec.nf_vitDDV||"0%"}</span></div>
      <div class="nf-vit">Calcium ${spec.nf_calcium||"0mg"} <span style="float:right;font-weight:800">${spec.nf_calciumDV||"0%"}</span></div>
      <div class="nf-vit">Iron ${spec.nf_iron||"0mg"} <span style="float:right;font-weight:800">${spec.nf_ironDV||"0%"}</span></div>
      <div class="nf-vit">Potassium ${spec.nf_potassium||"0mg"} <span style="float:right;font-weight:800">${spec.nf_potassiumDV||"0%"}</span></div>
    </div>
    <div class="nf-foot">* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet.</div>
  </div>`;
  const linear = `<div class="nf-linear-wrap">
    <div class="nf-linear-line">
      <span class="nf-linear-facts">Nutrition Facts</span>
      <span>Servings: ${spec.nf_linearServings || spec.nf_servings || "—"}, </span>
      <span><b>Serv. size:</b> ${spec.nf_linearServingSize || spec.nf_servingSize || "—"}, </span>
      <span>Amount per serving: </span>
      <span><b>Calories ${spec.nf_linearCalories || spec.nf_calories || "0"}</b>, </span>
      <span><b>Total Fat</b> ${spec.nf_linearTotalFat || spec.nf_totalFat || "0g"} (${spec.nf_linearTotalFatDV || spec.nf_totalFatDV || "0%"} DV), </span>
      <span>Sat. Fat ${spec.nf_linearSatFat || spec.nf_satFat || "0g"} (${spec.nf_linearSatFatDV || spec.nf_satFatDV || "0%"} DV), </span>
      <span><i>Trans</i> Fat ${spec.nf_linearTransFat || spec.nf_transFat || "0g"}, </span>
      <span><b>Cholest.</b> ${spec.nf_linearCholesterol || spec.nf_cholesterol || "0mg"} (${spec.nf_linearCholesterolDV || spec.nf_cholesterolDV || "0%"} DV), </span>
      <span><b>Sodium</b> ${spec.nf_linearSodium || spec.nf_sodium || "0mg"} (${spec.nf_linearSodiumDV || spec.nf_sodiumDV || "0%"} DV), </span>
      <span><b>Total Carb.</b> ${spec.nf_linearTotalCarb || spec.nf_totalCarb || "0g"} (${spec.nf_linearTotalCarbDV || spec.nf_totalCarbDV || "0%"} DV), </span>
      <span>Fiber ${spec.nf_linearFiber || spec.nf_fiber || "0g"} (${spec.nf_linearFiberDV || spec.nf_fiberDV || "0%"} DV), </span>
      <span>Total Sugars ${spec.nf_linearSugars || spec.nf_sugars || "0g"}, </span>
      <span>Incl. ${spec.nf_linearAddedSugars || spec.nf_addedSugars || "0g"} Added Sugars, ${spec.nf_linearAddedSugarsDV || spec.nf_addedSugarsDV || "0%"} DV, </span>
      <span><b>Protein</b> ${spec.nf_linearProtein || spec.nf_protein || "0g"}, </span>
      <span>Vit. D (${spec.nf_linearVitDDV || spec.nf_vitDDV || "0%"} DV), </span>
      <span>Calcium (${spec.nf_linearCalciumDV || spec.nf_calciumDV || "0%"} DV), </span>
      <span>Iron (${spec.nf_linearIronDV || spec.nf_ironDV || "0%"} DV), </span>
      <span>Potas. (${spec.nf_linearPotassiumDV || spec.nf_potassiumDV || "0%"} DV).</span>
    </div>
  </div>`;
  const parts = [];
  if (showVertical) parts.push(vertical);
  if (showLinear) parts.push(linear);
  return `<!DOCTYPE html><html><head><style>${SPEC_CSS.replaceAll("__COLOR__","#B8860B").replaceAll("__HBGC__","#f5f0e0").replaceAll("__ACCENT__","#8B6914")}</style></head><body><div class="page" style="width:auto;min-height:auto;padding:16px;background:#fff"><div class="nf-sec" style="margin-top:0;page-break-before:auto;break-before:auto"><div class="nf-stack">${parts.join("") || '<div style="font:600 13px Inter,sans-serif;color:#6b7280">No nutrition labels selected.</div>'}</div><div class="nf-ings" style="display:grid;gap:10px">${ingPreviews.join("")}</div></div></div></body></html>`;
}


// function buildSpecHTML(brandKey, spec, ings, customBrand, selectedBanners = [], specFormat = "sales") {
//   const preset = BRANDS[brandKey];
//   const B = brandKey === "custom"
//     ? {
//         ...preset,
//         name: customBrand?.name?.trim() || "Custom Brand",
//         tagline: customBrand?.tagline?.trim() || "",
//         website: customBrand?.website?.trim() || "",
//         address: customBrand?.address?.trim() || "",
//         phone: customBrand?.phone?.trim() || "",
//         email: customBrand?.email?.trim() || "",
//         logo: customBrand?.logo || null,
//       }
//     : preset;

//   const ingNames = ings.filter(i=>i.name?.trim()).map(i=>i.name.trim().toUpperCase()).join(", ");
//   const ingDisplay = spec.ingredientsOverride?.trim() || ingNames || "—";
//   const css = SPEC_CSS
//     .replaceAll("__COLOR__", B.color)
//     .replaceAll("__HBGC__", B.headerBg)
//     .replaceAll("__ACCENT__", B.accentColor);

//   const brandLogoHTML = B.logo
//     ? `<div class="brand-logo-box"><img class="brand-logo" src="${B.logo}" alt="${B.name} logo" style="max-height:${B.logoHeight || 56}px"/></div>`
//     : `<div class="brand-name-fallback">${B.name}</div>`;

//   const brandContactHTML = [B.website, B.address, B.phone, B.email ? `<a href="mailto:${B.email}">${B.email}</a>` : ""]
//     .filter(Boolean)
//     .join("<br/>");

//   const selectedBannerObjects = HEADER_BANNERS.filter(b => selectedBanners.includes(b.id));
//   const bannerModes = spec.bannerDisplayModes || {};
//   const bannerHTML = selectedBannerObjects.length
//     ? `<div class="banner-band"><div class="banner-row">
//         ${selectedBannerObjects
//           .filter(b => {
//             const mode = bannerModes[b.id] || "logo";
//             return mode === "logo" || mode === "both";
//           })
//           .map(b => `<div class="banner-item"><img src="${b.img}" alt="${b.label}" title="${b.label}" /></div>`)
//           .join("")}
//       </div></div>`
//     : "";

//   const claimRowsHTML = selectedBannerObjects
//     .filter(b => {
//       const mode = bannerModes[b.id] || "logo";
//       return mode === "request" || mode === "both";
//     })
//     .map(b => {
//       const requestMap = {
//         vegan: "Vegan available on request",
//         halal: "Halal certified available on request",
//         kosher: "Kosher certified available on request",
//         biodegradable: "Biodegradable documentation available on request",
//         packaged_usa: "Packaged in the USA confirmation available on request",
//         made_usa: "Made in the USA confirmation available on request",
//         eu_approved: "EU compliant ingredients available on request",
//         gmp: "GMP documentation available on request",
//         haccp: "HACCP documentation available on request",
//         fda: "FDA registered facility confirmation available on request",
//       };
//       const lineText =
//         (bannerModes[b.id] || "logo") === "request"
//           ? (requestMap[b.id] || `${b.label} available on request`)
//           : (getBannerText(spec, b) || "—");
//       return `<tr><td>${getBannerClaimLabel(b)}</td><td>${lineText}</td></tr>`;
//     })
//     .join("");

//   const imgTag = spec.imageDataUrl
//     ? `<img class="prod-img" src="${spec.imageDataUrl}" alt="Product"/>`
//     : `<div class="img-ph"><span style="font-size:24px">📷</span><span>No image<br/>uploaded</span></div>`;

//   const headerLeftHTML = `
//       <div class="hdr-left">
//         <div>
//           <div class="doc-title">${specFormat === "pre-sales" ? "Pre-Sales" : "Sales"} Spec Sheet<br/>${spec.productCategory||"Product"}</div>
//           <div class="doc-sub">Product Specification Sheet</div>
//         </div>
//         <div class="brand-contact">${brandContactHTML || "—"}</div>
//       </div>`;

//   const headerRightHTML = `<div class="hdr-right">${brandLogoHTML}</div>`;

//   const page2Header = `
//     <div class="page2-header">
//       ${headerLeftHTML.replace('hdr-left', 'hdr-left')}
//       ${headerRightHTML.replace('hdr-right', 'hdr-right')}
//     </div>`;

//   const nfVerticalHTML = `<div class="nf-wrap">
//     <div class="nf-title">Nutrition Facts</div>
//     <div class="nf-srv">${spec.nf_verticalServings || spec.nf_servings || "—"} servings per container<br/><b>Serving size</b> ${spec.nf_verticalServingSize || spec.nf_servingSize || "—"}</div>
//     <div class="nf-cal"><span class="nf-cal-lbl">Amount per serving<br/><b>Calories</b></span><span class="nf-cal-val">${spec.nf_calories||"0"}</span></div>
//     <div class="nf-dvh">% Daily Value*</div>
//     <div class="nr"><span><b>Total Fat</b> ${spec.nf_totalFat||"0g"}</span><span><b>${spec.nf_totalFatDV||"0%"}</b></span></div>
//     <div class="nr ind"><span>Saturated Fat ${spec.nf_satFat||"0g"}</span><span><b>${spec.nf_satFatDV||"0%"}</b></span></div>
//     <div class="nr ind"><span><i>Trans</i> Fat ${spec.nf_transFat||"0g"}</span><span></span></div>
//     <div class="nr"><span><b>Cholesterol</b> ${spec.nf_cholesterol||"0mg"}</span><span><b>${spec.nf_cholesterolDV||"0%"}</b></span></div>
//     <div class="nr"><span><b>Sodium</b> ${spec.nf_sodium||"0mg"}</span><span><b>${spec.nf_sodiumDV||"0%"}</b></span></div>
//     <div class="nr"><span><b>Total Carbohydrate</b> ${spec.nf_totalCarb||"0g"}</span><span><b>${spec.nf_totalCarbDV||"0%"}</b></span></div>
//     <div class="nr ind"><span>Dietary Fiber ${spec.nf_fiber||"0g"}</span><span><b>${spec.nf_fiberDV||"0%"}</b></span></div>
//     <div class="nr ind"><span>Total Sugars ${spec.nf_sugars||"0g"}</span><span></span></div>
//     <div class="nr ind2"><span>Includes ${spec.nf_addedSugars||"0g"} Added Sugars</span><span><b>${spec.nf_addedSugarsDV||"0%"}</b></span></div>
//     <div class="nr thick"><span><b>Protein</b> ${spec.nf_protein||"0g"}</span><span></span></div>
//     <div class="nf-vits">
//       <div class="nf-vit">Vitamin D ${spec.nf_vitD||"0mcg"} <span style="float:right;font-weight:800">${spec.nf_vitDDV||"0%"}</span></div>
//       <div class="nf-vit">Calcium ${spec.nf_calcium||"0mg"} <span style="float:right;font-weight:800">${spec.nf_calciumDV||"0%"}</span></div>
//       <div class="nf-vit">Iron ${spec.nf_iron||"0mg"} <span style="float:right;font-weight:800">${spec.nf_ironDV||"0%"}</span></div>
//       <div class="nf-vit">Potassium ${spec.nf_potassium||"0mg"} <span style="float:right;font-weight:800">${spec.nf_potassiumDV||"0%"}</span></div>
//     </div>
//     <div class="nf-foot">* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.</div>
//   </div>`;

//   const nfLinearHTML = `<div class="nf-linear-wrap">
//     <div class="nf-linear-line">
//       <span class="nf-linear-facts">Nutrition Facts</span>
//       <span>Servings: ${spec.nf_linearServings || spec.nf_servings || "—"}, </span>
//       <span><b>Serv. size:</b> ${spec.nf_linearServingSize || spec.nf_servingSize || "—"}, </span>
//       <span>Amount per serving: </span>
//       <span><b>Calories ${spec.nf_linearCalories || spec.nf_calories || "0"}</b>, </span>
//       <span><b>Total Fat</b> ${spec.nf_linearTotalFat || spec.nf_totalFat || "0g"} (${spec.nf_linearTotalFatDV || spec.nf_totalFatDV || "0%"} DV), </span>
//       <span>Sat. Fat ${spec.nf_linearSatFat || spec.nf_satFat || "0g"} (${spec.nf_linearSatFatDV || spec.nf_satFatDV || "0%"} DV), </span>
//       <span><i>Trans</i> Fat ${spec.nf_linearTransFat || spec.nf_transFat || "0g"}, </span>
//       <span><b>Cholest.</b> ${spec.nf_linearCholesterol || spec.nf_cholesterol || "0mg"} (${spec.nf_linearCholesterolDV || spec.nf_cholesterolDV || "0%"} DV), </span>
//       <span><b>Sodium</b> ${spec.nf_linearSodium || spec.nf_sodium || "0mg"} (${spec.nf_linearSodiumDV || spec.nf_sodiumDV || "0%"} DV), </span>
//       <span><b>Total Carb.</b> ${spec.nf_linearTotalCarb || spec.nf_totalCarb || "0g"} (${spec.nf_linearTotalCarbDV || spec.nf_totalCarbDV || "0%"} DV), </span>
//       <span>Fiber ${spec.nf_linearFiber || spec.nf_fiber || "0g"} (${spec.nf_linearFiberDV || spec.nf_fiberDV || "0%"} DV), </span>
//       <span>Total Sugars ${spec.nf_linearSugars || spec.nf_sugars || "0g"}, </span>
//       <span>Incl. ${spec.nf_linearAddedSugars || spec.nf_addedSugars || "0g"} Added Sugars, ${spec.nf_linearAddedSugarsDV || spec.nf_addedSugarsDV || "0%"} DV, </span>
//       <span><b>Protein</b> ${spec.nf_linearProtein || spec.nf_protein || "0g"}, </span>
//       <span>Vit. D (${spec.nf_linearVitDDV || spec.nf_vitDDV || "0%"} DV), </span>
//       <span>Calcium (${spec.nf_linearCalciumDV || spec.nf_calciumDV || "0%"} DV), </span>
//       <span>Iron (${spec.nf_linearIronDV || spec.nf_ironDV || "0%"} DV), </span>
//       <span>Potas. (${spec.nf_linearPotassiumDV || spec.nf_potassiumDV || "0%"} DV).</span>
//     </div>
//   </div>`;

//   const showVertical = spec.nf_showVertical !== false;
//   const showLinear = !!spec.nf_showLinear;
//   const nfParts = [];
//   if (showVertical) nfParts.push(nfVerticalHTML);
//   if (showLinear) nfParts.push(nfLinearHTML);
//   const nfHTML = nfParts.length ? `<div class="nf-stack">${nfParts.join("")}</div>` : "";

//   const compliance = spec.complianceText?.trim() ||
//     "The ingredients used in this product are food-grade and are permitted for use in food products sold in both the United States and Canada. They are considered Generally Recognized as Safe (GRAS) in the United States, or approved for use under the Canadian Food and Drug Regulations and the Safe Food for Canadians Regulations, when used in accordance with good manufacturing practices. This statement confirms that the ingredients are legally accepted and safe for use in food products distributed in the United States and Canada.";

//   const batchRows = Array.isArray(spec.batchRows) ? spec.batchRows : [];
//   const batchHTML = spec.showBatchResults && batchRows.length
//     ? `<div class="batch-block">
//         <div class="sec-hdr">${spec.batchResultsTitle || "Product Batch Test Results"}</div>
//         <div class="batch-sub">${spec.batchResultsSub || ""}</div>
//         <table class="batch-table">
//           <thead><tr><th>Test</th><th>Method</th><th>Upper Limit</th><th>Results</th></tr></thead>
//           <tbody>
//             ${batchRows.map(r => r.isSection
//               ? `<tr class="section-row"><td colspan="4">${r.category || ""}</td></tr>`
//               : `<tr><td>${r.test || ""}</td><td>${r.method || ""}</td><td>${r.upperLimit || ""}</td><td>${r.results || ""}</td></tr>`
//             ).join("")}
//           </tbody>
//         </table>
//       </div>`
//     : "";

//   const customProductInfoRowsHTML = Array.isArray(spec.customProductInfoRows)
//     ? spec.customProductInfoRows
//         .filter(row => (row?.title || "").trim() || (row?.text || "").trim())
//         .map(row => `<tr><td>${row.title || "—"}</td><td>${row.text || "—"}</td></tr>`)
//         .join("")
//     : "";

//   const footerText = `The information contained here is the Private & Intellectual Property of ${B.name}.`;

//   return `<!DOCTYPE html><html><head><meta charset="UTF-8"/>
//   <title>${spec.productName||"Spec Sheet"}</title>
//   <style>${css}</style></head><body>
//   <div class="page">
//     <div class="hdr">
//       ${headerLeftHTML}
//       ${headerRightHTML}
//     </div>
//     ${bannerHTML}
//     <div class="mgrid">
//       <table class="itable">
//         <tr><td>Product Name</td><td>${spec.productName||"—"}</td></tr>
//         <tr><td>Product ID</td><td>${spec.productId||"—"}</td></tr>
//         <tr><td>Appearance</td><td>${spec.appearance||"—"}</td></tr>
//         <tr><td>Ingredients</td><td>${ingDisplay}</td></tr>
//         <tr><td>Storage</td><td>${spec.storage||"Store in a tightly sealed container, away from direct sunlight, moisture, heat, and freezing temperatures."}</td></tr>
//         <tr><td>Shelf-Life / Best-By</td><td>${spec.shelfLife||"A minimum of 12–18 months from manufacture date, under proper storage conditions."}</td></tr>
//       </table>
//       ${imgTag}
//     </div>
//     <div class="sec-hdr">Product Information</div>
//     <table class="stable">
//       <tr><td>Kosher Status</td><td>${spec.kosher||"—"}</td></tr>
//       <tr><td>Halal Status</td><td>${spec.halal||"—"}</td></tr>
//       <tr><td>Vegan Status</td><td>${spec.vegan||"—"}</td></tr>
//       <tr><td>Allergen Status</td><td>${spec.allergen||"This product does not contain any Major Food Allergens"}</td></tr>
//       ${customProductInfoRowsHTML}
//       <tr><td>Gluten Status</td><td>${spec.gluten||"—"}</td></tr>
//       <tr><td>GMO Status</td><td>${spec.gmo||"—"}</td></tr>
//       <tr><td>Taste</td><td>${spec.taste||"—"}</td></tr>
//       <tr><td>Odor</td><td>${spec.odor||"—"}</td></tr>
//       <tr><td>Bio Product</td><td>${spec.bio||"No"}</td></tr>
//       <tr><td>Dangerous Goods</td><td>${spec.dangerous||"No"}</td></tr>
//     </table>
//     ${claimRowsHTML ? `<div class="claims-block"><div class="claims-title">Selected Header Claims</div><table class="claims-table">${claimRowsHTML}</table></div>` : ""}
//     ${batchHTML}
//     <div class="pg-foot">${footerText}</div>
//     <div class="page-break"></div>
//     <div class="nf-sec">
//       ${nfHTML}
//       <div class="nf-ings">
//         <div class="ing-title">Ingredients</div>
//         <div class="ing-text">${ingDisplay}</div>
//         <div class="compliance"><b>Statement of Compliance – U.S. &amp; Canada</b><br/>${compliance}</div>
//       </div>
//     </div>
//     <div class="pg-foot">${footerText}</div>
//   </div>
//   </body></html>`;
// }

// /* ─────────────────────────────────────────────────────────────────
//    SPEC SHEET MODAL
// ───────────────────────────────────────────────────────────────── */
// function SpecSheetModal({ ings, onClose, initialState, onStateChange }) {
//   const DEFAULT_BATCH_ROWS = [
//     { isSection:true, category:"Microbiological" },
//     {  test:"Total Plate Count", method:"USP61", upperLimit:"< 1,000 cfu/g", results:"Conforms" },
//     {  test:"Yeast / Mold", method:"USP61", upperLimit:"< 100 cfu/g", results:"Conforms" },
//     {  test:"Coliforms", method:"USP62", upperLimit:"< 10 cfu/g", results:"Conforms" },
//     { test:"E. Coli", method:"USP62", upperLimit:"< 10 cfu/g", results:"Conforms" },
//     { test:"Staphylococcus aureus", method:"USP62", upperLimit:"Absent", results:"Conforms" },
//     { test:"Salmonella", method:"USP62", upperLimit:"Absent", results:"Conforms" },
//     { isSection:true, category:"Heavy Metals" },
//     {  test:"Arsenic (As)", method:"AOAC 2015.01", upperLimit:"3 ppm", results:"Conforms" },
//     { test:"Lead (Pb)", method:"AOAC 2015.01", upperLimit:"4 ppm", results:"Conforms" },
//     { test:"Cadmium (Cd)", method:"AOAC 2015.01", upperLimit:"2 ppm", results:"Conforms" },
//     { test:"Mercury (Hg)", method:"AOAC 2015.01", upperLimit:"1 ppm", results:"Conforms" },
//   ];

//   const [brand, setBrand] = useState(initialState?.brand || "brewglitter");
//   const [customBrand, setCustomBrand] = useState(initialState?.customBrand || {
//     name: "", tagline: "", website: "", address: "", phone: "", email: "", logo: null,
//   });
//   const [img, setImg] = useState(initialState?.img || null);
//   const [selectedBanners, setSelectedBanners] = useState(initialState?.selectedBanners || []);
//   const [specFormat, setSpecFormat] = useState(initialState?.specFormat || "sales");
//   const [tab, setTab] = useState(initialState?.tab || "header-product");
//   const [sp, setSp] = useState(initialState?.sp || {
//     productName:"", productId:"", productCategory:"Rimming Sugar",
//     appearance:"", ingredientsOverride:"", storage:"", shelfLife:"",
//     kosher:"Can be added to Kosher Certificate upon request",
//     halal:"Halal", vegan:"This product is not suitable for Vegan & Vegetarian diets.",
//     allergen:"This product does not contain any Major Food Allergens (as defined in the Food Allergen Labeling and Consumer Protection Act)",
//     gluten:"Gluten Free", gmo:"Non-GMO", taste:"Sweet", odor:"Sweet",
//     bio:"No", dangerous:"No", complianceText:"",
//     customProductInfoRows:[],
//     bannerDisplayModes:{},
//     showBatchResults:false, batchResultsTitle:"Product Batch Test Results", batchResultsSub:"",
//     batchRows: DEFAULT_BATCH_ROWS,
//     nf_inputMode:"profile",
//     nf_showIngredientFDA:false, nf_showIngredientCanada:false, nf_showIngredientFrench:false,
//     nf_directCalories:"", nf_directTotalFat:"", nf_directSatFat:"", nf_directTransFat:"",
//     nf_directCholesterol:"", nf_directSodium:"", nf_directTotalCarb:"", nf_directFiber:"",
//     nf_directSugars:"", nf_directAddedSugars:"", nf_directProtein:"", nf_directVitD:"",
//     nf_directCalcium:"", nf_directIron:"", nf_directPotassium:"",
//     nf_servingSize:"100 grams (100g)", nf_servings:"~113",
//     nf_verticalServingSize:"100 grams (100g)", nf_verticalServings:"~113",
//     nf_linearServingSize:"100 grams (100g)", nf_linearServings:"~113",
//     nf_showVertical:true, nf_showLinear:false,
//   });

//   const [nutrientProfiles, setNutrientProfiles] = useState(
//     initialState?.nutrientProfiles || (ings || []).map(i => blankNutrientProfile(i.name || ""))
//   );

//   useEffect(() => {
//     setNutrientProfiles(prev => {
//       const byName = new Map((prev || []).map(p => [String(p.name || "").trim().toLowerCase(), p]));
//       return (ings || []).filter(i => i.name?.trim()).map(i => {
//         const key = i.name.trim().toLowerCase();
//         const existing = byName.get(key);
//         return existing ? { ...existing, name: i.name } : blankNutrientProfile(i.name);
//       });
//     });
//   }, [ings]);

//   useEffect(() => {
//     onStateChange?.({ brand, customBrand, img, selectedBanners, specFormat, tab, sp, nutrientProfiles });
//   }, [brand, customBrand, img, selectedBanners, specFormat, tab, sp, nutrientProfiles, onStateChange]);

//   const calcNutrition = useMemo(
//     () => sp.nf_inputMode === "direct"
//       ? buildDirectNutritionFields(sp)
//       : calcNutritionFromProfiles(ings, nutrientProfiles, sp.nf_verticalServingSize || sp.nf_servingSize),
//     [ings, nutrientProfiles, sp]
//   );
//   const calcNutritionLinear = useMemo(
//     () => sp.nf_inputMode === "direct"
//       ? buildDirectNutritionFields(sp)
//       : calcNutritionFromProfiles(ings, nutrientProfiles, sp.nf_linearServingSize || sp.nf_servingSize),
//     [ings, nutrientProfiles, sp]
//   );

//   const set = (k,v) => setSp(p=>({...p,[k]:v}));
//   const setCustom = (k,v) => setCustomBrand(prev => ({ ...prev, [k]: v }));
//   const toggleBanner = (id) => setSelectedBanners(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
//   const setBannerMode = (id, mode) => setSp(prev => ({
//     ...prev,
//     bannerDisplayModes: { ...(prev.bannerDisplayModes || {}), [id]: mode }
//   }));

//   const handleImg = (e) => {
//     const f = e.target.files?.[0]; if(!f) return;
//     const r = new FileReader(); r.onload = ev => setImg(ev.target.result); r.readAsDataURL(f);
//   };
//   const handleCustomLogo = (e) => {
//     const f = e.target.files?.[0]; if(!f) return;
//     const r = new FileReader(); r.onload = ev => setCustom("logo", ev.target.result); r.readAsDataURL(f);
//   };

//   const updBatchRow = (idx, key, value) => {
//     setSp(prev => ({
//       ...prev,
//       batchRows: (prev.batchRows || DEFAULT_BATCH_ROWS).map((row, i) => i === idx ? { ...row, [key]: value } : row)
//     }));
//   };

//   const addCustomProductInfoRow = () => {
//     setSp(prev => ({
//       ...prev,
//       customProductInfoRows: [...(prev.customProductInfoRows || []), { title:"", text:"" }]
//     }));
//   };

//   const updCustomProductInfoRow = (idx, key, value) => {
//     setSp(prev => ({
//       ...prev,
//       customProductInfoRows: (prev.customProductInfoRows || []).map((row, i) =>
//         i === idx ? { ...row, [key]: value } : row
//       )
//     }));
//   };

//   const delCustomProductInfoRow = (idx) => {
//     setSp(prev => ({
//       ...prev,
//       customProductInfoRows: (prev.customProductInfoRows || []).filter((_, i) => i !== idx)
//     }));
//   };

//   const doGenerate = () => {
//     const nutritionFields = calcNutrition?.fields || {};
//     const linearNutritionFields = calcNutritionLinear?.fields || {};
//     const html = buildSpecHTML(
//       brand,
//       {
//         ...sp,
//         ...nutritionFields,
//         nf_verticalServingSize: sp.nf_verticalServingSize || sp.nf_servingSize,
//         nf_verticalServings: sp.nf_verticalServings || sp.nf_servings,
//         nf_linearServingSize: sp.nf_linearServingSize || sp.nf_servingSize,
//         nf_linearServings: sp.nf_linearServings || sp.nf_servings,
//         nf_linearCalories: linearNutritionFields.nf_calories || "0",
//         nf_linearTotalFat: linearNutritionFields.nf_totalFat || "0g",
//         nf_linearTotalFatDV: linearNutritionFields.nf_totalFatDV || "0%",
//         nf_linearSatFat: linearNutritionFields.nf_satFat || "0g",
//         nf_linearSatFatDV: linearNutritionFields.nf_satFatDV || "0%",
//         nf_linearTransFat: linearNutritionFields.nf_transFat || "0g",
//         nf_linearCholesterol: linearNutritionFields.nf_cholesterol || "0mg",
//         nf_linearCholesterolDV: linearNutritionFields.nf_cholesterolDV || "0%",
//         nf_linearSodium: linearNutritionFields.nf_sodium || "0mg",
//         nf_linearSodiumDV: linearNutritionFields.nf_sodiumDV || "0%",
//         nf_linearTotalCarb: linearNutritionFields.nf_totalCarb || "0g",
//         nf_linearTotalCarbDV: linearNutritionFields.nf_totalCarbDV || "0%",
//         nf_linearFiber: linearNutritionFields.nf_fiber || "0g",
//         nf_linearFiberDV: linearNutritionFields.nf_fiberDV || "0%",
//         nf_linearSugars: linearNutritionFields.nf_sugars || "0g",
//         nf_linearAddedSugars: linearNutritionFields.nf_addedSugars || "0g",
//         nf_linearAddedSugarsDV: linearNutritionFields.nf_addedSugarsDV || "0%",
//         nf_linearProtein: linearNutritionFields.nf_protein || "0g",
//         nf_linearVitDDV: linearNutritionFields.nf_vitDDV || "0%",
//         nf_linearCalciumDV: linearNutritionFields.nf_calciumDV || "0%",
//         nf_linearIronDV: linearNutritionFields.nf_ironDV || "0%",
//         nf_linearPotassiumDV: linearNutritionFields.nf_potassiumDV || "0%",
//         imageDataUrl: img,
//       },
//       ings,
//       customBrand,
//       selectedBanners,
//       specFormat
//     );
//     const w = window.open("", "_blank", `popup=yes,scrollbars=yes,resizable=yes,width=${Math.floor(window.screen.availWidth * 0.96)},height=${Math.floor(window.screen.availHeight * 0.94)},left=10,top=10`);
//     if (!w) return;
//     w.document.write(html);
//     w.document.close();
//     w.focus();
//   };

//   const TABS = [
//     {k:"header-product",l:"Header & Product Info"},
//     {k:"nutrition",l:"Nutrition Facts"},
//     {k:"compliance",l:"Compliance"}
//   ];

//   const B = BRANDS[brand];
//   const Field = ({label, k, rows, placeholder}) => (
//     <div style={{display:"flex",flexDirection:"column",gap:3}}>
//       <label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>{label}</label>
//       {rows
//         ? <textarea rows={rows} value={sp[k]||""} onChange={e=>set(k,e.target.value)} placeholder={placeholder||""} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"inherit",fontSize:12,padding:"6px 8px",outline:"none",resize:"vertical"}}/>
//         : <input type="text" value={sp[k]||""} onChange={e=>set(k,e.target.value)} placeholder={placeholder||""} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"'JetBrains Mono',monospace",fontSize:12,padding:"6px 8px",outline:"none"}}/>
//       }
//     </div>
//   );

//   const DirectNField = ({label, k, unit=""}) => (
//     <div style={{display:"flex",flexDirection:"column",gap:3}}>
//       <label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>{label}</label>
//       <div style={{display:"flex",alignItems:"center",gap:6}}>
//         <input type="number" step="0.01" min="0" value={sp[k]||""} onChange={e=>set(k,e.target.value)} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"var(--mono)",fontSize:12,padding:"6px 8px",outline:"none",width:"100%"}}/>
//         {unit ? <span style={{fontSize:11,color:"var(--g500)",fontFamily:"var(--mono)",minWidth:34}}>{unit}</span> : null}
//       </div>
//     </div>
//   );

//   const nutritionPreviewHTML = buildNutritionPreviewHTML({
//     ...sp,
//     ...(calcNutrition?.fields || {}),
//     ingredientsPreviewText: sp.ingredientsOverride?.trim() || ings.filter(i=>i.name?.trim()).map(i=>i.name.trim().toUpperCase()).join(", "),
//     nf_verticalServingSize: sp.nf_verticalServingSize || sp.nf_servingSize,
//     nf_verticalServings: sp.nf_verticalServings || sp.nf_servings,
//     nf_linearServingSize: sp.nf_linearServingSize || sp.nf_servingSize,
//     nf_linearServings: sp.nf_linearServings || sp.nf_servings,
//     nf_linearCalories: calcNutritionLinear?.fields?.nf_calories || "0",
//     nf_linearTotalFat: calcNutritionLinear?.fields?.nf_totalFat || "0g",
//     nf_linearTotalFatDV: calcNutritionLinear?.fields?.nf_totalFatDV || "0%",
//     nf_linearSatFat: calcNutritionLinear?.fields?.nf_satFat || "0g",
//     nf_linearSatFatDV: calcNutritionLinear?.fields?.nf_satFatDV || "0%",
//     nf_linearTransFat: calcNutritionLinear?.fields?.nf_transFat || "0g",
//     nf_linearCholesterol: calcNutritionLinear?.fields?.nf_cholesterol || "0mg",
//     nf_linearCholesterolDV: calcNutritionLinear?.fields?.nf_cholesterolDV || "0%",
//     nf_linearSodium: calcNutritionLinear?.fields?.nf_sodium || "0mg",
//     nf_linearSodiumDV: calcNutritionLinear?.fields?.nf_sodiumDV || "0%",
//     nf_linearTotalCarb: calcNutritionLinear?.fields?.nf_totalCarb || "0g",
//     nf_linearTotalCarbDV: calcNutritionLinear?.fields?.nf_totalCarbDV || "0%",
//     nf_linearFiber: calcNutritionLinear?.fields?.nf_fiber || "0g",
//     nf_linearFiberDV: calcNutritionLinear?.fields?.nf_fiberDV || "0%",
//     nf_linearSugars: calcNutritionLinear?.fields?.nf_sugars || "0g",
//     nf_linearAddedSugars: calcNutritionLinear?.fields?.nf_addedSugars || "0g",
//     nf_linearAddedSugarsDV: calcNutritionLinear?.fields?.nf_addedSugarsDV || "0%",
//     nf_linearProtein: calcNutritionLinear?.fields?.nf_protein || "0g",
//     nf_linearVitDDV: calcNutritionLinear?.fields?.nf_vitDDV || "0%",
//     nf_linearCalciumDV: calcNutritionLinear?.fields?.nf_calciumDV || "0%",
//     nf_linearIronDV: calcNutritionLinear?.fields?.nf_ironDV || "0%",
//     nf_linearPotassiumDV: calcNutritionLinear?.fields?.nf_potassiumDV || "0%",
//   });

//   const wholeSheetPreviewHTML = buildSpecHTML(
//     brand,
//     {
//       ...sp,
//       ...(calcNutrition?.fields || {}),
//       imageDataUrl: img,
//       nf_verticalServingSize: sp.nf_verticalServingSize || sp.nf_servingSize,
//       nf_verticalServings: sp.nf_verticalServings || sp.nf_servings,
//       nf_linearServingSize: sp.nf_linearServingSize || sp.nf_servingSize,
//       nf_linearServings: sp.nf_linearServings || sp.nf_servings,
//       nf_linearCalories: calcNutritionLinear?.fields?.nf_calories || "0",
//       nf_linearTotalFat: calcNutritionLinear?.fields?.nf_totalFat || "0g",
//       nf_linearTotalFatDV: calcNutritionLinear?.fields?.nf_totalFatDV || "0%",
//       nf_linearSatFat: calcNutritionLinear?.fields?.nf_satFat || "0g",
//       nf_linearSatFatDV: calcNutritionLinear?.fields?.nf_satFatDV || "0%",
//       nf_linearTransFat: calcNutritionLinear?.fields?.nf_transFat || "0g",
//       nf_linearCholesterol: calcNutritionLinear?.fields?.nf_cholesterol || "0mg",
//       nf_linearCholesterolDV: calcNutritionLinear?.fields?.nf_cholesterolDV || "0%",
//       nf_linearSodium: calcNutritionLinear?.fields?.nf_sodium || "0mg",
//       nf_linearSodiumDV: calcNutritionLinear?.fields?.nf_sodiumDV || "0%",
//       nf_linearTotalCarb: calcNutritionLinear?.fields?.nf_totalCarb || "0g",
//       nf_linearTotalCarbDV: calcNutritionLinear?.fields?.nf_totalCarbDV || "0%",
//       nf_linearFiber: calcNutritionLinear?.fields?.nf_fiber || "0g",
//       nf_linearFiberDV: calcNutritionLinear?.fields?.nf_fiberDV || "0%",
//       nf_linearSugars: calcNutritionLinear?.fields?.nf_sugars || "0g",
//       nf_linearAddedSugars: calcNutritionLinear?.fields?.nf_addedSugars || "0g",
//       nf_linearAddedSugarsDV: calcNutritionLinear?.fields?.nf_addedSugarsDV || "0%",
//       nf_linearProtein: calcNutritionLinear?.fields?.nf_protein || "0g",
//       nf_linearVitDDV: calcNutritionLinear?.fields?.nf_vitDDV || "0%",
//       nf_linearCalciumDV: calcNutritionLinear?.fields?.nf_calciumDV || "0%",
//       nf_linearIronDV: calcNutritionLinear?.fields?.nf_ironDV || "0%",
//       nf_linearPotassiumDV: calcNutritionLinear?.fields?.nf_potassiumDV || "0%",
//       showBatchResults: sp.showBatchResults,
//     },
//     ings,
//     customBrand,
//     selectedBanners,
//     specFormat
//   );

//   const currentTabIndex = TABS.findIndex(t => t.k === tab);
//   const prevTab = currentTabIndex > 0 ? TABS[currentTabIndex - 1] : null;
//   const nextTab = currentTabIndex < TABS.length - 1 ? TABS[currentTabIndex + 1] : null;

//   return (
//     <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.75)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>

//       <div style={{background:"var(--white)",border:"1px solid var(--g300)",borderRadius:10,width:"min(1680px,98vw)",height:"min(94vh,1200px)",display:"flex",flexDirection:"column",overflow:"hidden",boxShadow:"0 24px 60px rgba(0,0,0,.6)"}}>
//         <div style={{background:"var(--g800)",padding:"14px 20px",display:"flex",alignItems:"center",gap:12,borderBottom:"1px solid var(--g200)",flexShrink:0}}>
//           <span style={{fontSize:18}}>📋</span>
//           <div>
//             <div style={{fontSize:14,fontWeight:700,color:"#fff"}}>Create Spec Sheet</div>
//             <div style={{fontSize:11,color:"var(--blue-d)"}}>Ingredients auto-filled from recipe matrix · generates print-ready PDF</div>
//           </div>
//           <div style={{marginLeft:"auto",display:"flex",gap:8,alignItems:"center"}}>
//             <button onClick={doGenerate} style={{background:"var(--blue-600)",color:"#fff",border:"none",borderRadius:5,padding:"8px 16px",fontSize:12,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:5}}>🖨 Generate &amp; Print PDF</button>
//             <button onClick={onClose} style={{background:"rgba(255,255,255,.08)",color:"var(--text)",border:"1px solid var(--g200)",borderRadius:5,padding:"8px 12px",fontSize:12,cursor:"pointer"}}>✕</button>
//           </div>
//         </div>
//         <div style={{background:"var(--g100)",padding:"8px 20px",borderBottom:"1px solid var(--g200)",display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
//           <span style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px",whiteSpace:"nowrap"}}>Format:</span>
//           <select value={specFormat} onChange={e=>setSpecFormat(e.target.value)} style={{background:"#fff",border:"1px solid var(--g300)",borderRadius:5,color:"#111827",fontSize:12,fontWeight:600,padding:"6px 10px",outline:"none"}}>
//             <option value="sales">Sales Spec Sheet</option>
//             <option value="pre-sales">Pre-Sales Spec Sheet</option>
//           </select>
//           <span style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px",whiteSpace:"nowrap"}}>Brand:</span>
//           {["pfg","bakell","jdi","brewglitter","custom"].map((k)=> {
//             const b = BRANDS[k];
//             return (
//             <button key={k} onClick={()=>setBrand(k)} style={{
//               padding:"5px 14px",borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",
//               border:`2px solid ${brand===k?b.color:"transparent"}`,
//               background:brand===k?b.color+"22":"rgba(255,255,255,.05)",
//               color:brand===k?b.color:"var(--g600)",transition:"all .15s"
//             }}>{b.name}</button>
//           )})}
//           <div style={{marginLeft:"auto",width:10,height:10,borderRadius:"50%",background:B.color,boxShadow:`0 0 10px ${B.color}99`}}/>
//           <span style={{fontSize:11,color:B.color,fontWeight:700}}>{B.name}</span>
//         </div>
//         <div style={{background:"var(--g50)",padding:"0 20px",borderBottom:"1px solid var(--g200)",display:"flex",gap:0,flexShrink:0}}>
//           {TABS.map(({k,l})=>(
//             <button key={k} onClick={()=>setTab(k)} style={{
//               padding:"10px 16px",fontSize:12,fontWeight:600,cursor:"pointer",
//               border:"none",borderBottom:`2px solid ${tab===k?"var(--blue-500)":"transparent"}`,
//               background:"transparent",color:tab===k?"#93C5FD":"var(--g500)",transition:"all .15s"
//             }}>{l}</button>
//           ))}
//         </div>
//         <div style={{position:"relative",flex:1,minHeight:0,overflow:"hidden"}}>
//           {prevTab && <button onClick={()=>setTab(prevTab.k)} title={prevTab.l} style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",zIndex:5,opacity:.08,transition:"opacity .15s",background:"var(--g800)",color:"#fff",border:"1px solid var(--g300)",borderRadius:999,padding:"10px 12px",cursor:"pointer"}} onMouseEnter={e=>e.currentTarget.style.opacity=.92} onMouseLeave={e=>e.currentTarget.style.opacity=.08}>◀</button>}
//           {nextTab && <button onClick={()=>setTab(nextTab.k)} title={nextTab.l} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",zIndex:5,opacity:.08,transition:"opacity .15s",background:"var(--g800)",color:"#fff",border:"1px solid var(--g300)",borderRadius:999,padding:"10px 12px",cursor:"pointer"}} onMouseEnter={e=>e.currentTarget.style.opacity=.92} onMouseLeave={e=>e.currentTarget.style.opacity=.08}>▶</button>}
//         <div style={{flex:1,minHeight:0,overflowY:"auto",overflowX:"hidden",padding:20,height:"100%",paddingBottom:36}}>
//           <div style={{display:"grid",gap:12}}>
//             {tab==="header-product" && <>
//               {brand === "custom" && (
//                 <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:14}}>
//                   <div style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px",marginBottom:10}}>Custom Brand Setup</div>
//                   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
//                     <div style={{display:"flex",flexDirection:"column",gap:3}}><label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>Brand Name</label><input type="text" value={customBrand.name} onChange={(e)=>setCustom("name", e.target.value)} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"inherit",fontSize:12,padding:"6px 8px",outline:"none"}}/></div>
//                     <div style={{display:"flex",flexDirection:"column",gap:3}}><label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>Website</label><input type="text" value={customBrand.website} onChange={(e)=>setCustom("website", e.target.value)} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"inherit",fontSize:12,padding:"6px 8px",outline:"none"}}/></div>
//                     <div style={{display:"flex",flexDirection:"column",gap:3}}><label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>Address</label><textarea rows={2} value={customBrand.address} onChange={(e)=>setCustom("address", e.target.value)} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"inherit",fontSize:12,padding:"6px 8px",outline:"none",resize:"vertical"}}/></div>
//                     <div style={{display:"flex",flexDirection:"column",gap:3}}><label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>Email</label><input type="text" value={customBrand.email} onChange={(e)=>setCustom("email", e.target.value)} style={{background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#1E293B",fontFamily:"inherit",fontSize:12,padding:"6px 8px",outline:"none"}}/></div>
//                   </div>
//                   <div style={{marginTop:12,display:"flex",alignItems:"center",gap:12}}>
//                     {customBrand.logo ? <img src={customBrand.logo} alt="Custom logo" style={{width:120,height:60,objectFit:"contain",background:"#fff",borderRadius:6,border:"1px solid var(--g300)",padding:6}}/> : <div style={{width:120,height:60,display:"flex",alignItems:"center",justifyContent:"center",border:"2px dashed var(--g300)",borderRadius:6,color:"var(--g500)",fontSize:11}}>No logo</div>}
//                     <div>
//                       <label style={{background:"var(--blue-600)",color:"#fff",padding:"6px 12px",borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",display:"inline-block"}}>{customBrand.logo ? "Change Logo" : "Upload Logo"}<input type="file" accept="image/*" onChange={handleCustomLogo} style={{display:"none"}}/></label>
//                     </div>
//                   </div>
//                 </div>
//               )}

//               <div style={{display:"grid",gridTemplateColumns:"1.15fr .85fr",gap:12}}>
//                 <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:14,display:"grid",gap:10}}>
//                   <div style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px"}}>Header & Banner Settings</div>
//                   <div style={{fontSize:10,color:"var(--g500)",lineHeight:1.5}}>Header is always printed. Choose how each selected banner appears on page 1.</div>
//                   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
//                     {HEADER_BANNERS.map((b) => {
//                       const active = selectedBanners.includes(b.id);
//                       const mode = (sp.bannerDisplayModes || {})[b.id] || "logo";
//                       return (
//                         <div key={b.id} style={{display:"grid",gridTemplateColumns:"auto 1fr 130px",alignItems:"start",gap:8,padding:"9px 10px",border:"1px solid var(--g200)",borderRadius:6,background:"#fff"}}>
//                           <input type="checkbox" checked={active} onChange={() => toggleBanner(b.id)} style={{marginTop:2}}/>
//                           <div style={{display:"grid",gap:3}}>
//                             <div style={{fontSize:12,fontWeight:700,color:"var(--g800)"}}>{b.label}</div>
//                             <div style={{fontSize:10,color:"var(--g500)",lineHeight:1.35}}>
//                               Spec sheet line: {((sp.bannerDisplayModes || {})[b.id] === "request")
//                                 ? ({
//                                     vegan: "Vegan available on request",
//                                     halal: "Halal certified available on request",
//                                     kosher: "Kosher certified available on request",
//                                     biodegradable: "Biodegradable documentation available on request",
//                                     packaged_usa: "Packaged in the USA confirmation available on request",
//                                     made_usa: "Made in the USA confirmation available on request",
//                                     eu_approved: "EU compliant ingredients available on request",
//                                     gmp: "GMP documentation available on request",
//                                     haccp: "HACCP documentation available on request",
//                                     fda: "FDA registered facility confirmation available on request",
//                                   }[b.id] || `${b.label} available on request`)
//                                 : getBannerText(sp, b)}
//                             </div>
//                           </div>
//                           <select disabled={!active} value={mode} onChange={e=>setBannerMode(b.id, e.target.value)} style={{background:active ? "#fff" : "var(--g100)",border:"1px solid var(--g300)",borderRadius:5,color:"#111827",fontSize:11,fontWeight:600,padding:"6px 8px",outline:"none"}}>
//                             <option value="logo">Logo only</option>
//                             <option value="both">Logo + line</option>
//                             <option value="request">Available on request</option>
//                           </select>
//                         </div>
//                       );
//                     })}
//                   </div>
//                 </div>

//                 <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:14}}>
//                   <div style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px",marginBottom:8}}>Product Image</div>
//                   <div style={{display:"flex",alignItems:"center",gap:12}}>
//                     {img ? <img src={img} alt="preview" style={{width:88,height:88,objectFit:"cover",borderRadius:6,border:"1px solid var(--g300)"}}/> : <div style={{width:88,height:88,background:"var(--g800)",borderRadius:6,border:"2px dashed var(--g300)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>📷</div>}
//                     <div>
//                       <label style={{background:"var(--blue-600)",color:"#fff",padding:"6px 12px",borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",display:"inline-block"}}>{img?"Change Image":"Upload Image"}<input type="file" accept="image/*" onChange={handleImg} style={{display:"none"}}/></label>
//                       {img && <button onClick={()=>setImg(null)} style={{marginLeft:8,background:"rgba(239,68,68,.15)",color:"#FCA5A5",border:"1px solid rgba(239,68,68,.25)",borderRadius:5,padding:"6px 10px",fontSize:12,cursor:"pointer"}}>Remove</button>}
//                       <div style={{fontSize:10,color:"var(--g500)",marginTop:5}}>Appears top-right on page 1 only.</div>
//                     </div>
//                   </div>
//                 </div>
//               </div>
//               <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
//                 <Field label="Product Name" k="productName" placeholder="e.g. Chocolate Rimming Sugar"/>
//                 <Field label="Product ID" k="productId" placeholder="e.g. CRS208"/>
//                 <Field label="Product Category" k="productCategory" placeholder="e.g. Rimming Sugar"/>
//               </div>
//               <Field label="Appearance / Description" k="appearance" rows={3} placeholder="Describe flavor profile, appearance, and intended use…"/>
//               <Field label="Ingredients Override (blank = auto-fill from recipe matrix)" k="ingredientsOverride" rows={2} placeholder={`Auto: ${ings.filter(i=>i.name?.trim()).map(i=>i.name.trim().toUpperCase()).join(", ")}`}/>
//               <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
//                 <Field label="Storage Instructions" k="storage" rows={2}/>
//                 <Field label="Shelf Life / Best-By Date" k="shelfLife" placeholder="e.g. 12–18 months from manufacture date"/>
//               </div>

//               <div style={{fontSize:11,color:"var(--g500)",marginBottom:2}}>These populate the Product Information section on the spec sheet.</div>
//               <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
//                 <Field label="Kosher Status" k="kosher"/><Field label="Halal Status" k="halal"/>
//                 <Field label="Vegan Status" k="vegan"/><Field label="Gluten Status" k="gluten"/>
//                 <Field label="GMO Status" k="gmo"/><Field label="Taste" k="taste"/>
//                 <Field label="Odor" k="odor"/><Field label="Bio Product" k="bio"/>
//                 <Field label="Dangerous Goods" k="dangerous"/>
//               </div>
//               <Field label="Allergen Status" k="allergen" rows={2}/>

//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:14,display:"grid",gap:10}}>
//                 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
//                   <div style={{fontSize:11,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".7px"}}>
//                     Additional Product Information Rows
//                   </div>
//                   <button
//                     type="button"
//                     onClick={addCustomProductInfoRow}
//                     style={{
//                       background:"var(--blue-600)",
//                       color:"#fff",
//                       border:"none",
//                       borderRadius:5,
//                       padding:"6px 12px",
//                       fontSize:12,
//                       fontWeight:600,
//                       cursor:"pointer"
//                     }}
//                   >
//                     + Add Row
//                   </button>
//                 </div>

//                 <div style={{fontSize:10,color:"var(--g500)",lineHeight:1.5}}>
//                   These rows will print in Product Information after Allergen Status.
//                 </div>

//                 {(sp.customProductInfoRows || []).length === 0 ? (
//                   <div style={{fontSize:11,color:"var(--g500)"}}>No extra rows added.</div>
//                 ) : (
//                   <div style={{display:"grid",gap:8}}>
//                     {(sp.customProductInfoRows || []).map((row, idx) => (
//                       <div key={idx} style={{display:"grid",gridTemplateColumns:"220px 1fr auto",gap:8,alignItems:"start"}}>
//                         <div style={{display:"flex",flexDirection:"column",gap:3}}>
//                           <label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>
//                             Title
//                           </label>
//                           <input
//                             type="text"
//                             value={row.title || ""}
//                             onChange={e=>updCustomProductInfoRow(idx,"title",e.target.value)}
//                             placeholder="e.g. Country of Origin"
//                             style={{
//                               background:"var(--yinput)",
//                               border:"1.5px solid var(--yborder)",
//                               borderRadius:4,
//                               color:"#1E293B",
//                               fontFamily:"inherit",
//                               fontSize:12,
//                               padding:"6px 8px",
//                               outline:"none"
//                             }}
//                           />
//                         </div>

//                         <div style={{display:"flex",flexDirection:"column",gap:3}}>
//                           <label style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>
//                             Text
//                           </label>
//                           <textarea
//                             rows={2}
//                             value={row.text || ""}
//                             onChange={e=>updCustomProductInfoRow(idx,"text",e.target.value)}
//                             placeholder="Enter the value or description"
//                             style={{
//                               background:"var(--yinput)",
//                               border:"1.5px solid var(--yborder)",
//                               borderRadius:4,
//                               color:"#1E293B",
//                               fontFamily:"inherit",
//                               fontSize:12,
//                               padding:"6px 8px",
//                               outline:"none",
//                               resize:"vertical"
//                             }}
//                           />
//                         </div>

//                         <div style={{paddingTop:21}}>
//                           <button
//                             type="button"
//                             onClick={()=>delCustomProductInfoRow(idx)}
//                             style={{
//                               background:"rgba(239,68,68,.15)",
//                               color:"#FCA5A5",
//                               border:"1px solid rgba(239,68,68,.25)",
//                               borderRadius:5,
//                               padding:"6px 10px",
//                               fontSize:12,
//                               cursor:"pointer"
//                             }}
//                           >
//                             Remove
//                           </button>
//                         </div>
//                       </div>
//                     ))}
//                   </div>
//                 )}
//               </div>

//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:14,display:"grid",gap:10}}>
//                 <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                   <input type="checkbox" checked={!!sp.showBatchResults} onChange={e=>set("showBatchResults", e.target.checked)} />
//                   Add Product Batch Test Results table after Product Information
//                 </label>
//                 {sp.showBatchResults && <>
//                   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
//                     <Field label="Batch Results Section Title" k="batchResultsTitle" placeholder="Product Batch Test Results"/>
//                     <Field label="Batch Results Subtitle" k="batchResultsSub" placeholder="Optional note"/>
//                   </div>
//                   <div style={{overflow:"auto",border:"1px solid var(--g200)",borderRadius:6,background:"#fff"}}>
//                     <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
//                       <thead><tr style={{background:"var(--g800)",color:"#E5E7EB"}}><th style={{padding:"8px 10px",textAlign:"left"}}>Test</th><th style={{padding:"8px 10px",textAlign:"left"}}>Method</th><th style={{padding:"8px 10px",textAlign:"left"}}>Upper Limit</th><th style={{padding:"8px 10px",textAlign:"left"}}>Results</th></tr></thead>
//                       <tbody>
//                         {(sp.batchRows || DEFAULT_BATCH_ROWS).map((row, idx) => row.isSection ? (
//                           <tr key={idx} style={{background:"var(--g100)"}}>
//                             <td colSpan={4} style={{padding:"6px",borderTop:"1px solid var(--g200)"}}>
//                               <input value={row.category || ""} onChange={e=>updBatchRow(idx, "category", e.target.value)} placeholder="Section title" style={{width:"100%",background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#111827",fontFamily:"inherit",fontSize:11,padding:"6px 8px",outline:"none",fontWeight:700}} />
//                             </td>
//                           </tr>
//                         ) : (
//                           <tr key={idx}>
//                             {["test","method","upperLimit","results"].map(k => (
                            
//                               <td key={k} style={{padding:"4px 6px",borderTop:"1px solid var(--g200)"}}>
//                                 <input value={row[k] || ""} onChange={e=>updBatchRow(idx, k, e.target.value)} style={{width:"100%",background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#111827",fontFamily:"inherit",fontSize:11,padding:"5px 6px",outline:"none"}} />
//                               </td>
//                             ))}
//                           </tr>
//                         ))}
//                       </tbody>
//                     </table>
//                   </div>
//                 </>}
//               </div>
//             </>}

//             {tab==="nutrition" && <>
//               <div style={{fontSize:11,color:"var(--g500)",marginBottom:2}}>Ingredient names are pulled from the recipe matrix. Enter per-100g nutrient values for each ingredient below to auto-calculate the nutrition label.</div>
//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:12,display:"grid",gap:10,marginBottom:10}}>
//                 <div style={{fontSize:10,fontWeight:700,color:"var(--blue-d)",textTransform:"uppercase",letterSpacing:".7px"}}>Nutrition Label Generator</div>
//                 <div style={{display:"grid",gap:12}}>
//                   <div style={{display:"flex",flexDirection:"column",gap:6,maxWidth:420}}>
//                     <div style={{fontSize:10,fontWeight:700,color:"var(--g600)",textTransform:"uppercase",letterSpacing:".6px"}}>
//                       Input Entry
//                     </div>
//                     <div style={{display:"inline-flex",alignItems:"center",padding:3,background:"#fff",border:"1px solid var(--g300)",borderRadius:999,gap:3,width:"100%"}}>
//                       <button
//                         type="button"
//                         onClick={()=>set("nf_inputMode","profile")}
//                         style={{
//                           flex:1,
//                           border:"none",
//                           borderRadius:999,
//                           padding:"7px 12px",
//                           cursor:"pointer",
//                           fontSize:12,
//                           fontWeight:600,
//                           textAlign:"center",
//                           background:sp.nf_inputMode==="profile" ? "var(--blue-600)" : "transparent",
//                           color:sp.nf_inputMode==="profile" ? "#fff" : "var(--g800)",
//                           transition:"all .15s"
//                         }}
//                       >
//                         Profile Table
//                       </button>
//                       <button
//                         type="button"
//                         onClick={()=>set("nf_inputMode","direct")}
//                         style={{
//                           flex:1,
//                           border:"none",
//                           borderRadius:999,
//                           padding:"7px 12px",
//                           cursor:"pointer",
//                           fontSize:12,
//                           fontWeight:600,
//                           textAlign:"center",
//                           background:sp.nf_inputMode==="direct" ? "var(--blue-600)" : "transparent",
//                           color:sp.nf_inputMode==="direct" ? "#fff" : "var(--g800)",
//                           transition:"all .15s"
//                         }}
//                       >
//                         Direct Entry
//                       </button>
//                     </div>
//                   </div>

//                   <div style={{display:"grid",gridTemplateColumns:"repeat(3, minmax(220px, 1fr))",gap:10}}>
//                     <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                       <input type="checkbox" checked={!!sp.nf_showVertical} onChange={e=>set("nf_showVertical", e.target.checked)}/>
//                       Standard vertical label
//                     </label>
//                     <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                       <input type="checkbox" checked={!!sp.nf_showLinear} onChange={e=>set("nf_showLinear", e.target.checked)}/>
//                       Linear display
//                     </label>
//                     <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                       <input type="checkbox" checked={!!sp.nf_showIngredientFDA} onChange={e=>set("nf_showIngredientFDA", e.target.checked)}/>
//                       FDA
//                     </label>
//                     <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                       <input type="checkbox" checked={!!sp.nf_showIngredientCanada} onChange={e=>set("nf_showIngredientCanada", e.target.checked)}/>
//                       Canada
//                     </label>
//                     <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:"var(--g800)",fontWeight:600,cursor:"pointer"}}>
//                       <input type="checkbox" checked={!!sp.nf_showIngredientFrench} onChange={e=>set("nf_showIngredientFrench", e.target.checked)}/>
//                       French
//                     </label>
//                   </div>
//                 </div>
//               </div>

//               <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
//                 <Field label="Standard Label Serving Size" k="nf_verticalServingSize" placeholder="e.g. 15g or 1 mint (2g)"/>
//                 <Field label="Standard Label Servings Per Container" k="nf_verticalServings" placeholder="e.g. 7.6"/>
//                 <Field label="Linear Label Serving Size" k="nf_linearServingSize" placeholder="e.g. 15g or 1 mint (2g)"/>
//                 <Field label="Linear Label Servings Per Container" k="nf_linearServings" placeholder="e.g. 7.6"/>
//               </div>

//               {sp.nf_inputMode === "profile" ? (
//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:12,display:"grid",gap:8}}>
//                 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
//                   <div style={{fontSize:10,fontWeight:700,color:"var(--blue-d)",textTransform:"uppercase",letterSpacing:".7px"}}>Per-100g Ingredient Nutrient Profile Table</div>
//                   <div style={{fontSize:10,color:"var(--g500)"}}>Formula % comes from the recipe matrix · edit nutrient values only</div>
//                 </div>
//                 <div style={{overflow:"auto",border:"1px solid var(--g200)",borderRadius:6,background:"#fff",maxWidth:"100%",maxHeight:"52vh",boxShadow:"inset 0 0 0 1px rgba(0,0,0,.02)",scrollbarWidth:"auto"}}>
//                   <table style={{width:"max-content",minWidth:"100%",borderCollapse:"separate",borderSpacing:0,fontSize:11}}>
//                     <thead>
//                       <tr style={{background:"var(--g800)",color:"#E5E7EB"}}>
//                         <th style={{padding:"8px 10px",textAlign:"left",position:"sticky",left:0,top:0,zIndex:4,background:"var(--g800)",minWidth:220,boxShadow:"2px 0 0 rgba(255,255,255,.06)"}}>Ingredient</th>
//                         <th style={{padding:"8px 10px",textAlign:"right",position:"sticky",left:220,top:0,zIndex:4,background:"var(--g800)",minWidth:96,boxShadow:"2px 0 0 rgba(255,255,255,.06)"}}>Formula %</th>
//                         {NUTRIENT_PROFILE_FIELDS.map(f => (
//                           <th key={f.key} style={{padding:"8px 10px",textAlign:"right",whiteSpace:"nowrap"}}>{f.label}{f.unit ? ` (${f.unit})` : ""}</th>
//                         ))}
//                       </tr>
//                     </thead>
//                     <tbody>
//                       {(ings || []).filter(i => i.name?.trim()).map((ing, idx) => {
//                         const profile = nutrientProfiles[idx] || blankNutrientProfile(ing.name);
//                         return (
//                           <tr key={`${ing.name}-${idx}`} style={{borderTop:"1px solid var(--g200)"}}>
//                             <td style={{padding:"6px 10px",fontWeight:600,position:"sticky",left:0,zIndex:2,background:"#fff",minWidth:220,boxShadow:"2px 0 0 var(--g200)"}}>{ing.name}</td>
//                             <td style={{padding:"6px 10px",textAlign:"right",fontFamily:"var(--mono)",position:"sticky",left:220,zIndex:2,background:"#fff",minWidth:96,boxShadow:"2px 0 0 var(--g200)"}}>{parseFloat(((pf(ing.pct) || 0) * 100).toFixed(4)).toString()}%</td>
//                             {NUTRIENT_PROFILE_FIELDS.map(f => (
//                               <td key={f.key} style={{padding:"4px 6px"}}>
//                                 <input type="number" step="0.01" min="0" value={profile[f.key] ?? ""} onChange={e => setNutrientProfiles(prev => prev.map((row, rowIdx) => rowIdx === idx ? { ...row, name: ing.name, [f.key]: e.target.value } : row))} style={{width:88,background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:4,color:"#111827",fontFamily:"var(--mono)",fontSize:11,padding:"5px 6px",outline:"none",textAlign:"right"}} />
//                               </td>
//                             ))}
//                           </tr>
//                         );
//                       })}
//                     </tbody>
//                   </table>
//                 </div>
//                 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",fontSize:10,color:"var(--g500)"}}>
//                   <span>Scroll horizontally to move across nutrient columns.</span>
//                   <span style={{fontFamily:"var(--mono)",color:"var(--g600)"}}>Sticky columns: Ingredient · Formula %</span>
//                 </div>
//               </div>
//               ) : (
//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:12,display:"grid",gap:10}}>
//                 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
//                   <div style={{fontSize:10,fontWeight:700,color:"var(--blue-d)",textTransform:"uppercase",letterSpacing:".7px"}}>Direct Nutrition Entries</div>
//                   <div style={{fontSize:10,color:"var(--g500)"}}>Preview updates from direct nutrient values instead of the ingredient profile table.</div>
//                 </div>
//                 <div style={{display:"grid",gridTemplateColumns:"repeat(4, minmax(0, 1fr))",gap:10}}>
//                   <DirectNField label="Calories" k="nf_directCalories" />
//                   <DirectNField label="Total Fat" k="nf_directTotalFat" unit="g" />
//                   <DirectNField label="Sat Fat" k="nf_directSatFat" unit="g" />
//                   <DirectNField label="Trans Fat" k="nf_directTransFat" unit="g" />
//                   <DirectNField label="Cholesterol" k="nf_directCholesterol" unit="mg" />
//                   <DirectNField label="Sodium" k="nf_directSodium" unit="mg" />
//                   <DirectNField label="Total Carb" k="nf_directTotalCarb" unit="g" />
//                   <DirectNField label="Fiber" k="nf_directFiber" unit="g" />
//                   <DirectNField label="Total Sugars" k="nf_directSugars" unit="g" />
//                   <DirectNField label="Added Sugars" k="nf_directAddedSugars" unit="g" />
//                   <DirectNField label="Protein" k="nf_directProtein" unit="g" />
//                   <DirectNField label="Vitamin D" k="nf_directVitD" unit="mcg" />
//                   <DirectNField label="Calcium" k="nf_directCalcium" unit="mg" />
//                   <DirectNField label="Iron" k="nf_directIron" unit="mg" />
//                   <DirectNField label="Potassium" k="nf_directPotassium" unit="mg" />
//                 </div>
//               </div>
//               )}

//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:12,marginTop:12}}>
//                 <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".7px",marginBottom:8}}>Nutrition Labels Preview</div>
//                 <div style={{border:"1px solid var(--g200)",borderRadius:8,overflow:"hidden",background:"#fff",height:560}}>
//                   <iframe title="nutrition-label-preview" style={{width:"100%",height:"100%",border:"none"}} srcDoc={nutritionPreviewHTML} />
//                 </div>
//               </div>
//             </>}

//             {tab==="compliance" && <>
//               <div style={{fontSize:11,color:"var(--g500)",marginBottom:2}}>Leave blank to use the standard US &amp; Canada GRAS compliance statement.</div>
//               <Field label="Custom Compliance Statement" k="complianceText" rows={8} placeholder="Leave blank for default US & Canada GRAS statement…"/>
//               <div style={{background:"var(--g100)",border:"1px solid var(--g200)",borderRadius:6,padding:12,marginTop:12}}>
//                 <div style={{fontSize:10,fontWeight:700,color:"var(--g500)",textTransform:"uppercase",letterSpacing:".7px",marginBottom:8}}>Whole Sheet Preview</div>
//                 <div style={{border:"1px solid var(--g200)",borderRadius:8,overflow:"hidden",background:"#fff",height:560}}>
//                   <iframe title="whole-sheet-preview" style={{width:"100%",height:"100%",border:"none"}} srcDoc={wholeSheetPreviewHTML} />
//                 </div>
//               </div>
//             </>}
//           </div>
//         </div>
//         </div>
//       </div>
//     </div>
//   );
// }


/* ── Trash / Bin SVG icon ── */
/* ─────────────────────────────────────────────────────────────────
   SHARED ICONS
───────────────────────────────────────────────────────────────── */
const TrashIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2 4h12M5 4V2.5A.5.5 0 015.5 2h5a.5.5 0 01.5.5V4M6.5 7v5M9.5 7v5M3 4l.9 9.1A1 1 0 004.9 14h6.2a1 1 0 001-.9L13 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

/* ── Pencil / Edit SVG icon ── */
const PencilIcon = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11.5 2.5a1.5 1.5 0 012.12 2.12L5 13.24l-3 .76.76-3L11.5 2.5z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

/* ── Save (floppy disk) SVG ── */
const SaveIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M13 14H3a1 1 0 01-1-1V3a1 1 0 011-1h8l2 2v9a1 1 0 01-1 1z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M5 2v3h5V2M5 14v-5h6v5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

/* ─────────────────────────────────────────────────────────────────
   INLINE RENAME TITLE
───────────────────────────────────────────────────────────────── */
function InlineTitle({ value, onChange, placeholder }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft]     = useState(value);
  const inputRef              = useRef(null);

  useEffect(() => { setDraft(value); }, [value]);

  const commit = () => {
    setEditing(false);
    onChange(draft.trim() || "");
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        autoFocus
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setDraft(value); setEditing(false); } }}
        placeholder={placeholder}
        style={{
          background: "rgba(255,255,255,.1)",
          border: "1.5px solid #FCD34D",
          borderRadius: 5,
          color: "#fff",
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: 14,
          fontWeight: 600,
          padding: "4px 10px",
          outline: "none",
          width: 280,
          letterSpacing: ".1px",
        }}
      />
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      title="Click to rename"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        background: "transparent",
        border: "1.5px solid transparent",
        borderRadius: 5,
        cursor: "pointer",
        padding: "4px 8px",
        color: value ? "#fff" : "#6B7280",
        fontFamily: "'IBM Plex Sans', sans-serif",
        fontSize: 14,
        fontWeight: 600,
        letterSpacing: ".1px",
        transition: "all .15s",
      }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(252,211,77,.4)"; e.currentTarget.style.background = "rgba(252,211,77,.06)"; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = "transparent"; e.currentTarget.style.background = "transparent"; }}
    >
      <span style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {value || placeholder}
      </span>
      <PencilIcon size={12} />
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────
   SIDEBAR ROW with 3-dot context menu
───────────────────────────────────────────────────────────────── */

function SbRow({ a, isActive, onOpen, onDelete, onRename, folders = [], onMoveToFolder, indent = false }) {
  const [menuOpen,  setMenuOpen]  = useState(false);
  const [menuPos,   setMenuPos]   = useState({ x: 0, y: 0 });
  const [renaming,  setRenaming]  = useState(false);
  const [draftName, setDraftName] = useState(a.name || "");
  const inputRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => { setDraftName(a.name || ""); }, [a.name]);
  useEffect(() => { if (renaming && inputRef.current) { inputRef.current.focus(); inputRef.current.select(); } }, [renaming]);

  // Keep the context menu fully on-screen — flip it above the row if it would
  // otherwise overflow past the bottom of the viewport.
  useLayoutEffect(() => {
    if (!menuOpen || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const overflow = rect.bottom - (window.innerHeight - 8);
    if (overflow > 0) setMenuPos(p => ({ ...p, y: Math.max(8, p.y - overflow) }));
  }, [menuOpen]);

  const openMenu = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setMenuPos({ x: rect.right + 4, y: rect.top });
    setMenuOpen(v => !v);
  };
  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== a.name) onRename(a.id, trimmed);
    else setDraftName(a.name || "");
    setRenaming(false);
  };

  if (renaming) {
    return (
      <div className="sb-row active" onClick={e => e.stopPropagation()}>
        <input
          ref={inputRef}
          value={draftName}
          onChange={e => setDraftName(e.target.value)}
          onBlur={commitRename}
          onKeyDown={e => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") { setDraftName(a.name || ""); setRenaming(false); }
            e.stopPropagation();
          }}
          style={{flex:1,minWidth:0,background:"rgba(255,255,255,.1)",border:"1.5px solid #FCD34D",borderRadius:4,color:"#fff",fontFamily:"'IBM Plex Sans',sans-serif",fontSize:12,fontWeight:600,padding:"3px 7px",outline:"none"}}
        />
      </div>
    );
  }

  return (
    <div className={`sb-row${isActive ? " active" : ""}${indent ? " sb-row-indent" : ""}`} onClick={() => onOpen(a.id)} style={{position:"relative"}}>
      <span className="sb-row-name" title={a.name}>{a.name || "Untitled"}</span>
      <button className="sb-dots" onClick={openMenu} title="Options">⋯</button>
      {menuOpen && (
        <>
          {/* Overlay catches outside clicks without the mousedown-before-click race */}
          <div style={{position:"fixed",inset:0,zIndex:799}} onClick={e=>{e.stopPropagation();setMenuOpen(false);}}/>
          <div ref={menuRef} style={{position:"fixed",top:menuPos.y,left:menuPos.x,background:"#1F2937",border:"1px solid rgba(255,255,255,.12)",borderRadius:7,boxShadow:"0 6px 24px rgba(0,0,0,.4)",zIndex:800,minWidth:160,padding:"4px 0",fontFamily:"'IBM Plex Sans',sans-serif"}}>
            <div className="sb-menu-item" onClick={()=>{setMenuOpen(false);setRenaming(true);}}>Rename</div>
            {folders.length>0 && <>
              <div style={{height:1,background:"rgba(255,255,255,.08)",margin:"3px 0"}}/>
              <div style={{fontSize:10,color:"#6B7280",padding:"3px 14px",fontWeight:600,letterSpacing:".6px",textTransform:"uppercase"}}>Move to</div>
              {a.folderId && <div className="sb-menu-item" onClick={()=>{setMenuOpen(false);onMoveToFolder?.(a.id,null);}}>— Unfiled</div>}
              {folders.filter(f=>f.id!==a.folderId).map(f=>(
                <div key={f.id} className="sb-menu-item" onClick={()=>{setMenuOpen(false);onMoveToFolder?.(a.id,f.id);}}>{f.name}</div>
              ))}
            </>}
            <div style={{height:1,background:"rgba(255,255,255,.08)",margin:"3px 0"}}/>
            <div className="sb-menu-item danger" onClick={()=>{setMenuOpen(false);onDelete(a.id);}}>Delete</div>
          </div>
        </>
      )}
    </div>
  );
}


/* ─────────────────────────────────────────────────────────────────
   MAIN CSS
───────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────
   MAIN APP CSS
───────────────────────────────────────────────────────────────── */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
input[type=number]{-moz-appearance:textfield}
html,body,#root{height:100%;overflow:hidden}
body{font-family:'IBM Plex Sans',sans-serif;background:#EAEDF0;color:#111827;font-size:15px}
:root{
  --white:#fff;
  --g50:#F8F9FA;--g100:#F1F3F5;--g200:#E9ECEF;--g300:#DEE2E6;--g400:#CED4DA;
  --g500:#6B7280;--g600:#4B5563;--g700:#374151;--g800:#1F2937;--g900:#111827;
  --blue:#2563EB;--blue-l:#EFF6FF;--blue-d:#1D4ED8;
  --blue-600:#2563EB;--blue-500:#3B82F6;
  --green:#15803D;--green-l:#F0FDF4;
  --red:#DC2626;--red-l:#FEF2F2;
  --orange:#C2410C;--orange-l:#FFF7ED;
  --yellow:#92400E;--yinput:#FFFBEB;--yborder:#FCD34D;
  --amber:#D97706;--amber-l:#FFFBEB;
  --panel:var(--white);--panel-2:var(--g50);
  --border:var(--g200);--border-2:var(--g300);
  --text:var(--g900);--text-2:var(--g600);--text-3:var(--g500);
  --navy-2:var(--g800);--navy-4:var(--g100);
  --mono:'IBM Plex Mono',monospace;
  --r:8px;--rs:5px;
  --sh:0 1px 3px rgba(0,0,0,.08),0 1px 2px rgba(0,0,0,.06);
  --sh-card:0 1px 3px rgba(0,0,0,.06),0 2px 8px rgba(0,0,0,.04);

  --grp-vendor-accent:#F59E0B;
  --grp-recipe-accent:#4ADE80;
  --grp-cost-accent:#5EEAD4;
  --grp-moq-accent:#FB923C;
  --grp-anchor-accent:#C4B5FD;
  --grp-elig-accent:#FCA5A5;
  --grp-pp-pur-accent:#93C5FD;
  --grp-pp-gram-accent:#67E8F9;
  --grp-pp-dol-accent:#86EFAC;
  --grp-pp-pal-accent:#C4B5FD;
}

/* LAYOUT */
.layout{display:flex;height:100vh;width:100vw;overflow:hidden;background:#EAEDF0;position:relative}

/* ─── SIDEBAR ─────────────────────────────────────────────── */
.sidebar{
  flex-shrink:0;
  background:var(--g800);
  border-right:1px solid rgba(255,255,255,.08);
  display:flex;flex-direction:column;height:100vh;
  overflow:hidden;
  position:relative;
  min-width:0;
  transition:width .22s cubic-bezier(.4,0,.2,1);
}
.sidebar.open{ width:var(--sb-w,260px); }
.sidebar.collapsed{ width:48px; }

/* Resize handle — sits on right edge of sidebar */
.sb-resize-handle{
  position:absolute;right:0;top:0;bottom:0;width:5px;
  cursor:col-resize;z-index:10;
  background:transparent;
  transition:background .15s;
}
.sb-resize-handle:hover,
.sb-resize-handle.dragging{ background:rgba(252,211,77,.5); }

/* Rail icons when collapsed */
.sb-rail{
  display:flex;flex-direction:column;align-items:center;
  padding:8px 0;gap:4px;
  overflow:hidden;
}
.sb-rail-btn{
  width:36px;height:36px;border-radius:6px;
  background:transparent;border:none;
  color:#9CA3AF;font-size:15px;
  cursor:pointer;display:flex;align-items:center;justify-content:center;
  transition:background .15s,color .15s;
  flex-shrink:0;
}
.sb-rail-btn:hover{background:rgba(255,255,255,.1);color:#FCD34D}
.sb-rail-btn.active{color:#FCD34D;background:rgba(252,211,77,.1)}

/* Sidebar full content */
.sb-full{
  display:flex;flex-direction:column;
  height:100%;overflow:hidden;
  opacity:1;transition:opacity .15s;
}
.sidebar.collapsed .sb-full{ opacity:0;pointer-events:none; }
.sidebar.open .sb-rail{ display:none; }

.sb-top{
  background:var(--g800);padding:0 12px;height:52px;
  display:flex;align-items:center;gap:8px;flex-shrink:0;
  border-bottom:1px solid rgba(255,255,255,.08);
}
.sb-brand-text{font-size:15px;font-weight:800;color:#F9FAFB;letter-spacing:.2px;white-space:nowrap;line-height:1;flex:1;min-width:0;overflow:hidden}



.sb-search{padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.06);flex-shrink:0}
.sb-search input{width:100%;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:5px;color:#F9FAFB;font-family:var(--mono);font-size:12px;padding:5px 9px;outline:none}
.sb-search input::placeholder{color:#6B7280}
.sb-search input:focus{border-color:#FCD34D}

.sb-section-lbl{font-size:9px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:1.2px;padding:8px 10px 3px;flex-shrink:0}
.sb-meta{padding:4px 10px 2px;font-size:10px;color:#6B7280;font-family:var(--mono);flex-shrink:0}

.sb-list{flex:1;overflow-y:auto;padding:3px 6px 16px}
.sb-list::-webkit-scrollbar{width:3px}
.sb-list::-webkit-scrollbar-thumb{background:rgba(255,255,255,.15);border-radius:2px}

.sb-row{
  display:flex;align-items:center;gap:0;
  padding:5px 4px 5px 10px;min-height:34px;
  border-radius:6px;border:1px solid transparent;
  cursor:pointer;transition:background .1s;margin-bottom:1px;
  position:relative;
}
.sb-row:hover{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.08)}
.sb-row.active{background:rgba(253,211,77,.1);border-color:rgba(253,211,77,.28)}
.sb-row-name{
  font-size:12.5px;font-weight:500;color:#E5E7EB;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  flex:1;min-width:0;line-height:1.4;
}
.sb-row.active .sb-row-name{color:#FCD34D;font-weight:600}
/* three-dot menu button */
.sb-dots{
  width:24px;height:24px;border-radius:4px;flex-shrink:0;
  background:transparent;border:none;color:#6B7280;
  font-size:15px;cursor:pointer;
  display:flex;align-items:center;justify-content:center;
  opacity:0;transition:opacity .1s,background .1s;
  line-height:1;letter-spacing:1px;
}
.sb-row:hover .sb-dots{opacity:1}
.sb-dots:hover{background:rgba(255,255,255,.12);color:#E5E7EB}
.sb-dots.open{opacity:1;background:rgba(255,255,255,.1);color:#E5E7EB}
/* context menu popup */
.sb-menu{
  position:fixed;z-index:500;
  background:#1F2937;border:1px solid rgba(255,255,255,.12);
  border-radius:7px;padding:4px;
  box-shadow:0 8px 24px rgba(0,0,0,.5);
  min-width:120px;
  animation:menuIn .12s ease;
}
@keyframes menuIn{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}
.sb-menu-item{
  display:flex;align-items:center;gap:8px;
  padding:7px 10px;border-radius:5px;
  font-size:12px;font-weight:600;cursor:pointer;
  background:transparent;border:none;width:100%;text-align:left;
  font-family:'IBM Plex Sans',sans-serif;
  transition:background .1s;color:#E5E7EB;
}
.sb-menu-item:hover{background:rgba(255,255,255,.08)}
.sb-menu-item.danger{color:#FCA5A5}
.sb-menu-item.danger:hover{background:rgba(220,38,38,.2)}

.sb-empty{padding:24px 12px;text-align:center;color:#4B5563;font-size:12px;line-height:1.7;white-space:pre-line}

/* folder tree */
.sb-folder-new{padding:2px 8px;border-radius:4px;background:transparent;border:1px solid rgba(255,255,255,.12);color:#6B7280;cursor:pointer;font-size:10px;font-weight:600;font-family:'IBM Plex Sans',sans-serif;transition:all .12s}
.sb-folder-new:hover{background:rgba(253,211,77,.12);border-color:rgba(253,211,77,.35);color:#FCD34D}
.sb-folder-row{display:flex;align-items:center;gap:6px;padding:0 6px 0 6px;height:32px;border-radius:6px;cursor:pointer;transition:background .1s;margin-bottom:1px;position:relative}
.sb-folder-row:hover{background:rgba(255,255,255,.06)}
.sb-folder-chevron{font-size:9px;color:#6B7280;flex-shrink:0;width:10px;text-align:center}
.sb-folder-row-name{font-size:12.5px;font-weight:600;color:#D1D5DB;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sb-folder-count{font-size:9px;font-weight:700;color:#6B7280;font-family:var(--mono);flex-shrink:0}
.sb-folder-row-actions{display:none;align-items:center;gap:2px;flex-shrink:0}
.sb-folder-row:hover .sb-folder-row-actions{display:flex}
.sb-folder-row-actions button{background:none;border:none;cursor:pointer;font-size:11px;padding:2px 4px;border-radius:3px;color:#6B7280;line-height:1;font-family:inherit;transition:all .1s}
.sb-folder-row-actions button:hover{background:rgba(255,255,255,.1);color:#E5E7EB}
.sb-folder-children{padding-left:16px;border-left:1px solid rgba(255,255,255,.06);margin-left:11px;margin-bottom:4px}
.sb-folder-empty{font-size:11px;color:#4B5563;padding:6px 8px;font-style:italic}
.sb-row-indent{padding-left:6px}

/* MAIN */
.main{flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0}

/* Topbar */
.topbar{
  height:50px;background:var(--g800);
  display:flex;align-items:center;padding:0 14px 0 10px;gap:8px;
  flex-shrink:0;border-bottom:2px solid #111;
}

.tb-spacer{flex:1}






/* Content area */
.content{flex:1;overflow-y:auto;padding:16px 20px 80px;background:#EAEDF0}
.content::-webkit-scrollbar{width:5px}
.content::-webkit-scrollbar-thumb{background:var(--g300);border-radius:3px}
.app-inner{max-width:1700px;margin:0 auto}

/* Cards */
.card{background:var(--white);border:1px solid var(--g200);border-radius:var(--r);overflow:hidden;box-shadow:var(--sh);margin-bottom:14px}
.ch{padding:10px 16px;background:var(--g50);border-bottom:1px solid var(--g200);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ch-label{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:var(--g600)}
.ch-accent{color:var(--blue-d)}
.cbody{padding:16px}
.igrid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.igroup{display:flex;flex-direction:column;gap:4px}
.ilabel{font-size:11px;font-weight:600;color:#111827;text-transform:uppercase;letter-spacing:.7px}
.ifield{background:var(--yinput);border:1.5px solid var(--yborder);border-radius:var(--rs);color:#111827;font-family:var(--mono);font-size:14px;padding:8px 10px;width:100%;outline:none;transition:border-color .15s}
.ifield:focus{border-color:#D97706;box-shadow:0 0 0 3px rgba(217,119,6,.15)}
.ifield::placeholder{color:#D9CBB4}

.wi-summary{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--g200);border-radius:var(--rs);overflow:hidden}
.wi-group{border-right:1px solid var(--g200);background:var(--white)}
.wi-group:last-child{border-right:none}
.wi-group-hdr{background:var(--g800);color:#D1D5DB;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;padding:7px 14px;text-align:center;border-bottom:1px solid var(--g200)}
.wi-rows{padding:10px 14px;display:flex;flex-direction:column;gap:7px}
.wi-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.wi-lbl{font-size:12px;color:#111827;font-weight:500}
.wi-val{font-family:var(--mono);font-size:13px;font-weight:700;color:#111827}
.wi-val.green{color:var(--green)}.wi-val.red{color:var(--red)}.wi-val.blue{color:var(--blue-d)}.wi-val.orange{color:var(--orange)}

.cost-metric-card{display:flex;flex-direction:column;gap:4px;background:var(--g50);border:1px solid var(--g200);border-radius:var(--rs);padding:12px 14px;flex:1;min-width:180px}
.cost-metric-label{font-size:10px;font-weight:700;color:#111827;text-transform:uppercase;letter-spacing:.7px}
.cost-metric-body{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.cost-metric-main{font-family:var(--mono);font-size:13px;color:var(--blue-d);font-weight:700}
.cost-metric-ideal{font-family:var(--mono);font-size:11px;color:var(--green)}
.cost-metric-delta-pos{font-family:var(--mono);font-size:11px;font-weight:700;color:var(--red)}
.cost-metric-delta-neg{font-family:var(--mono);font-size:11px;font-weight:700;color:var(--green)}
.cost-metric-sub{font-size:10px;color:var(--g500);margin-top:2px;font-family:var(--mono)}

.sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:8px}
.scard{background:var(--g50);border:1px solid var(--g200);border-radius:var(--rs);padding:10px 14px}
.slabel{font-size:10px;font-weight:700;color:#111827;text-transform:uppercase;letter-spacing:.7px;margin-bottom:3px}
.sval{font-family:var(--mono);font-size:16px;font-weight:700;color:#111827;line-height:1.2}
.ssub{font-size:10px;color:var(--g500);font-family:var(--mono);margin-left:6px}
.srow{display:flex;align-items:baseline;flex-wrap:wrap}
.c-blue{color:var(--blue-d)}.c-green{color:var(--green)}.c-red{color:var(--red)}.c-orange{color:var(--orange)}.c-yellow{color:var(--yellow)}

.inner-divider{display:flex;align-items:center;gap:10px;padding:0 16px}
.inner-divider-line{flex:1;height:1px;background:var(--g200)}
.inner-divider-label{font-size:10px;font-weight:700;color:var(--g500);text-transform:uppercase;letter-spacing:1.2px;white-space:nowrap;padding:10px 0}
.divider{display:flex;align-items:center;gap:10px;margin:18px 0 12px}
.dline{flex:1;height:1px;background:var(--g200)}
.dlabel{font-size:10px;font-weight:700;color:var(--g500);text-transform:uppercase;letter-spacing:1.5px;white-space:nowrap}

/* Tables */
.twrap{overflow-x:auto;width:calc(100% - 32px);margin:0 16px;border-radius:10px;border:1px solid #E2E8F0;box-shadow:0 2px 12px rgba(0,0,0,.08)}
table{border-collapse:collapse;font-size:12px;width:max-content;min-width:100%;font-family:'IBM Plex Sans',sans-serif}

th.grp{font-size:9px;font-weight:800;letter-spacing:1.4px;padding:9px 12px;text-align:center;text-transform:uppercase;background:#0F172A;color:#E2E8F0;border:none}
th.grp.tl{text-align:center}
th.grp-vendor{color:#FDE68A;border-bottom:1px solid rgba(253,230,138,.3)}
th.grp-recipe{color:#86EFAC;border-bottom:1px solid rgba(134,239,172,.3)}
th.grp-cost{color:#5EEAD4;border-bottom:1px solid rgba(94,234,212,.3)}
th.grp-moq{color:#FED7AA;border-bottom:1px solid rgba(254,215,170,.3)}
th.grp-anchor{color:#DDD6FE;border-bottom:1px solid rgba(221,214,254,.3)}
th.grp-elig{color:#FCA5A5;border-bottom:1px solid rgba(252,165,165,.3)}
th.grp-pp-pur{color:#BAE6FD;border-bottom:1px solid rgba(186,230,253,.3)}
th.grp-pp-gram{color:#FDBA74;border-bottom:1px solid rgba(253,186,116,.3)}
th.grp-pp-dol{color:#BBF7D0;border-bottom:1px solid rgba(187,247,208,.3)}
th.grp-pp-pal{color:#C4B5FD;border-bottom:1px solid rgba(196,181,253,.3)}
th.grp-dark{color:#94A3B8}

th{background:#1E293B;color:#94A3B8;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;padding:9px 12px;border:none;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap;text-align:center;font-family:'IBM Plex Sans',sans-serif}
th.tl{text-align:center}
th.sh-vendor{color:#FDE68A} th.sh-recipe{color:#86EFAC} th.sh-cost{color:#5EEAD4}
th.sh-moq{color:#FED7AA} th.sh-anchor{color:#DDD6FE} th.sh-elig{color:#FCA5A5}
th.sh-pp-pur{color:#BAE6FD} th.sh-pp-gram{color:#FDBA74} th.sh-pp-dol{color:#BBF7D0} th.sh-pp-pal{color:#C4B5FD}

.tip-th{
  position:relative;
  cursor:pointer;
  overflow:visible;
  text-decoration:underline dotted rgba(255,255,255,.35);
  text-underline-offset:3px;
}
.tip-th::after{
  content:attr(data-tip);
  position:absolute;
  left:50%;
  top:calc(100% + 8px);
  transform:translateX(-50%);
  background:#0F172A;
  color:#F8FAFC;
  border:1px solid rgba(148,163,184,.35);
  border-radius:8px;
  padding:8px 10px;
  font-size:11px;
  font-weight:500;
  text-transform:none;
  letter-spacing:0;
  line-height:1.45;
  white-space:normal;
  width:max-content;
  min-width:180px;
  max-width:240px;
  box-shadow:0 10px 28px rgba(0,0,0,.35);
  opacity:0;
  visibility:hidden;
  pointer-events:none;
  z-index:50;
}
.tip-th::before{
  content:"";
  position:absolute;
  left:50%;
  top:100%;
  transform:translateX(-50%);
  border:6px solid transparent;
  border-bottom-color:#0F172A;
  opacity:0;
  visibility:hidden;
  pointer-events:none;
  z-index:51;
}
.tip-th.tip-right::after{
  left:auto;
  right:0;
  transform:none;
  max-width:min(240px, calc(100vw - 24px));
}
.tip-th.tip-right::before{
  left:auto;
  right:12px;
  transform:none;
}
.tip-th:hover::after,.tip-th:hover::before{
  opacity:1;
  visibility:visible;
}

td{padding:9px 12px;border-bottom:1px solid #E2E8F0;vertical-align:middle;font-family:'IBM Plex Sans',sans-serif;font-size:12px;color:#1E293B;white-space:nowrap;background:var(--white)}
td.nc{font-family:'IBM Plex Sans',sans-serif;font-size:13px;font-weight:500;color:#111827;position:sticky;left:0;z-index:2;background:var(--white);box-shadow:3px 0 8px rgba(0,0,0,.06);padding-right:14px}
tr:nth-child(even) td{background:#F8FAFC}
tr:nth-child(even) td.nc{background:#F8FAFC}
tr:hover td{background:#EFF6FF!important;transition:background .12s}
tfoot td{background:#F1F5F9!important;color:#0F172A;font-weight:700;border-top:2px solid #CBD5E1;font-family:'IBM Plex Sans',sans-serif;font-size:12px}
tfoot td.nc{background:#F1F5F9!important;font-family:'IBM Plex Sans',sans-serif;color:#0F172A}
.tdi{background:var(--yinput)!important;padding:0!important;display:table-cell;vertical-align:middle;text-align:center}
td.nc.tdi{background:var(--yinput)!important}
.tdi input,.tdi select{background:transparent;border:none;outline:none;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:12px;width:100%;padding:9px 10px}
.tdi input.ni{font-family:'IBM Plex Sans',sans-serif!important;font-size:13px!important;font-weight:600!important;color:#1E293B!important}
.tdi select{cursor:pointer;appearance:none}
.combo{display:inline-flex;align-items:center;width:auto;gap:2px}
.combo input[type=number]{width:62px;min-width:0;flex-shrink:0;padding:6px 2px 6px 6px;background:transparent;border:none;outline:none;color:#111827;font-family:'IBM Plex Sans',sans-serif;font-size:12px;text-align:right}
.combo .usel{width:36px;flex-shrink:0;padding:4px 14px 4px 0px;text-align:left;background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23B45309'/%3E%3C/svg%3E") no-repeat right 2px center/7px 4px;border:none;outline:none;color:#92400E;font-family:var(--mono);font-size:10px;font-weight:700;cursor:pointer;appearance:none}
.tr{text-align:right}.tc{text-align:center}

/* Delete row button in table */
.btn-del-row{
  display:flex;align-items:center;justify-content:center;
  background:none;color:#EF4444;border:none;
  cursor:pointer;transition:color .12s;padding:0;
}
.btn-del-row:hover{color:#B91C1C}

.ty{background:var(--green-l);color:var(--green);border:1px solid #86EFAC;width:26px;border-radius:3px;padding:1px 0;text-align:center;font-size:11px;font-weight:800;cursor:pointer;font-family:'IBM Plex Sans',sans-serif}
.tn{background:var(--red-l);color:var(--red);border:1px solid #FECACA;width:26px;border-radius:3px;padding:1px 0;text-align:center;font-size:11px;font-weight:800;cursor:pointer;font-family:'IBM Plex Sans',sans-serif}
.rb{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:11px;font-weight:800;font-family:var(--mono)}
.r1{background:#FCD34D;color:#78350F}.r2{background:#D1D5DB;color:#374151}.r3{background:#FED7AA;color:#7C2D12}.rn{background:var(--g100);color:#374151}
.util-pct{font-family:var(--mono);font-size:12px;font-weight:700}
.util-green{color:var(--green)}.util-red{color:var(--red)}
.addbar{padding:10px 16px;border-top:1px solid var(--g100);background:var(--g50);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.addhint{font-size:11px;color:var(--g600);line-height:1.5}

.buy-qty-val{font-family:var(--mono);font-size:12px;font-weight:700;color:var(--blue-d)}
.buy-qty-unit{font-size:10px;font-weight:700;color:var(--blue-d);font-family:var(--mono);margin-left:3px}

/* Approval pill */
.appr-pill{display:flex;align-items:center;gap:8px;padding:4px 10px;border-radius:6px;border:1.5px solid var(--g200);background:var(--white);font-size:11px;font-weight:600}
.appr-pill.approved{border-color:#86EFAC;background:#F0FDF4}
.appr-pill-lbl{color:var(--g600);white-space:nowrap}
.appr-toggle{display:flex;gap:2px}
.appr-toggle button{padding:3px 9px;border-radius:4px;font-size:11px;font-weight:700;cursor:pointer;border:1.5px solid transparent;font-family:'IBM Plex Sans',sans-serif;transition:all .12s}
.appr-yes{background:var(--green-l);color:var(--green);border-color:#86EFAC!important}
.appr-no{background:var(--g100);color:var(--g500)}
.appr-yes-active{background:var(--green)!important;color:#fff!important;border-color:var(--green)!important}
.appr-no-active{background:var(--g700)!important;color:#F9FAFB!important;border-color:var(--g700)!important}
.appr-date{background:var(--yinput);border:1.5px solid var(--yborder);border-radius:4px;color:#111827;font-family:var(--mono);font-size:11px;padding:3px 7px;outline:none;cursor:pointer}

/* Generic btn */
.btn{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:var(--rs);border:none;font-family:'IBM Plex Sans',sans-serif;font-size:12px;font-weight:600;cursor:pointer;transition:all .15s;white-space:nowrap}
.b-blue{background:var(--blue);color:#fff}.b-blue:hover{background:var(--blue-d)}
.b-ghost{background:rgba(0,0,0,.03);color:var(--g600);border:1.5px solid var(--g200)}.b-ghost:hover{background:var(--g100)}
.b-yellow{background:var(--yinput);color:var(--yellow);border:1.5px solid var(--yborder)}.b-yellow:hover{background:#FEF9C3}

.toast{position:fixed;bottom:20px;right:20px;background:var(--g800);color:#F9FAFB;padding:8px 16px;border-radius:6px;font-size:12px;font-family:var(--mono);box-shadow:0 4px 16px rgba(0,0,0,.2);z-index:200;animation:slideUp .2s ease;pointer-events:none;border:1px solid rgba(255,255,255,.1)}
@keyframes slideUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
.loader{display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;gap:10px;background:var(--g100)}
.pulse{animation:pulse 1.5s ease-in-out infinite;display:flex;align-items:center;justify-content:center}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
::-webkit-scrollbar{width:5px;height:5px}
::-webkit-scrollbar-track{background:var(--g100)}
::-webkit-scrollbar-thumb{background:var(--g300);border-radius:3px}

/* Yellow badge legend */
.yl-badge{display:flex;align-items:center;gap:5px;padding:3px 8px;border-radius:4px;background:var(--yinput);border:1px solid var(--yborder);font-size:11px;color:var(--yellow);font-weight:600;white-space:nowrap}
`;

/* ─────────────────────────────────────────────────────────────────
   SMALL PRESENTATIONAL HELPERS
───────────────────────────────────────────────────────────────── */
const S = () => <style dangerouslySetInnerHTML={{__html:CSS}}/>;
const Div = ({label}) => (
  <div className="divider"><div className="dline"/><span className="dlabel">{label}</span><div className="dline"/></div>
);
const SC = ({label,value,sub,color=""}) => (
  <div className="scard"><div className="slabel">{label}</div><div className="srow"><div className={`sval ${color}`}>{value}</div>{sub&&<div className="ssub">{sub}</div>}</div></div>
);
const UtilPct = ({value}) => (
  <span className={`util-pct ${value>=0.75?"util-green":"util-red"}`}>{(value*100).toFixed(1)}%</span>
);
const RankBadge = ({rank}) => {
  if(!rank) return <span style={{fontFamily:"var(--mono)",fontSize:11,color:"#94A3B8"}}>—</span>;
  return <span className={`rb ${rank===1?"r1":rank===2?"r2":rank===3?"r3":"rn"}`}>{rank}</span>;
};
const WIRow = ({label,value,cls=""}) => (
  <div className="wi-row"><span className="wi-lbl">{label}</span><span className={`wi-val ${cls}`}>{value}</span></div>
);
const CostMetricCard = ({label,wiValue,idealValue,delta,sub}) => {
  const pos=delta>0;
  return (
    <div className="cost-metric-card">
      <div className="cost-metric-label">{label}</div>
      <div className="cost-metric-body">
        <span className="cost-metric-main">What-If: {wiValue}</span>
        <span className="cost-metric-ideal">Ideal: {idealValue}</span>
        <span className={pos?"cost-metric-delta-pos":"cost-metric-delta-neg"}>Δ {pos?"+":""}{fmt(delta,4)}</span>
      </div>
      {sub&&<div className="cost-metric-sub">{sub}</div>}
    </div>
  );
};
const Combo = ({num,onNum,unit,onUnit,units,placeholder,step="any",formatDisplay=null}) => {
  const [focused,setFocused] = useState(false);
  const inputRef = useRef(null);
  const hasVal = num!==''&&num!==null&&num!==undefined&&String(num).trim()!=='';
  const showOverlay = formatDisplay && !focused && hasVal;
  useEffect(()=>{if(focused&&inputRef.current)inputRef.current.focus();},[focused]);
  return (
    <td className="tdi">
      <div className="combo">
        {showOverlay
          ? <span style={{flex:1,fontSize:12,padding:"2px 4px",cursor:"text",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",userSelect:"none",alignSelf:"center"}} onClick={()=>setFocused(true)}>{formatDisplay(num,unit)}</span>
          : <input ref={inputRef} type="number" step={step} value={num} onChange={e=>onNum(e.target.value)} placeholder={placeholder||""} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}/>
        }
        <select className="usel" value={unit} onChange={e=>onUnit(e.target.value)}>
          {units.map(u=><option key={u} value={u}>{u}</option>)}
        </select>
      </div>
    </td>
  );
};

/* ─────────────────────────────────────────────────────────────────
   RESIZABLE SIDEBAR HOOK
───────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────
   SIDEBAR RESIZING
───────────────────────────────────────────────────────────────── */
const MIN_WIDTH = 200;
const MAX_WIDTH = 420;
const DEFAULT_WIDTH = 260;

function useResizableSidebar(open) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const dragging = useRef(false);
  const startX   = useRef(0);
  const startW   = useRef(0);
  const handleRef = useRef(null);

  useEffect(() => {
    const onMove = (e) => {
      if (!dragging.current) return;
      const dx = (e.clientX || e.touches?.[0]?.clientX || 0) - startX.current;
      const newW = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startW.current + dx));
      setWidth(newW);
    };
    const onUp = () => {
      if (!dragging.current) return;
      dragging.current = false;
      if (handleRef.current) handleRef.current.classList.remove("dragging");
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove);
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, []);

  const onDragStart = useCallback((e) => {
    dragging.current = true;
    startX.current = e.clientX || e.touches?.[0]?.clientX || 0;
    startW.current = width;
    if (handleRef.current) handleRef.current.classList.add("dragging");
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  }, [width]);

  return { width, handleRef, onDragStart };
}


/* ─────────────────────────────────────────────────────────────────
   HOME SCREEN
───────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────
   HOME SCREEN
───────────────────────────────────────────────────────────────── */
// HomeScreen removed — app launches directly into analysis view
function HomeScreen_REMOVED() {
  const tileStyle = {
    background: "var(--white)",
    border: "1px solid var(--g200)",
    borderRadius: 10,
    boxShadow: "var(--sh)",
    padding: "24px 22px",
    minHeight: 190,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    textAlign: "left",
    transition: "transform .15s ease, box-shadow .15s ease, border-color .15s ease",
  };

  const titleStyle = {
    fontSize: 18,
    fontWeight: 800,
    color: "#111827",
    margin: 0,
    lineHeight: 1.2,
  };

  const bodyStyle = {
    fontSize: 13,
    color: "var(--g600)",
    lineHeight: 1.65,
    margin: 0,
  };

  return (
    <div className="layout">
      <div className="main">
        <div className="topbar">
          <div style={{fontSize:13,fontWeight:800,color:"#F9FAFB",letterSpacing:".2px"}}>Material Tools</div>
          <div className="tb-spacer"/>
          <div style={{fontSize:11,color:"#9CA3AF",fontFamily:"var(--mono)"}}>Select a module</div>
        </div>

        <div className="content">
          <div className="app-inner">
            <div className="card" style={{overflow:"visible"}}>
              <div className="ch" style={{justifyContent:"space-between"}}>
                <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                  <span className="ch-label ch-accent">Launchpad</span>
                  <span style={{fontSize:11,color:"var(--g500)",fontFamily:"var(--mono)"}}>
                    Choose a tool to open
                  </span>
                </div>
              </div>

              <div className="cbody" style={{padding:"28px"}}>
                <div style={{marginBottom:24}}>
                  <div style={{fontSize:30,fontWeight:800,color:"#111827",lineHeight:1.1,marginBottom:10}}>
                    Material Tools Home
                  </div>
                  <div style={{fontSize:14,color:"var(--g600)",maxWidth:760,lineHeight:1.7}}>
                    Blank is a placeholder. Spec Sheet opens the existing spec sheet modal. Raw Material Analysis opens the current application.
                  </div>
                </div>

                <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(260px, 1fr))",gap:18}}>
                  <button
                    onClick={onOpenBlank}
                    className="btn"
                    style={{...tileStyle, cursor:"default"}}
                  >
                    <div>
                      <div style={{fontSize:26, marginBottom:12}}>⬜</div>
                      <div style={titleStyle}>Blank</div>
                      <p style={bodyStyle}>Reserved for the future blank tool. No action for now.</p>
                    </div>
                    <span className="yl-badge">Coming later</span>
                  </button>

                  <button
                    onClick={onOpenSpec}
                    className="btn"
                    style={{...tileStyle, cursor:"pointer"}}
                  >
                    <div>
                      <div style={{fontSize:26, marginBottom:12}}></div>
                      <div style={titleStyle}>Spec Sheet</div>
                      <p style={bodyStyle}>Open the current spec sheet flow directly from the home page.</p>
                    </div>
                    <span className="btn b-blue" style={{padding:"6px 12px",fontSize:11}}>Open Spec Sheet</span>
                  </button>

                  <button
                    onClick={onOpenRaw}
                    className="btn"
                    style={{...tileStyle, cursor:"pointer"}}
                  >
                    <div>
                      <div style={{fontSize:26, marginBottom:12}}></div>
                      <div style={titleStyle}>Raw Material Analysis</div>
                      <p style={bodyStyle}>Open the full raw material analysis workspace.</p>
                    </div>
                    <span className="btn b-blue" style={{padding:"6px 12px",fontSize:11}}>Open Analysis</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{
          height: 34,
          background: "var(--g800)",
          borderTop: "1px solid rgba(255,255,255,.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#9CA3AF",
          fontSize: 10,
          letterSpacing: ".6px",
          textTransform: "uppercase"
        }}>
          Material Tools
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
   APP DIALOG  (confirm / alert / prompt)
───────────────────────────────────────────────────────────────── */
function AppDialog({ dialog }) {
  const [inputVal, setInputVal] = useState("");
  useEffect(() => { if (dialog?.type === "prompt") setInputVal(""); }, [dialog]);
  if (!dialog) return null;
  const { type, title, message, placeholder, confirmLabel, onOk, onCancel, extraButton } = dialog;
  const isDestructive = confirmLabel === "Delete";
  return (
    <div
      onClick={e => { if (e.target === e.currentTarget) onCancel?.(); }}
      style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.35)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'IBM Plex Sans',sans-serif" }}
    >
      <div style={{ background:"#fff",borderRadius:12,minWidth:360,maxWidth:440,boxShadow:"0 8px 40px rgba(0,0,0,.18)",overflow:"hidden" }}>
        <div style={{ height:4,background:"#DC2626" }}/>
        <div style={{ padding:"24px 28px 20px" }}>
          <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:10 }}>
            <div style={{ width:36,height:36,borderRadius:"50%",background:"#FEE2E2",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <span style={{ fontSize:15,fontWeight:700,color:"#111827" }}>{title}</span>
          </div>
          <p style={{ fontSize:13,color:"#6B7280",lineHeight:1.6,margin:0,paddingLeft:48 }}>{message}</p>
          {type === "prompt" && (
            <input
              autoFocus
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onKeyDown={e => { if(e.key==="Enter") onOk(inputVal); if(e.key==="Escape") onCancel?.(); }}
              placeholder={placeholder || ""}
              style={{ marginTop:14,marginLeft:48,width:"calc(100% - 48px)",padding:"8px 10px",borderRadius:6,border:"1.5px solid #D1D5DB",fontSize:13,color:"#111827",outline:"none",fontFamily:"inherit",boxSizing:"border-box" }}
            />
          )}
        </div>
        <div style={{ display:"flex",gap:10,justifyContent:"center",padding:"0 28px 20px" }}>
          {type !== "alert" && (
            <button
              onClick={onCancel}
              style={{ padding:"8px 20px",borderRadius:6,border:"1.5px solid #D1D5DB",background:"#fff",color:"#374151",fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:"inherit" }}
            >Cancel</button>
          )}
          {extraButton && (
            <button
              onClick={extraButton.onClick}
              style={{ padding:"8px 20px",borderRadius:6,border:"1.5px solid #D1D5DB",background:"#fff",color:"#374151",fontSize:13,fontWeight:500,cursor:"pointer",fontFamily:"inherit" }}
            >{extraButton.label}</button>
          )}
          <button
            autoFocus={type === "alert"}
            onClick={() => onOk(inputVal)}
            style={{ padding:"8px 20px",borderRadius:6,border:"none",background:isDestructive?"#DC2626":"#2563EB",color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit" }}
          >{confirmLabel || (type === "alert" ? "OK" : "Confirm")}</button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
   HISTORY PANEL
───────────────────────────────────────────────────────────────── */
// Analysis fields worth showing individually when comparing versions, with display labels.
const DIFF_LABELS = {
  productName:"Product Name", productId:"Product ID", productCategory:"Product Category",
  sachetQty:"Sachet Qty", sachetUnit:"Sachet Unit", anchorUtil:"Anchor Util",
  whatIfUnits:"What-If Units", palletQty:"Pallet Qty", palletUnit:"Pallet Unit",
  recipeStatus:"Status", recipeApproved:"Approved", approvedDate:"Approved Date",
};

// Empty string and 0 are real values, not "missing" — only null/undefined/"" show as "—".
const dispVal = v => (v === "" || v === null || v === undefined) ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);

// Turns an unlabeled key like "moistureContent" into "Moisture Content" so any future
// field added to analysis data is presentable even without a DIFF_LABELS entry.
const prettifyKey = k => k.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase()).trim();

const ING_FIELD_LABELS = {
  moq:"MOQ", unit:"MOQ Unit", pi:"PI", piUnit:"PI Unit", costPerLb:"Cost/Unit",
  costUnit:"Cost Unit", pct:"Formula %", anchorOvr:"Anchor Eligible",
  totalOvr:"Include in Totals", dollarOvr:"Dollar Override", gramsOvr:"Grams Override",
};

// Field-by-field diff for a single ingredient row — covers every field on the
// object dynamically, so nothing (e.g. a cost-only edit) gets silently missed.
function diffIngredientFields(oldIng, newIng) {
  const changes = [];
  const keys = new Set([...Object.keys(oldIng||{}), ...Object.keys(newIng||{})]);
  for (const key of keys) {
    if (key === "name") continue;
    const oldVal = oldIng?.[key], newVal = newIng?.[key];
    if (oldVal === newVal) continue;
    changes.push({field: ING_FIELD_LABELS[key] || prettifyKey(key), oldVal, newVal});
  }
  return changes;
}

function diffIngredients(oldIngs, newIngs) {
  oldIngs = oldIngs || []; newIngs = newIngs || [];
  const oldNames = new Set(oldIngs.map(i=>i.name).filter(Boolean));
  const newNames = new Set(newIngs.map(i=>i.name).filter(Boolean));
  const added   = [...newNames].filter(n=>!oldNames.has(n));
  const removed = [...oldNames].filter(n=>!newNames.has(n));
  // Flat list — one row per changed field, e.g. "Vanilla Powder — Cost/Unit".
  const changed = newIngs
    .filter(ing => ing.name && oldNames.has(ing.name))
    .flatMap(ing => {
      const prev = oldIngs.find(p=>p.name===ing.name);
      return diffIngredientFields(prev, ing).map(fc => ({ingName: ing.name, ...fc}));
    });
  return {added, removed, changed};
}

// Compares "current" (what's live now) vs "target" (the snapshot being considered for
// restore), so the diff reads as "what would change if you restore this version."
function diffAnalysisFields(current, target) {
  current = current || {}; target = target || {};
  const changes = [];
  const keys = new Set([...Object.keys(current), ...Object.keys(target)]);
  for (const key of [...keys].sort()) {
    // Internal bookkeeping fields — recalculated on every save regardless of
    // content changes, not meaningful for "did the recipe actually change."
    if (key === "versionCounters" || key === "approvalVersion" || key === "sachetGrams") continue;
    if (key === "ings") {
      const ingDiff = diffIngredients(current.ings, target.ings);
      if (ingDiff.added.length || ingDiff.removed.length || ingDiff.changed.length) {
        changes.push({field:"Ingredients", ingDiff});
      }
      continue;
    }
    if (key === "specSheetState") {
      const specDiff = diffSpecSheet(current.specSheetState, target.specSheetState);
      if (specDiff.length) changes.push({field:"Spec Sheet", specDiff});
      continue;
    }
    const oldVal = current[key], newVal = target[key];
    const normEmpty = v => (v === undefined || v === null || v === "") ? "" : v;
    if (normEmpty(oldVal) === normEmpty(newVal)) continue;
    changes.push({field: DIFF_LABELS[key] || prettifyKey(key), oldVal, newVal});
  }
  return changes;
}

// Renders the body of one diff entry — handles simple old->new, row-table diffs
// (used by nested Spec Sheet tables like Microbiological Specs), and the fallback
// "differs" flag for fields too complex to break down further.
function DiffEntryBody({ d }) {
  if (d.rowDiff) {
    return (
      <div style={{fontSize:12,color:"#D1D5DB",lineHeight:1.6}}>
        {d.rowDiff.added.length > 0   && <div><span style={{color:"#34D399"}}>+ Added:</span> {d.rowDiff.added.join(", ")}</div>}
        {d.rowDiff.removed.length > 0 && <div><span style={{color:"#F87171"}}>− Removed:</span> {d.rowDiff.removed.join(", ")}</div>}
        {d.rowDiff.changed.map((c, ci) => (
          <div key={ci} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <span style={{color:"#9CA3AF"}}>{c.rowName} — {c.field}:</span>
            <span style={{color:"#F87171"}}>{dispVal(c.newVal)}</span>
            <span style={{color:"#6B7280"}}>→</span>
            <span style={{color:"#34D399"}}>{dispVal(c.oldVal)}</span>
          </div>
        ))}
      </div>
    );
  }
  if (d.complex) {
    return <div style={{fontSize:12,color:"#D1D5DB"}}>Differs from current version</div>;
  }
  return (
    <div style={{fontSize:12,display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
      <span style={{color:"#F87171"}}>{dispVal(d.newVal)}</span>
      <span style={{color:"#6B7280"}}>→</span>
      <span style={{color:"#34D399"}}>{dispVal(d.oldVal)}</span>
    </div>
  );
}

function HistoryPanel({ analysisId, currentData, onClose, onRestore, showConfirm, showAlert }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(null);
  const [restoring, setRestoring] = useState(null);
  const [preview, setPreview] = useState(null); // {rowid, snapshotData, diffs}

  useEffect(() => {
    if (!analysisId) return;
    setLoading(true); setLoadErr(null);
    fetch(`${API}/api/analyses/${analysisId}/history`)
      .then(async r => {
        const data = await r.json();
        if (!r.ok) throw new Error(data?.error || `Server error ${r.status}`);
        setItems(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(e => { setLoadErr(e.message); setLoading(false); });
  }, [analysisId]);

  const openPreview = async (rowid) => {
    setRestoring(rowid);
    try {
      const r = await fetch(`${API}/api/analyses/${analysisId}/history/${rowid}`);
      if (!r.ok) throw new Error("Not found");
      const snap = await r.json();
      const snapData = { ...snap.data, specSheetState: normalizeSpecSheetState(snap.data?.specSheetState) || null };
      setPreview({ rowid, snapshotData: snapData, diffs: diffAnalysisFields(currentData, snapData) });
    } catch (e) {
      showAlert("Compare Failed", e.message);
    } finally {
      setRestoring(null);
    }
  };

  const confirmRestore = async () => {
    if (!await showConfirm("Undo Changes", "This will undo all changes made since this version. Unsaved changes will be lost.")) return;
    onRestore(preview.snapshotData);
  };

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.6)",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:"#1F2937",borderRadius:12,padding:"24px 28px",width:preview?600:540,maxHeight:"80vh",display:"flex",flexDirection:"column",boxShadow:"0 8px 40px rgba(0,0,0,.5)",border:"1px solid rgba(255,255,255,.1)"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:18}}>
          <span style={{fontFamily:"'IBM Plex Sans',sans-serif",fontSize:16,fontWeight:700,color:"#F9FAFB"}}>
            {preview ? "Changes" : "Version History"}
          </span>
          <button onClick={preview ? ()=>setPreview(null) : onClose} style={{background:"none",border:"none",color:"#9CA3AF",fontSize:20,cursor:"pointer",lineHeight:1,padding:4}}>
            {preview ? "←" : "✕"}
          </button>
        </div>

        {preview ? (
          <>
            <div style={{overflowY:"auto",flex:1}}>
              {preview.diffs.length === 0 ? (
                <div style={{textAlign:"center",padding:24,color:"#6B7280",fontSize:13}}>No differences from the current version.</div>
              ) : preview.diffs.map((d, i) => (
                <div key={i} style={{padding:"10px 0",borderBottom:i<preview.diffs.length-1?"1px solid rgba(255,255,255,.07)":"none"}}>
                  <div style={{fontSize:11,fontWeight:700,color:"#9CA3AF",textTransform:"uppercase",letterSpacing:".4px",marginBottom:4}}>{d.field}</div>
                  {d.ingDiff ? (
                    <div style={{fontSize:12,color:"#D1D5DB",lineHeight:1.6}}>
                      {d.ingDiff.added.length > 0   && <div><span style={{color:"#34D399"}}>+ Added:</span> {d.ingDiff.added.join(", ")}</div>}
                      {d.ingDiff.removed.length > 0 && <div><span style={{color:"#F87171"}}>− Removed:</span> {d.ingDiff.removed.join(", ")}</div>}
                      {d.ingDiff.changed.map((c, ci) => (
                        <div key={ci} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                          <span style={{color:"#9CA3AF"}}>{c.ingName} — {c.field}:</span>
                          <span style={{color:"#F87171"}}>{dispVal(c.newVal)}</span>
                          <span style={{color:"#6B7280"}}>→</span>
                          <span style={{color:"#34D399"}}>{dispVal(c.oldVal)}</span>
                        </div>
                      ))}
                    </div>
                  ) : d.specDiff ? (
                    <div style={{display:"flex",flexDirection:"column",gap:8}}>
                      {d.specDiff.map((sd, si) => (
                        <div key={si}>
                          <div style={{fontSize:10,fontWeight:700,color:"#6B7280",marginBottom:2}}>{sd.field}</div>
                          <DiffEntryBody d={sd}/>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <DiffEntryBody d={d}/>
                  )}
                </div>
              ))}
            </div>
            <div style={{display:"flex",gap:10,marginTop:16,paddingTop:12,borderTop:"1px solid rgba(255,255,255,.07)"}}>
              <button onClick={()=>setPreview(null)} style={{flex:1,padding:"8px 0",borderRadius:6,border:"1px solid #374151",background:"transparent",color:"#E5E7EB",cursor:"pointer",fontSize:13}}>Cancel</button>
              <button onClick={confirmRestore} style={{flex:1,padding:"8px 0",borderRadius:6,border:"none",background:"#2563EB",color:"#fff",cursor:"pointer",fontSize:13,fontWeight:600}}>Undo Changes</button>
            </div>
          </>
        ) : loading ? (
          <div style={{textAlign:"center",padding:32,color:"#6B7280",fontSize:13}}>Loading…</div>
        ) : loadErr ? (
          <div style={{textAlign:"center",padding:32,color:"#F87171",fontSize:12,lineHeight:1.5}}>Failed to load history<br/><span style={{color:"#6B7280",fontSize:11}}>{loadErr}</span></div>
        ) : items.length === 0 ? (
          <div style={{textAlign:"center",padding:32,color:"#6B7280",fontSize:13}}>No history yet. A snapshot is recorded each time you save over an existing analysis.</div>
        ) : (
          <div style={{overflowY:"auto",flex:1}}>
            {items.map((item, idx) => (
              <div key={item.rowid} style={{padding:"11px 0",borderBottom:idx<items.length-1?"1px solid rgba(255,255,255,.07)":"none",display:"flex",alignItems:"flex-start",gap:12}}>
                <div style={{width:4,minWidth:4,borderRadius:2,background:"#3B82F6",alignSelf:"stretch",marginTop:2}}/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:3}}>
                    {item.approval_version && (
                      <span style={{fontSize:11,fontWeight:700,color:"#60A5FA",fontFamily:"monospace",background:"rgba(96,165,250,.12)",padding:"1px 6px",borderRadius:3}}>v{item.approval_version}</span>
                    )}
                    <span style={{fontSize:11,color:"#9CA3AF"}}>{fmtLocalTime(item.saved_at)}</span>
                    {item.saved_by && item.saved_by !== "Unknown" && (
                      <span style={{fontSize:11,color:"#6B7280"}}>· {item.saved_by}</span>
                    )}
                  </div>
                  {item.changes_summary && (
                    <div style={{fontSize:12,color:"#D1D5DB",lineHeight:1.4}}>{item.changes_summary}</div>
                  )}
                </div>
                <button
                  onClick={() => openPreview(item.rowid)}
                  disabled={restoring === item.rowid}
                  style={{fontSize:11,padding:"4px 10px",borderRadius:5,border:"1px solid #374151",background:"#374151",color:"#E5E7EB",cursor:"pointer",flexShrink:0,opacity:restoring&&restoring!==item.rowid?0.4:1}}
                >
                  {restoring === item.rowid ? "…" : "Compare"}
                </button>
              </div>
            ))}
          </div>
        )}
        {!preview && (
          <div style={{marginTop:16,fontSize:11,color:"#4B5563",borderTop:"1px solid rgba(255,255,255,.07)",paddingTop:12}}>
            Undoing loads the old data — save afterwards to make it permanent. Images are not stored in history.
          </div>
        )}
      </div>
    </div>
  );
}

/* Renders the Catalyst hosted login form via SDK */

/* ─────────────────────────────────────────────────────────────────
   ROOT APP
───────────────────────────────────────────────────────────────── */
export default function App() {
  const [sbOpen,       setSB]     = useState(true);
  const [currentId,    setCID]    = useState(null);
  const [analysisName, setName]   = useState("");
  const [sachetQty,    setSachetQty] = useState(113.4);
  const [sachetUnit,   setSachetUnit] = useState("g");
  const [anchorUtil,   setAU]     = useState(95);
  const [whatIfUnits,  setWI]     = useState(7200);
  const [palletQty,    setPalletQty] = useState(1000);
  const [palletUnit,   setPalletUnit] = useState("lb");
  const [productName,  setProductName] = useState("");
  const [productId,    setProductId] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [ings,         setIngs]   = useState([blankIng()]);
  const [saved,        setSaved]  = useState([]);
  const [folders,      setFolders]= useState([]);
  const [expandedFolders, setExpandedFolders] = useState(new Set());
  const [currentFolderId, setCurrentFolderId] = useState(null);
  const [currentVersion, setCurrentVersion] = useState(null);
  const [approvalVersion, setApprovalVersion] = useState("");
  const [versionCounters, setVersionCounters] = useState({A:0,T:0,R:0});
  const [specSheetState, setSpecSheetState] = useState(null);
  const [dirty,        setDirty]  = useState(false);
  const [saving,       setSaving] = useState(false);
  const [loading,      setLoad]   = useState(true);
  const [search,       setSearch] = useState("");
  const [toast,        setToast]  = useState(null);
  const [dialog,       setDialog] = useState(null);
  const [showSpec,     setShowSpec]= useState(false);
  // Bumped on every history restore so an already-open SpecSheetModal remounts and
  // re-initializes its internal state from the freshly restored data — its fields are
  // only ever read from initialState at mount time, so without a remount they'd stay frozen.
  const [specSheetInstanceKey, setSpecSheetInstanceKey] = useState(0);
  const [activePage, setActivePage] = useState("analysis");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [recipeApproved, setRecipeApproved] = useState(false);
  const [approvedDate,   setApprovedDate]   = useState("");
  const [recipeStatus,   setRecipeStatus]   = useState("Testing");
  const [showHistory,    setShowHistory]    = useState(false);
  const [ingMatrixOpen,  setIngMatrixOpen]  = useState(true);
  const [purBreakOpen,   setPurBreakOpen]   = useState(true);
  const [currentUser,   setCurrentUser]    = useState(null);

  const [fullData, setFullData] = useState(new Map());
 
// This loads full analysis data on demand and caches it —
// the ReportBuilder reads from this cache so it never needs
// its own fetch calls.
const ensureFullData = useCallback(async (id) => {
  if (fullData.has(id)) return; // already cached
  try {
    const r = await fetch(`${API}/api/analyses/${id}`);
    if (!r.ok) return;
    const body = await r.json();
    setFullData(prev => new Map(prev).set(id, body.data || {}));
  } catch (_) {}
}, [fullData]);
 
// When the dashboard opens, pre-load all saved analyses into cache
const preloadAllForDashboard = useCallback(async () => {
  const toLoad = saved.filter(a => !fullData.has(a.id));
  await Promise.all(toLoad.map(a => ensureFullData(a.id)));
}, [saved, fullData, ensureFullData]);

  const { width: sbWidth, handleRef: sbHandleRef, onDragStart } = useResizableSidebar(sbOpen);

  const toastRef        = useRef(null);
  const autoSaveTimer   = useRef(null);
  const dirtyRef        = useRef(false);
  const stateRef        = useRef({});
  const savedIngsRef    = useRef(null);
  const savedSpecRef    = useRef(null);
  const savedStatusRef  = useRef(null);
  const currentUserRef  = useRef(null);
  const doLoadRef       = useRef(null);
  const loadedRecipeRef = useRef(false);
  const autosaveBlockedRef = useRef(false); // set when a version conflict is detected — stops silent autosave from clobbering a newer save

  const [autoSaveStatus, setAutoSaveStatus] = useState(null); // null | "saving" | "saved"
  const [lastSavedAt,    setLastSavedAt]    = useState(null);
  const [pctRaw, setPctRaw] = useState({}); // rowIndex → raw string while typing

  // Status-prefixed versioning: T-1.0 (Testing), A-1.0 (Approved), R-1.0 (Rejected)
  //   ingredient name or formula % changed → major bump (T-1.2 → T-2.0)
  //   any other field change               → minor bump (T-1.0 → T-1.1)
  const bumpVersion = (current, formulaChanged) => {
    const prefix = (current || "").match(/^([A-Z]+)-/)?.[1] || "";
    const numPart = (current || "1.0").replace(/^[A-Z]+-/, "");
    const parts = numPart.split(".");
    const maj = parseInt(parts[0]) || 1;
    const min = parseInt(parts[1], 10) || 0;
    const num = formulaChanged ? `${maj + 1}.0` : `${maj}.${min + 1}`;
    return prefix ? `${prefix}-${num}` : num;
  };

  const getSavedBy = () => {
    let name = localStorage.getItem("rb_saved_by") || "";
    if (!name) {
      name = (window.prompt("Your name (shown in version history):", "") || "").trim();
      if (name) localStorage.setItem("rb_saved_by", name);
    }
    return name || "Unknown";
  };

  const computeChangeSummary = (curIngs, prevIngs) => {
    if (!prevIngs) return "Initial save";
    const curNames = curIngs.map(i => i.name).filter(Boolean);
    const prevNames = prevIngs.map(i => i.name).filter(Boolean);
    const curSet = new Set(curNames), prevSet = new Set(prevNames);
    const added   = curNames.filter(n => !prevSet.has(n));
    const removed = prevNames.filter(n => !curSet.has(n));
    const parts = [];
    if (added.length)   parts.push(`Added: ${added.join(", ")}`);
    if (removed.length) parts.push(`Removed: ${removed.join(", ")}`);
    if (!parts.length) {
      const changed = curIngs.filter(ing => {
        if (!ing.name) return false;
        const prev = prevIngs.find(p => p.name === ing.name);
        return prev && JSON.stringify(ing) !== JSON.stringify(prev);
      }).map(i => i.name).filter(Boolean);
      if (changed.length) parts.push(`Updated: ${changed.join(", ")}`);
      else parts.push("Spec sheet / settings updated");
    }
    return parts.join("; ");
  };

  // warn before closing/refreshing tab with unsaved changes
  useEffect(()=>{
    const handler = e => { if(dirtyRef.current){ e.preventDefault(); e.returnValue=""; } };
    window.addEventListener("beforeunload", handler);
    return ()=>window.removeEventListener("beforeunload", handler);
  },[]);

  useEffect(()=>{
    stateRef.current={analysisName,sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,ings,currentId,currentFolderId,currentVersion,specSheetState,recipeApproved,approvedDate,recipeStatus,versionCounters};
  },[analysisName,sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,ings,currentId,currentFolderId,currentVersion,specSheetState,recipeApproved,approvedDate,recipeStatus,versionCounters]);

  useEffect(()=>{ currentUserRef.current=currentUser; },[currentUser]);

  // Push a history entry when spec sheet opens so browser back closes it
  useEffect(()=>{
    if(showSpec){
      window.history.pushState({specOpen:true}, "");
      const onPop = ()=>{ setShowSpec(false); };
      window.addEventListener("popstate", onPop, {once:true});
      return ()=> window.removeEventListener("popstate", onPop);
    }
  },[showSpec]);

  // Back/forward navigation between analyses and analytics
  // Uses a ref so this effect never needs to re-register when doLoad changes
  useEffect(()=>{
    const onPop = async(e)=>{
      const s = e.state;
      if(!s || s.specOpen) return;
      if(s.page==="report") setActivePage("report");
      else if(s.page==="analysis" && s.id) await doLoadRef.current?.(s.id, {push:false});
      else if(s.page==="analysis") {
        setSachetQty(""); setSachetUnit("g"); setAU(95); setWI(""); setPalletQty(1000); setPalletUnit("lb");
        setProductName(""); setProductId(""); setProductCategory(""); setIngs([blankIng()]);
        setCID(null); setName(""); setCurrentVersion(null); setCurrentFolderId(null);
        setSpecSheetState(null); setDirty(false); dirtyRef.current=false;
        setRecipeApproved(false); setApprovedDate(""); setRecipeStatus("Testing");
        setApprovalVersion(""); setVersionCounters({A:0,T:0,R:0}); savedStatusRef.current="Testing";
      }
    };
    window.addEventListener("popstate", onPop);
    return ()=> window.removeEventListener("popstate", onPop);
  },[]);

  const showToast = useCallback((msg)=>{
    setToast(msg);
    if(toastRef.current) clearTimeout(toastRef.current);
    toastRef.current=setTimeout(()=>setToast(null),2500);
  },[]);

  const showAlert = useCallback((title, message) =>
    new Promise(resolve => setDialog({ type:"alert", title, message, confirmLabel:"OK",
      onOk: () => { setDialog(null); resolve(); } }))
  , []);

  const showConfirm = useCallback((title, message, confirmLabel="Confirm") =>
    new Promise(resolve => setDialog({ type:"confirm", title, message, confirmLabel,
      onOk: () => { setDialog(null); resolve(true); },
      onCancel: () => { setDialog(null); resolve(false); } }))
  , []);

  const showPrompt = useCallback((title, placeholder) =>
    new Promise(resolve => setDialog({ type:"prompt", title, placeholder, confirmLabel:"Create",
      onOk: (val) => { setDialog(null); resolve(val?.trim() || null); },
      onCancel: () => { setDialog(null); resolve(null); } }))
  , []);

  useEffect(()=>{
    let cancelled = false;
    (async()=>{
      const h = window.location.hostname;
      const isProd = h !== "localhost" && h !== "127.0.0.1";
      const linkedRecipeId = recipeIdFromUrl(window.location.href) || pendingRecipeLink(window.sessionStorage);

      // Auth check first — must succeed before loading any data
      let user = null;
      try{
        const rm = await fetch(`${API}/api/auth/me`, {credentials:"include"});
        if(rm.ok){ const d = await rm.json(); user = d.user || null; }
      }catch(_){}

      if(cancelled) return;
      if(!user && isProd){
        if(linkedRecipeId) rememberRecipeLink(window.sessionStorage, linkedRecipeId);
        window.location.replace("/__catalyst/auth/login");
        return;
      }

      if(user){
        localStorage.removeItem("rb_signout");
        const nameKey = `rb_display_name_${user.id}`;
        const isRealName = user.name && user.name !== user.id;
        if(isRealName) localStorage.setItem(nameKey, user.name);
        const cached = localStorage.getItem(nameKey);
        const displayName = isRealName ? user.name : (cached && cached !== user.id ? cached : "");
        setCurrentUser({...user, name: displayName});
      }

      // Only load app data once auth is confirmed
      try{
        const [ra, rf] = await Promise.all([
          fetch(`${API}/api/analyses`),
          fetch(`${API}/api/folders`),
        ]);
        if(ra.ok) setSaved((await ra.json()).sort((a,b)=>(b.savedAt||"").localeCompare(a.savedAt||"")));
        if(rf.ok) setFolders(await rf.json());
      }catch(_){}

      if(cancelled) return;
      clearPendingRecipeLink(window.sessionStorage);
      if(linkedRecipeId){
        const loaded = await doLoadRef.current?.(linkedRecipeId, {push:false});
        if(cancelled) return;
        if(loaded) window.history.replaceState({page:"analysis",id:linkedRecipeId}, "", recipeLinkPath(linkedRecipeId));
      }
      setLoad(false);
    })();
    return ()=>{ cancelled = true; };
  },[]);

  // Cross-tab sign-out: when another tab signs out, reload this tab too
  useEffect(()=>{
    const onStorage = (e) => { if(e.key === "rb_signout") window.location.reload(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  },[]);

  useEffect(()=>{
    if(loadedRecipeRef.current){ loadedRecipeRef.current=false; return; }
    if(!loading){ setDirty(true); dirtyRef.current=true; }
  },[sachetQty,sachetUnit,anchorUtil,whatIfUnits,ings,specSheetState,recipeApproved,approvedDate,recipeStatus]);

  // Auto-save to backend 5 seconds after user stops making changes (existing analyses only)
  const doAutoSave = useCallback(async()=>{
    const s = stateRef.current;
    if(!s.currentId || !dirtyRef.current || autosaveBlockedRef.current) return;
    setAutoSaveStatus("saving");
    const data={sachetQty:s.sachetQty,sachetUnit:s.sachetUnit,sachetGrams:toG(s.sachetQty,s.sachetUnit),anchorUtil:s.anchorUtil,whatIfUnits:s.whatIfUnits,palletQty:s.palletQty,palletUnit:s.palletUnit,productName:s.productName,productId:s.productId,productCategory:s.productCategory,ings:s.ings,specSheetState:s.specSheetState,recipeApproved:s.recipeApproved,approvedDate:s.approvedDate,recipeStatus:s.recipeStatus,versionCounters:s.versionCounters};
    try{
      const savedBy=currentUserRef.current?.name||"";
      const r=await fetch(`${API}/api/analyses`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:s.currentId,name:s.analysisName||"Untitled Analysis",data,isDraft:true,folderId:s.currentFolderId,expectedVersion:s.currentVersion,savedBy,changeSummary:""})});
      if(r.ok){
        const meta=await r.json();
        stateRef.current={...stateRef.current,currentVersion:meta.version};
        setCurrentVersion(meta.version);
        setLastSavedAt(Date.now());
        setAutoSaveStatus("saved");
        setDirty(false); dirtyRef.current=false;
      } else if(r.status===409){
        // Someone else saved this analysis since we loaded it — stop autosaving so we
        // don't silently clobber their changes. User must reload or use explicit Save.
        autosaveBlockedRef.current=true;
        setAutoSaveStatus(null);
        showAlert("Save Conflict", "This analysis was saved elsewhere since you loaded it. Your changes have NOT been auto-saved to avoid overwriting that update — reload the page to get the latest version before continuing.");
      } else { setAutoSaveStatus(null); }
    }catch(_){ setAutoSaveStatus(null); }
  },[showAlert]);

  useEffect(()=>{
    if(!dirtyRef.current) return;
    if(autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current=setTimeout(doAutoSave, 5000);
    return ()=>clearTimeout(autoSaveTimer.current);
  },[sachetQty,sachetUnit,anchorUtil,whatIfUnits,ings,specSheetState,recipeApproved,approvedDate,recipeStatus,doAutoSave]);

  // Force-save any unsaved changes before navigating away
  const saveIfDirty = useCallback(async()=>{
    if(!dirtyRef.current) return;
    if(autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    await doAutoSave();
  },[doAutoSave]);

  const doSave = useCallback(async(specSheetStateOverride=undefined, statusOverride=undefined, approvedDateOverride=undefined)=>{
    setSaving(true);
    const id=currentId||`a_${Date.now()}`;
    const baseSpec=specSheetStateOverride!==undefined?specSheetStateOverride:specSheetState;
    const name=analysisName.trim()||"Untitled Analysis";
    const _status = statusOverride !== undefined ? statusOverride : recipeStatus;
    const _approvedDate = approvedDateOverride !== undefined ? approvedDateOverride : approvedDate;
    // Status prefix: T = Testing, A = Approved, R = Rejected
    const _prefix = _status === "Approved" ? "A" : _status === "Rejected" ? "R" : "T";
    const _curVer = approvalVersion || baseSpec?.sp?.approvalVersion || baseSpec?.approvalVersion || "";
    const _curPrefix = _curVer.match(/^([A-Z]+)-/)?.[1] || "";
    const _statusChanged = _prefix !== _curPrefix;

    // Bump version for all statuses.
    // When status changes, continue from that prefix's highest-ever major (e.g. A-2→R-1→A-3).
    let newVer;
    let newCounters = {...versionCounters};
    if(!_curVer || _statusChanged){
      const nextMajor = (versionCounters[_prefix] || 0) + 1;
      newVer = `${_prefix}-${nextMajor}.0`;
      newCounters[_prefix] = nextMajor;
    } else if(currentId){
      const formulaChanged = JSON.stringify(ings.map(i=>({name:i.name,pct:i.pct}))) !== JSON.stringify((savedIngsRef.current||[]).map(i=>({name:i.name,pct:i.pct})));
      const specKey = s => s ? JSON.stringify({...s, approvalVersion:undefined, sp:{...(s.sp||{}), approvalVersion:undefined}}) : "";
      const specSheetChanged = specKey(baseSpec) !== specKey(savedSpecRef.current);
      if(formulaChanged){
        newVer = bumpVersion(_curVer, true);
        const newMaj = parseInt(newVer.replace(/^[A-Z]+-/,"").split(".")[0]);
        newCounters[_prefix] = newMaj;
      } else {
        newVer = specSheetChanged ? bumpVersion(_curVer, false) : _curVer;
      }
    } else {
      const nextMajor = (versionCounters[_prefix] || 0) + 1;
      newVer = `${_prefix}-${nextMajor}.0`;
      newCounters[_prefix] = nextMajor;
    }

    // Apply version to spec sheet state if one exists
    let updatedSpec = baseSpec;
    if(baseSpec) updatedSpec={...baseSpec, approvalVersion:newVer, sp:{...(baseSpec.sp||{}), approvalVersion:newVer}};

    const data={sachetQty,sachetUnit,sachetGrams:toG(sachetQty,sachetUnit),anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,ings,specSheetState:updatedSpec,recipeApproved,approvedDate:_approvedDate,recipeStatus:_status,approvalVersion:newVer,versionCounters:newCounters};
    const savedBy = currentUser?.name || localStorage.getItem("rb_saved_by") || "";
    const changeSummary = _statusChanged ? `Status changed to ${_status}` : computeChangeSummary(ings, savedIngsRef.current);
    try{
      const r=await fetch(`${API}/api/analyses`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,name,data,isDraft:false,folderId:currentFolderId,expectedVersion:currentVersion,savedBy,changeSummary,forceHistory:_statusChanged})});
      const meta=await r.json();
      if(!r.ok){
        const msg=meta?.message || meta?.error || ("Server error "+r.status);
        throw new Error(msg);
      }
      setSaved(prev=>[meta,...prev.filter(a=>a.id!==id)]);
      autosaveBlockedRef.current=false;
      if(updatedSpec!==baseSpec) setSpecSheetState(updatedSpec);
      savedIngsRef.current=ings;
      savedSpecRef.current=updatedSpec;
      savedStatusRef.current=_status;
      setApprovalVersion(newVer);
      setVersionCounters(newCounters);
      setLastSavedAt(Date.now()); setAutoSaveStatus("saved");
      setCID(id); setCurrentVersion(meta.version ?? null); setCurrentFolderId(meta.folderId ?? currentFolderId ?? null); setName(meta.name || name); setDirty(false); dirtyRef.current=false;
      showToast("✓ Saved — "+newVer);
    }catch(e){ setSaving(false); showAlert("Save Failed", e.message); throw e; }
    setSaving(false);
  },[analysisName,currentId,currentFolderId,currentVersion,sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,ings,specSheetState,recipeApproved,approvedDate,recipeStatus,versionCounters,showToast,bumpVersion]);

  // Guard for opening spec sheet — prompt to save if ingredients/formula changed
  const handleOpenSpecSheet = useCallback(()=>{
    const ingKey = i => JSON.stringify(i.map(r=>({name:r.name,pct:r.pct})));
    const changed = ingKey(ings) !== ingKey(savedIngsRef.current||[]);
    if(!changed){ setShowSpec(true); return; }
    setDialog({
      type:"confirm",
      title:"Unsaved Changes",
      message:"You have unsaved ingredient or formula changes. Save before opening the spec sheet so the printed version reflects your latest recipe.",
      confirmLabel:"Save & Open",
      onOk: async()=>{ setDialog(null); await doSave(); setShowSpec(true); },
      onCancel:()=>setDialog(null),
    });
  },[ings,doSave]);

  const doLoad = useCallback(async(id, {push=true}={})=>{
    await saveIfDirty();
    try{
      const r=await fetch(`${API}/api/analyses/${encodeURIComponent(id)}`); if(!r.ok) throw new Error("This recipe could not be opened. It may have been removed, or you may not have access.");
      const body=await r.json();
      const {data:d,name,folderId,version}=body;
      loadedRecipeRef.current=true;
      setSachetQty(d.sachetQty ?? d.sachetGrams);
      setSachetUnit(d.sachetUnit || "g");
      setAU(d.anchorUtil!=null?d.anchorUtil:d.dollarWt!=null?d.dollarWt*100:95);
      setWI(d.whatIfUnits??d.whatIfMOQ??"");
      setPalletQty(d.palletQty ?? 1000);
      setPalletUnit(d.palletUnit || "lb");
      setProductName(d.productName || "");
      setProductId(d.productId || "");
      setProductCategory(d.productCategory || "");
      setIngs((d.ings || []).map(ing=>({costUnit:"lb",...ing})));
      setSpecSheetState(normalizeSpecSheetState(d.specSheetState) || null);
      setRecipeApproved(d.recipeApproved||false);
      setApprovedDate(d.approvedDate||"");
      setRecipeStatus(d.recipeStatus||"Testing");
      savedIngsRef.current=(d.ings||[]).map(ing=>({costUnit:"lb",...ing}));
      savedSpecRef.current=normalizeSpecSheetState(d.specSheetState)||null;
      savedStatusRef.current=d.recipeStatus||"Testing";
      setApprovalVersion(d.approvalVersion || d.specSheetState?.sp?.approvalVersion || d.specSheetState?.approvalVersion || "");
      setVersionCounters(d.versionCounters || {A:0,T:0,R:0});
      setCID(id); setActivePage("analysis"); setName(name||""); setCurrentFolderId(folderId ?? null); setCurrentVersion(version ?? null); setDirty(false); dirtyRef.current=false;
      autosaveBlockedRef.current=false;
      if(push) window.history.pushState({page:"analysis",id}, "", recipeLinkPath(id));
      return true;
    }catch(e){ showAlert("Load Failed", e.message); return false; }
  },[saveIfDirty, showAlert]);
  doLoadRef.current = doLoad;

  const doClone = useCallback(async(id)=>{
    try{
      const r=await fetch(`${API}/api/analyses/${id}`); if(!r.ok) throw new Error("Not found");
      const {data:d,name}=await r.json();
      setSachetQty(d.sachetQty ?? d.sachetGrams); setSachetUnit(d.sachetUnit || "g"); setAU(d.anchorUtil!=null?d.anchorUtil:95); setWI(d.whatIfUnits??""); setPalletQty(d.palletQty ?? 1000); setPalletUnit(d.palletUnit || "lb"); setProductName(d.productName || ""); setProductId(d.productId || ""); setProductCategory(d.productCategory || "");
      setIngs((d.ings || []).map(ing=>({costUnit:"lb",...ing})));
      const clonedSpec=d.specSheetState ? {...d.specSheetState, approvalName:"", approvalTitle:"", approvalDate:"", approvalVersion:""} : null;
      setSpecSheetState(clonedSpec);
      setRecipeApproved(false);
      setApprovedDate("");
      setRecipeStatus("Testing");
      setApprovalVersion("");
      setVersionCounters({A:0,T:0,R:0});
      savedIngsRef.current=(d.ings||[]).map(ing=>({costUnit:"lb",...ing}));
      savedStatusRef.current="Testing";
      setCID(null); setCurrentFolderId(null); setCurrentVersion(null); setName(`Copy of ${name||"Untitled"}`);
      setDirty(true); dirtyRef.current=true;
      showToast("Cloned — rename and save");
    }catch(e){ showAlert("Clone Failed", e.message); }
  },[showToast]);

  const doRestoreFromHistory = useCallback((data) => {
    setSachetQty(data.sachetQty ?? data.sachetGrams);
    setSachetUnit(data.sachetUnit || "g");
    setAU(data.anchorUtil != null ? data.anchorUtil : 95);
    setWI(data.whatIfUnits ?? "");
    setPalletQty(data.palletQty ?? 1000);
    setPalletUnit(data.palletUnit || "lb");
    setProductName(data.productName || "");
    setProductId(data.productId || "");
    setProductCategory(data.productCategory || "");
    setIngs((data.ings || []).map(ing => ({ costUnit: "lb", ...ing })));
    setSpecSheetState(normalizeSpecSheetState(data.specSheetState) || null);
    setRecipeApproved(data.recipeApproved || false);
    setApprovedDate(data.approvedDate || "");
    setRecipeStatus(data.recipeStatus || "Testing");
    savedIngsRef.current = (data.ings || []).map(ing => ({ costUnit: "lb", ...ing }));
    savedStatusRef.current = data.recipeStatus || "Testing";
    setApprovalVersion(data.approvalVersion || data.specSheetState?.sp?.approvalVersion || data.specSheetState?.approvalVersion || "");
    // Never let restoring an older snapshot roll the major-version counter backward —
    // it must keep tracking the highest major ever reached per status prefix.
    setVersionCounters(prev => {
      const restored = data.versionCounters || {};
      const merged = {...prev};
      for (const k of new Set([...Object.keys(prev||{}), ...Object.keys(restored)])) {
        merged[k] = Math.max(prev?.[k]||0, restored[k]||0);
      }
      return merged;
    });
    setDirty(true); dirtyRef.current = true;
    setShowHistory(false);
    // Force the Spec Sheet Builder to remount if it's open — its fields are only ever
    // initialized from props at mount time, so without this they'd stay frozen at their
    // pre-restore values even though the underlying specSheetState just changed.
    setSpecSheetInstanceKey(k => k + 1);
    showToast("✓ Restored — save to confirm");
  }, [showToast]);

  const doDel = useCallback(async(id)=>{
    if(!await showConfirm("Delete Analysis?","This cannot be undone.","Delete")) return;
    // Kill timer and dirty flag NOW, before the async fetch, so auto-save can't race
    if(currentId===id){
      if(autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      dirtyRef.current=false;
    }
    try{
      const r=await fetch(`${API}/api/analyses/${id}`,{method:"DELETE"}); if(!r.ok) throw new Error();
      setSaved(prev=>prev.filter(a=>a.id!==id));
      if(currentId===id){ setCID(null); setName(""); setDirty(false); }
    }catch(e){
      if(currentId===id) dirtyRef.current=true;
      showAlert("Delete Failed", e.message);
    }
  },[showConfirm, showAlert, currentId]);

  const doRename = useCallback(async(id, newName)=>{
    try{
      const r=await fetch(`${API}/api/analyses/${id}`); if(!r.ok) throw new Error("Not found");
      const body=await r.json();
      const r2=await fetch(`${API}/api/analyses`,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id, name:newName, data:body.data, isDraft:false, folderId: body.folderId, expectedVersion: body.version})});
      if(!r2.ok) throw new Error("Save failed");
      const meta=await r2.json();
      setSaved(prev=>prev.map(a=>a.id===id?{...a,name:meta.name || newName,savedAt:meta.savedAt,folderId:meta.folderId,version:meta.version}:a));
      if(currentId===id) setName(meta.name || newName);
      showToast("✓ Renamed");
    }catch(e){ showAlert("Rename Failed", e.message); }
  },[currentId, showToast]);

  const doNew = async()=>{
    await saveIfDirty();
    setSachetQty(""); setSachetUnit("g"); setAU(95); setWI(""); setPalletQty(1000); setPalletUnit("lb"); setProductName(""); setProductId(""); setProductCategory(""); setIngs([blankIng()]);
    setCID(null); setName(""); setCurrentVersion(null); setCurrentFolderId(null); setSpecSheetState(null); setDirty(false); dirtyRef.current=false;
    setRecipeApproved(false); setApprovedDate(""); setRecipeStatus("Testing"); setApprovalVersion(""); setVersionCounters({A:0,T:0,R:0}); savedStatusRef.current="Testing";
    window.history.pushState({page:"analysis",id:null}, "", "/");
  };

  const doNewInFolder = useCallback(async(folderId)=>{
    await saveIfDirty();
    // Pick a unique name
    const base="Untitled Analysis";
    let name=base, n=2;
    while(saved.some(a=>a.name===name)) name=`${base} ${n++}`;
    const id=`a_${Date.now()}`;
    const emptyData={sachetQty:"",sachetUnit:"g",anchorUtil:95,whatIfUnits:"",palletQty:1000,palletUnit:"lb",productName:"",productId:"",productCategory:"",ings:[blankIng()],specSheetState:null,recipeApproved:false,approvedDate:"",recipeStatus:"Testing"};
    try{
      const r=await fetch(`${API}/api/analyses`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,name,data:emptyData,isDraft:false,folderId})});
      if(!r.ok) throw new Error("Server error "+r.status);
      const meta=await r.json();
      // Reset form and open the new analysis
      setSachetQty(""); setSachetUnit("g"); setAU(95); setWI(""); setPalletQty(1000); setPalletUnit("lb");
      setProductName(""); setProductId(""); setProductCategory(""); setIngs([blankIng()]); savedIngsRef.current=[blankIng()];
      setSpecSheetState(null); setRecipeApproved(false); setApprovedDate(""); setRecipeStatus("Testing"); setApprovalVersion(""); setVersionCounters({A:0,T:0,R:0}); savedStatusRef.current="Testing";
      setCID(meta.id); setName(meta.name); setCurrentVersion(meta.version); setCurrentFolderId(folderId);
      setDirty(false); dirtyRef.current=false;
      setSaved(prev=>[meta,...prev]);
      setExpandedFolders(prev=>new Set([...prev,folderId]));
    }catch(e){ showAlert("Create Failed",e.message); }
  },[dirty, saved, showConfirm, showAlert]);

  const doDownload = useCallback(async()=>{
    try{
      const res=await fetch(`${API}/export`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({analysisName,sachetQty,sachetUnit,sachetGrams:toG(sachetQty,sachetUnit),anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,recipeStatus,approvalVersion,ings})});
      if(!res.ok){const j=await res.json().catch(()=>({}));throw new Error(j.error||("Server returned "+res.status));}
      const blob=await res.blob(), url=URL.createObjectURL(blob), a=document.createElement("a");
      a.href=url; a.download=`${(analysisName||"Analysis").replace(/[^a-zA-Z0-9_\- ]/g,"_")}.xlsx`; a.click(); URL.revokeObjectURL(url);
    }catch(e){ showAlert("Download Failed", e.message); }
  },[analysisName,sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,recipeStatus,approvalVersion,ings]);

  const doCreateFolder = useCallback(async()=>{
    const name = await showPrompt("Create Folder","Folder name");
    if(!name) return;
    try{
      const r = await fetch(`${API}/api/folders`, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({name})});
      if(!r.ok) throw new Error("Server error "+r.status);
      const folder = await r.json();
      setFolders(prev => [...prev.filter(f=>f.id!==folder.id), folder]);
      setExpandedFolders(prev => new Set([...prev, folder.id]));
      showToast("✓ Folder created");
    }catch(e){ showAlert("Folder Create Failed", e.message); }
  },[showPrompt, showAlert, showToast]);

  const doRenameFolder = useCallback(async(fid, currentName)=>{
    const name = await showPrompt("Rename Folder", "New folder name");
    if(!name || name===currentName) return;
    try{
      const r = await fetch(`${API}/api/folders/${fid}`, {method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({name})});
      const body = await r.json();
      if(!r.ok) throw new Error(body.message || "Server error "+r.status);
      setFolders(prev => prev.map(f => f.id===fid ? {...f, name} : f));
      showToast("✓ Folder renamed");
    }catch(e){ showAlert("Rename Failed", e.message); }
  },[showPrompt, showAlert, showToast]);

  const doDeleteFolder = useCallback(async(fid, name)=>{
    const ok = await showConfirm("Delete Folder", `"${name}" will be deleted. Analyses inside will be moved to Unfiled.`, "Delete");
    if(!ok) return;
    try{
      const r = await fetch(`${API}/api/folders/${fid}`, {method:"DELETE"});
      if(!r.ok) throw new Error("Server error "+r.status);
      setFolders(prev => prev.filter(f => f.id!==fid));
      setSaved(prev => prev.map(a => a.folderId===fid ? {...a, folderId:null} : a));
      setExpandedFolders(prev => { const n=new Set(prev); n.delete(fid); return n; });
      showToast("✓ Folder deleted");
    }catch(e){ showAlert("Delete Failed", e.message); }
  },[showConfirm, showAlert, showToast]);

  const doMoveToFolder = useCallback(async(id, folderId)=>{
    try{
      // Load full analysis data first
      const rg = await fetch(`${API}/api/analyses/${id}`);
      if(!rg.ok) throw new Error("Could not load analysis");
      const existing = await rg.json();
      // Re-save with new folderId via the proven save endpoint
      const rs = await fetch(`${API}/api/analyses`,{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:existing.id, name:existing.name, data:existing.data, isDraft:false, folderId, force:true}),
      });
      if(!rs.ok){
        const err=await rs.json().catch(()=>({}));
        throw new Error(err.message||"Server error "+rs.status);
      }
      const meta=await rs.json();
      setSaved(prev=>prev.map(a=>a.id===id?{...a,folderId:meta.folderId??null}:a));
      if(currentId===id) setCurrentFolderId(meta.folderId??null);
      if(meta.folderId) setExpandedFolders(prev=>new Set([...prev,meta.folderId]));
      showToast(meta.folderId?"✓ Moved to folder":"✓ Removed from folder");
    }catch(e){ showAlert("Move Failed",e.message); }
  },[currentId, showAlert, showToast]);

  const upd     = (i,f,v)=>{ const c=[...ings]; c[i]={...c[i],[f]:v}; setIngs(c); };
  const addRow  = ()=>setIngs([...ings,blankIng()]);
  const delRow  = (i)=>setIngs(ings.filter((_,j)=>j!==i));
  const togAnch = (i,auto)=>{
    const c=[...ings], cur=c[i].anchorOvr!=null?c[i].anchorOvr:auto;
    c[i]={...c[i],anchorOvr:cur==="Y"?"N":"Y"}; setIngs(c);
  };
  const togTotal = (i)=>{
    const c=[...ings];
    const cur=c[i].totalOvr==="N"?"N":"Y";
    c[i]={...c[i],totalOvr:cur==="Y"?"N":"Y"};
    setIngs(c);
  };
  const togDollar = (i)=>{
    const c=[...ings];
    c[i]={...c[i],dollarOvr:c[i].dollarOvr==="N"?"Y":"N"};
    setIngs(c);
  };
  const togGrams = (i)=>{
    const c=[...ings];
    c[i]={...c[i],gramsOvr:c[i].gramsOvr==="N"?"Y":"N"};
    setIngs(c);
  };

  const C = useMemo(()=>{
    const sg=toG(pf(sachetQty), sachetUnit),wi=pf(whatIfUnits)||0,auDec=pf(anchorUtil)/100;
    const rows=ings.map(ing=>{
      const costU=ing.costUnit||"lb", lcg=pf(ing.costPerLb)/(UNIT_TO_G[costU]||453.592);
      const gpU=pf(ing.pct)*sg, cpU=gpU*lcg;
      const moqG=toG(pf(ing.moq),ing.unit), piG=piGrams(ing.pi,ing.piUnit,ing.unit);
      const moqCost=moqG*lcg, anchorScore=moqCost*auDec, uth=gpU>0?(moqG*auDec)/gpU:0;
      const autoEl="Y", anchorEl=ing.anchorOvr!=null?ing.anchorOvr:autoEl;
      const totalEl=ing.totalOvr==="N"?"N":"Y";
      const dollarEl=ing.dollarOvr||"Y";
      const gramsEl=ing.gramsOvr||"Y";
      return{...ing,lcg,gpU,cpU,moqG,piG,moqCost,anchorScore,uth,autoEl,anchorEl,totalEl,dollarEl,gramsEl};
    });

    const eligComp=rows.filter(r=>r.totalEl==="Y"&&r.anchorEl==="Y"&&r.uth>0&&r.cpU>0).map(r=>r.uth*r.cpU);
    const ranked=rows.map(r=>({...r,rank:r.totalEl==="Y"&&r.anchorEl==="Y"&&r.uth>0&&r.cpU>0
      ?1+eligComp.filter(s=>s>r.uth*r.cpU).length
      :null}));

    const eligRows=ranked.filter(r=>r.totalEl==="Y"&&r.anchorEl==="Y"&&r.uth>0&&r.cpU>0);
    const moqPool=eligRows.length>=3?eligRows.filter(r=>r.rank<=3):eligRows;
    const spON=moqPool.reduce((s,r)=>s+(r.uth*r.uth*r.cpU),0);
    const spN =moqPool.reduce((s,r)=>s+(r.uth*r.cpU),0);
    const recMOQ=spN>0?Math.ceil(spON/spN):0;

    const countedRows=ranked.filter(r=>r.totalEl==="Y");
    const totCpU=countedRows.reduce((s,r)=>s+r.cpU,0), cpg=sg>0?totCpU/sg:0;
    const pctSum=ranked.reduce((s,r)=>s+pf(r.pct),0), totMoqCost=countedRows.reduce((s,r)=>s+r.moqCost,0);
    const planU=wi||recMOQ;
    const ppRows=ranked.map(r=>{
      const reqG=r.gpU*planU, purG=gramsToBuy(reqG,r.moqG,r.piG), npiW=calcNPIs(reqG,r.moqG,r.piG);
      const lefG=purG-reqG, purD=purG*r.lcg, usedD=reqG*r.lcg, lefD=purD-usedD;
      const buyUnit=r.unit||"g";
      const buyQty=purG/(UNIT_TO_G[buyUnit]||1);
      return{...r,reqG,purG,npiW,lefG,purD,usedD,lefD,gutil:purG>0?reqG/purG:0,dutil:purD>0?usedD/purD:0,buyQty,buyUnit};
    });
    const countedPurchaseRows=ppRows.filter(r=>r.totalEl==="Y");
    const totPurG=countedPurchaseRows.reduce((s,r)=>s+r.purG,0), totReqG=countedPurchaseRows.reduce((s,r)=>s+r.reqG,0);
    const totLefG=countedPurchaseRows.reduce((s,r)=>s+r.lefG,0), totPurD=countedPurchaseRows.reduce((s,r)=>s+r.purD,0);
    const totUsedD=countedPurchaseRows.reduce((s,r)=>s+r.usedD,0), totLefD=countedPurchaseRows.reduce((s,r)=>s+r.lefD,0);
    const ppGU=totPurG>0?totReqG/totPurG:0, ppDU=totPurD>0?totUsedD/totPurD:0;
    const totEffD=countedPurchaseRows.reduce((s,r)=>s+(r.dollarEl==="N"||r.gramsEl==="N"?r.usedD:r.purD),0);
    const ppGRisk=totPurG>0?totLefG/totPurG:0, ppDRisk=totPurD>0?totLefD/totPurD:0;
    const palletG = toG(pf(palletQty), palletUnit);
    const palletsPurchased = palletG>0 ? totPurG / palletG : 0;
    const palletsGoingOut = palletG>0 ? totReqG / palletG : 0;
    const palletsLeftWithUs = palletG>0 ? totLefG / palletG : 0;
    return{ranked,ppRows,recMOQ,eligRows:eligRows.length,totCpU,cpg,pctSum,totMoqCost,totPurG,totReqG,totLefG,totPurD,totUsedD,totLefD,
      ppGU,ppDU,ppGRisk,ppDRisk,ppCpG:planU*sg>0?totEffD/(planU*sg):0,ppCpU:planU>0?totEffD/planU:0,planU,
      palletG,palletsPurchased,palletsGoingOut,palletsLeftWithUs};
  },[ings,sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit]);

  const pctOk = Math.abs(C.pctSum-1)<0.0001;
  const matchSearch = a => !search || a.name?.toLowerCase().includes(search.toLowerCase());
  const toggleFolder = fid => setExpandedFolders(prev=>{const n=new Set(prev);n.has(fid)?n.delete(fid):n.add(fid);return n;});

  if(loading) return <><S/><div className="loader"><div className="pulse"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" width="52" height="52"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 7h8M8 11h6" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round"/></svg></div><div style={{color:"#334155",fontSize:14}}>Loading…</div></div></>;







  return (
    <>
      <S/>
      <div className="layout">

        {/* ── SIDEBAR ─────────────────────────────────────── */}
        <div
          className={`sidebar ${sbOpen ? "open" : "collapsed"}`}
          style={sbOpen ? { width: sbWidth } : {}}
        >
          {/* Resize handle — only visible when open */}
          {sbOpen && (
            <div
              ref={sbHandleRef}
              className="sb-resize-handle"
              onMouseDown={onDragStart}
              onTouchStart={onDragStart}
              title="Drag to resize"
            />
          )}

          {/* Collapsed rail */}
          {!sbOpen && (
            <div className="sb-rail" style={{paddingTop:10}}>
              <button className="sb-rail-btn" title="Open sidebar" onClick={()=>setSB(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M8 7h8M8 11h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
                </svg>
              </button>
              <button
                className={`sb-rail-btn${activePage==="report"?" active":""}`}
                title="Analytics Dashboard"
                onClick={async()=>{ await saveIfDirty(); setActivePage("report"); preloadAllForDashboard(); window.history.pushState({page:"report"}, "", "?page=report"); }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="3" y="12" width="4" height="9" rx="1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <rect x="10" y="7" width="4" height="14" rx="1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <rect x="17" y="3" width="4" height="18" rx="1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
              <button className="sb-rail-btn" title="New analysis" onClick={doNew}>＋</button>
            </div>
          )}

          {/* Full sidebar content */}
          <div className="sb-full">
            <div className="sb-top">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{flexShrink:0}} xmlns="http://www.w3.org/2000/svg">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M8 7h8M8 11h6" stroke="#FCD34D" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
              <div className="sb-brand-text">Recipe Book</div>
              <button
                onClick={()=>setSB(false)}
                title="Collapse sidebar"
                style={{width:26,height:26,border:"none",borderRadius:5,flexShrink:0,background:"rgba(255,255,255,.07)",color:"#9CA3AF",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",transition:"all .15s"}}
                onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,.15)";e.currentTarget.style.color="#fff"}}
                onMouseLeave={e=>{e.currentTarget.style.background="rgba(255,255,255,.07)";e.currentTarget.style.color="#9CA3AF"}}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M8 2L4 6l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>

            {/* ── Analytics button — above search for easy access ── */}
            <div style={{padding:"8px 10px 6px",borderBottom:"1px solid rgba(255,255,255,.06)",flexShrink:0}}>
              <div className="sb-section-lbl" style={{color:"#FCD34D",letterSpacing:"1.2px",marginBottom:3}}>Analytics</div>
              <div
                className={`sb-row${activePage==="report" ? " active" : ""}`}
                onClick={async()=>{ await saveIfDirty(); setActivePage("report"); setCID(null); preloadAllForDashboard(); window.history.pushState({page:"report"}, "", "?page=report"); }}
                style={{margin:0}}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink:0}}>
                  <rect x="3" y="12" width="4" height="9" rx="1" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <rect x="10" y="7" width="4" height="14" rx="1" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  <rect x="17" y="3" width="4" height="18" rx="1" stroke="#FCD34D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span className="sb-row-name" style={{marginLeft:6}}>Report Builder</span>
                {saved.length > 0 && (
                  <span style={{fontSize:9,fontWeight:700,color:"#FCD34D",fontFamily:"var(--mono)",marginLeft:"auto",flexShrink:0}}>
                    {saved.length}
                  </span>
                )}
              </div>
            </div>

            <div className="sb-search">
              <input type="text" placeholder="Search analyses…" value={search} onChange={e=>setSearch(e.target.value)}/>
            </div>

            <div className="sb-meta" style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <span>{saved.length} analyses</span>
              <button className="sb-folder-new" title="New folder" onClick={doCreateFolder} style={{marginLeft:"auto"}}>+ Folder</button>
            </div>

            <div className="sb-list">
              {saved.length===0 && (
                <div className="sb-empty">
                  <div>No analyses yet.</div>
                  <button className="btn b-blue" style={{marginTop:10,fontSize:11,padding:"5px 14px"}} onClick={()=>setActivePage("main")}>Go to Recipe Book</button>
                </div>
              )}

              {/* ── Folders ── */}
              {folders.map(f=>{
                const allInFolder=saved.filter(a=>a.folderId===f.id);
                const visible=allInFolder.filter(matchSearch);
                const isExpanded=expandedFolders.has(f.id)||(!!search&&visible.length>0);
                if(search&&visible.length===0) return null;
                return(
                  <div key={f.id}>
                    <div className="sb-folder-row" onClick={()=>toggleFolder(f.id)}>
                      <span className="sb-folder-chevron">{isExpanded?"▾":"▸"}</span>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" style={{flexShrink:0}}>
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" stroke="#FCD34D" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <span className="sb-folder-row-name">{f.name}</span>
                      {allInFolder.length>0&&<span className="sb-folder-count">{allInFolder.length}</span>}
                      <div className="sb-folder-row-actions" onClick={e=>e.stopPropagation()}>
                        <button title="New analysis in folder" onClick={()=>doNewInFolder(f.id)}>+</button>
                        <button title="Rename" onClick={()=>doRenameFolder(f.id,f.name)}>✎</button>
                        <button title="Delete" onClick={()=>doDeleteFolder(f.id,f.name)}>✕</button>
                      </div>
                    </div>
                    {isExpanded&&(
                      <div className="sb-folder-children">
                        {visible.length===0
                          ? <div className="sb-folder-empty">Empty</div>
                          : <>
                              {visible.map(a=><SbRow key={a.id} a={a} isActive={a.id===currentId} onOpen={doLoad} onDelete={doDel} onRename={doRename} folders={folders} onMoveToFolder={doMoveToFolder} indent/>)}
                            </>
                        }
                      </div>
                    )}
                  </div>
                );
              })}

              {/* ── Unfiled analyses ── */}
              {(()=>{
                const unfiled=saved.filter(a=>!a.folderId&&matchSearch(a));
                if(!unfiled.length) return null;
                return(<>
                  {folders.length>0&&<div className="sb-section-lbl" style={{marginTop:6}}>Unfiled</div>}
                  {unfiled.map(a=><SbRow key={a.id} a={a} isActive={a.id===currentId} onOpen={doLoad} onDelete={doDel} onRename={doRename} folders={folders} onMoveToFolder={doMoveToFolder}/>)}
                </>);
              })()}
            </div>
          </div>
        </div>

        {/* ── MAIN ──────────────────────────────────────── */}
        <div className="main" style={activePage==="report" ? {overflow:"hidden"} : {}}>

          {activePage === "report" ? (
            <ReportBuilder
              saved={saved}
              fullData={fullData}
              onLoadFull={ensureFullData}
              onClose={()=>setActivePage("analysis")}
            />
          ) : (<>
          <div className="topbar">
            {/* Inline rename */}
            <InlineTitle
              value={analysisName}
              onChange={setName}
              placeholder="Untitled"
            />
            {/* Save — always blue */}
            <button
              className="btn b-blue"
              onClick={()=>doSave().catch(()=>{})}
              disabled={saving}
              style={{marginLeft:8, fontSize:12, padding:"5px 14px", flexShrink:0}}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/>
                <path d="M17 21v-8H7v8"/>
                <path d="M7 3v5h8"/>
              </svg>
              {saving ? "Saving…" : "Save"}
            </button>
            {/* Save-status bar, now inline between Save and the action buttons */}
            <span style={{display:"flex",alignItems:"center",gap:10,fontSize:11,color:"#9CA3AF",fontFamily:"'IBM Plex Sans',sans-serif",marginLeft:12,minWidth:0,overflow:"hidden"}}>
              <span style={{display:"flex",alignItems:"center",gap:5,flexShrink:0}}>
                {autoSaveStatus==="saving"
                  ? <><span style={{width:7,height:7,borderRadius:"50%",background:"#F59E0B",display:"inline-block"}}/>Saving…</>
                  : (autoSaveStatus==="saved"||(!dirty&&lastSavedAt))
                  ? <><span style={{width:7,height:7,borderRadius:"50%",background:"#10B981",display:"inline-block"}}/>Saved {lastSavedAt&&Math.floor((Date.now()-lastSavedAt)/1000)<15?"just now":lastSavedAt?new Date(lastSavedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}</>
                  : dirty&&currentId
                  ? <><span style={{width:7,height:7,borderRadius:"50%",background:"#6B7280",display:"inline-block"}}/>Unsaved changes</>
                  : !currentId
                  ? <span>New — save to create</span>
                  : null}
              </span>
              {approvalVersion&&<><span style={{color:"#4B5563",flexShrink:0}}>|</span><span style={{color:"#10B981",fontWeight:600,flexShrink:0}}>{approvalVersion}</span></>}
              {(()=>{const f=folders.find(x=>x.id===currentFolderId);return f?<><span style={{color:"#4B5563",flexShrink:0}}>|</span><span style={{flexShrink:0}}>📁 {f.name}</span></>:null;})()}
              {currentId&&<><span style={{color:"#4B5563",flexShrink:0}}>|</span><span style={{flexShrink:0}}>ID: {currentId.slice(-8)}</span></>}
            </span>
            <div className="tb-spacer"/>
            {/* Action buttons */}
            <div style={{display:"flex",gap:6,alignItems:"center"}}>
              <button className="btn b-blue" style={{fontSize:11,padding:"5px 10px"}} disabled={!currentId} onClick={()=>currentId&&doClone(currentId)} title="Clone active analysis">⧉ Clone</button>
              <button className="btn b-blue" style={{fontSize:11,padding:"5px 10px"}} disabled={!currentId} onClick={()=>currentId&&setShowHistory(true)} title="Version history">⏱ History</button>
              <button className="btn b-blue" style={{fontSize:11,padding:"5px 10px"}} onClick={doDownload}>⬇ Excel</button>
              <button className="btn b-blue" style={{fontSize:11,padding:"5px 10px"}} onClick={doNew}>＋ New</button>
              <button className="btn" style={{fontSize:11,padding:"5px 10px",background:"#DC2626",color:"#fff",border:"none",borderRadius:4,cursor:"pointer",opacity:currentId?1:0.4}} disabled={!currentId} onClick={()=>currentId&&doDel(currentId)}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18"/>
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                </svg>
                Delete
              </button>
              {currentUser && <>
                <div style={{width:1,height:20,background:"rgba(255,255,255,.15)",margin:"0 4px"}}/>
                <div style={{position:"relative"}}>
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
              </>}
            </div>
          </div>



          {/* Content */}
          <div className="content">
            <div className="app-inner">

              {/* ── STATUS BANNER ── */}
              {(()=>{
                const cfg = recipeStatus==="Approved"
                  ? {bg:"#F0FDF4",border:"#86EFAC",text:"#14532D",accent:"#15803D",label:"Approved"}
                  : recipeStatus==="Testing"
                  ? {bg:"#FFFBEB",border:"#FCD34D",text:"#78350F",accent:"#D97706",label:"Testing"}
                  : {bg:"#FEF2F2",border:"#FECACA",text:"#7F1D1D",accent:"#DC2626",label:"Rejected"};
                return (
                  <div style={{
                    background:cfg.bg,
                    border:`1.5px solid ${cfg.border}`,
                    borderRadius:10,
                    padding:"10px 18px",
                    marginBottom:16,
                    display:"flex",alignItems:"center",gap:12,
                    flexWrap:"wrap",
                    transition:"all .35s",
                  }}>
                    <span style={{fontSize:11,fontWeight:700,color:cfg.text,textTransform:"uppercase",letterSpacing:".8px",whiteSpace:"nowrap"}}>Status:</span>
                    <select
                      value={recipeStatus}
                      onChange={e=>{
                        const newSt = e.target.value;
                        setRecipeStatus(newSt);
                        const newApprovedDate = (newSt === "Approved" && !approvedDate)
                          ? new Date().toISOString().split("T")[0]
                          : approvedDate;
                        if(newSt === "Approved" && !approvedDate) setApprovedDate(newApprovedDate);
                        if(currentId) doSave(undefined, newSt, newApprovedDate);
                      }}
                      style={{
                        appearance:"none",WebkitAppearance:"none",
                        padding:"5px 28px 5px 12px",
                        borderRadius:6,fontSize:13,fontWeight:800,
                        fontFamily:"'IBM Plex Sans',sans-serif",
                        cursor:"pointer",outline:"none",
                        border:`2px solid ${cfg.accent}`,
                        background:cfg.accent,color:"#fff",
                        backgroundImage:"url(%22data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%2710%27 viewBox=%270 0 10 10%27%3E%3Cpath fill=%27%23ffffff%27 d=%27M5 7L0 2h10z%27/%3E%3C/svg%3E%22)",
                        backgroundRepeat:"no-repeat",
                        backgroundPosition:"right 9px center",
                      }}
                    >
                      <option value="Approved">Approved</option>
                      <option value="Testing">Testing</option>
                      <option value="Rejected">Rejected</option>
                    </select>

                    {(recipeStatus==="Approved" || recipeStatus==="Testing") && <>
                      <div style={{width:1,height:20,background:cfg.border,flexShrink:0}}/>
                      <span style={{fontSize:12,color:cfg.text,fontWeight:600,whiteSpace:"nowrap"}}>
                        {recipeStatus==="Approved" ? "Approved Date:" : "Target Date:"}
                      </span>
                      <input
                        type="date"
                        value={approvedDate}
                        onChange={e=>setApprovedDate(e.target.value)}
                        style={{
                          background:"rgba(255,255,255,.7)",
                          border:`1.5px solid ${cfg.border}`,
                          borderRadius:5,color:cfg.text,
                          fontFamily:"'IBM Plex Mono',monospace",
                          fontSize:12,padding:"4px 8px",outline:"none",cursor:"pointer",
                        }}
                      />
                    </>}

                    <div style={{flex:1}}/>
                    {(recipeStatus==="Approved"||recipeStatus==="Testing")&&
                      <button
                        onClick={handleOpenSpecSheet}
                        style={{
                          display:"flex",alignItems:"center",gap:6,
                          background:cfg.accent,color:"#fff",
                          border:"none",borderRadius:6,
                          padding:"6px 14px",fontSize:12,fontWeight:700,
                          cursor:"pointer",fontFamily:"'IBM Plex Sans',sans-serif",
                          boxShadow:`0 2px 8px ${cfg.accent}55`,
                          flexShrink:0,
                        }}
                      >Spec Sheet</button>
                    }
                  </div>
                );
              })()}

              <div style={{display:"flex",justifyContent:"flex-end",margin:"-8px 0 8px"}}>
                <div className="yl-badge">■ Yellow = User Input</div>
              </div>

              <Div label="Section 1 — Product Parameters"/>
              <div className="card">
                <div className="cbody">
                  <div className="igrid" style={{gridTemplateColumns:"2fr 2fr 2fr 1.2fr 1fr 1.2fr"}}>
                    <div className="igroup">
                      <label className="ilabel">SKU / Product ID</label>
                      <input type="text" className="ifield" value={productId} onChange={e=>setProductId(e.target.value)} placeholder="e.g. CRS208"/>
                    </div>
                    <div className="igroup">
                      <label className="ilabel">Product Name</label>
                      <input type="text" className="ifield" value={productName} onChange={e=>setProductName(e.target.value)} placeholder="e.g. Chocolate Rimming Sugar"/>
                    </div>
                    <div className="igroup">
                      <label className="ilabel">Product Category</label>
                      <input type="text" className="ifield" value={productCategory} onChange={e=>setProductCategory(e.target.value)} placeholder="e.g. Rimming Sugar"/>
                    </div>
                    <div className="igroup">
                      <label className="ilabel">Unit Weight</label>
                      <div style={{display:"flex",alignItems:"stretch",background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:"var(--rs)",overflow:"hidden"}}>
                        <input type="number" step="any" className="ifield" value={sachetQty} onChange={e=>setSachetQty(e.target.value)} placeholder="113.4" style={{border:"none",borderRadius:0,flex:1,background:"transparent",boxShadow:"none",minWidth:0}}/>
                        <select value={sachetUnit} onChange={e=>setSachetUnit(e.target.value)} style={{width:56,border:"none",borderLeft:"1px solid var(--yborder)",background:"transparent",color:"#111827",fontFamily:"var(--mono)",fontSize:12,fontWeight:700,padding:"0 4px",outline:"none",cursor:"pointer"}}>
                          {ALL_UNITS.map(u=><option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="igroup">
                      <label className="ilabel">Anchor Util %</label>
                      <input type="number" step="any" min="0" max="100" className="ifield" value={anchorUtil} onChange={e=>setAU(e.target.value)} placeholder="95"/>
                    </div>
                    <div className="igroup">
                      <label className="ilabel">Avg Pallet Weight</label>
                      <div style={{display:"flex",alignItems:"stretch",background:"var(--yinput)",border:"1.5px solid var(--yborder)",borderRadius:"var(--rs)",overflow:"hidden"}}>
                        <input type="number" step="any" className="ifield" value={palletQty} onChange={e=>setPalletQty(e.target.value)} placeholder="1000" style={{border:"none",borderRadius:0,flex:1,background:"transparent",boxShadow:"none",minWidth:0}}/>
                        <select value={palletUnit} onChange={e=>setPalletUnit(e.target.value)} style={{width:56,border:"none",borderLeft:"1px solid var(--yborder)",background:"transparent",color:"#111827",fontFamily:"var(--mono)",fontSize:12,fontWeight:700,padding:"0 4px",outline:"none",cursor:"pointer"}}>
                          {ALL_UNITS.map(u=><option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <Div label="Section 2 — Recipe & Vendor Input"/>
              <div className="card">
                <div className="cbody" style={{padding:"10px 12px 8px"}}>
                  <div className="sgrid">
                    <SC label="Recommended MOQ"    value={fmt(C.recMOQ,0)+" units"} sub={C.eligRows>=3?"top 3 anchor weighted":"full-pool weighted (fallback)"} color="c-yellow"/>
                    <SC label="Recipe Cost / Gram" value={"$"+fmt(C.cpg,4)}         sub="at 100% efficiency"  color="c-green"/>
                    <SC label="Recipe Cost / Unit" value={fmtC4(C.totCpU)}          sub="at 100% efficiency"  color="c-green"/>
                    <SC label="Min. MOQ Cost"      value={fmtC4(C.totMoqCost)}       sub="sum of all 1× MOQ"   color="c-blue"/>
                  </div>
                </div>
                <div className="inner-divider" style={{cursor:"pointer"}} onClick={()=>setIngMatrixOpen(o=>!o)}>
                  <div className="inner-divider-line"/>
                  <span className="inner-divider-label">Ingredient Matrix</span>
                  <span style={{fontSize:11,marginLeft:6,color:"var(--g400)",userSelect:"none"}}>{ingMatrixOpen?"▲":"▼"}</span>
                  <div className="inner-divider-line"/>
                </div>
                {ingMatrixOpen && <><div className="twrap">
                  <table style={{width:"100%"}}>
                    <thead>
                      <tr>
                        <th className="grp grp-dark tl" rowSpan={2} style={{position:"sticky",left:0,zIndex:5}}>Ingredient</th>
                        <th className="grp grp-vendor tip-th" colSpan={3} data-tip="User-entered purchasing inputs for each ingredient.">Vendor Inputs</th>
                        <th className="grp grp-recipe tip-th" colSpan={2} data-tip="Ingredient usage in the finished formula and resulting grams per finished unit.">Recipe</th>
                        <th className="grp grp-cost tip-th" colSpan={2} data-tip="Cost calculated from supplier pricing and recipe usage.">Cost</th>
                        <th className="grp grp-moq tip-th" colSpan={3} data-tip="MOQ and PI converted to grams and cost for comparison.">MOQ Reference</th>
                        <th className="grp grp-anchor tip-th" colSpan={3} data-tip="Metrics used to estimate recommended anchor MOQ.">Anchor Analysis</th>
                        <th className="grp grp-elig tip-th" rowSpan={2} data-tip="This column is tied to anchorEl via togAnch. Y includes the ingredient in anchor MOQ ranking and recommended MOQ calculations; N excludes it from that anchor analysis.">Anchr Elig</th>
                        <th className="grp grp-dark" rowSpan={2} style={{width:38}}></th>
                      </tr>
                      <tr>
                        <th className="sh-vendor tip-th" style={{width:106}} data-tip="Minimum order quantity from the vendor, entered in the selected unit.">MOQ</th>
                        <th className="sh-vendor tip-th" style={{width:106}} data-tip="Purchase increment or reorder increment added after MOQ, in the selected unit.">PI</th>
                        <th className="sh-vendor tip-th" style={{width:106}} data-tip="Vendor price per selected purchase unit.">Cost / Unit</th>
                        <th className="sh-recipe tip-th" style={{width:98}} data-tip="Percentage of the total recipe assigned to this ingredient.">Formula %</th>
                        <th className="sh-recipe tip-th" data-tip="Grams of this ingredient used in one unit.">g / Unit</th>
                        <th className="sh-cost tip-th" data-tip="Converted cost per gram for this ingredient.">Cost / g</th>
                        <th className="sh-cost tip-th" data-tip="Ingredient cost contribution to one finished unit.">Cost / Unit</th>
                        <th className="sh-moq tip-th" data-tip="Vendor MOQ converted into grams.">MOQ (g)</th>
                        <th className="sh-moq tip-th" data-tip="Vendor purchase increment converted into grams.">PI (g)</th>
                        <th className="sh-moq tip-th" data-tip="Total cost of buying one MOQ of this ingredient.">MOQ Cost ($)</th>
                        <th className="sh-anchor tip-th" data-tip="MOQ cost adjusted by anchor utilization percent.">Anchor Score</th>
                        <th className="sh-anchor tip-th" data-tip="Approx no. of finished units needed before MOQ becomes justified under anchor assumptions.">Units to Hit</th>
                        <th className="sh-anchor tip-th" data-tip="Relative priority rank among eligible ingredients based on anchor analysis.">Rank</th>
                      </tr>
                    </thead>
                    <tbody>
                      {C.ranked.map((r,i)=>(
                        <tr key={i}>
                          <td className="nc tdi" style={{background:"var(--yinput)",position:"sticky",left:0,zIndex:3}}>
                            <input type="text" className="ni" value={ings[i].name} onChange={e=>upd(i,"name",e.target.value)} placeholder="Ingredient name" style={{minWidth:200}}/>
                          </td>
                          <Combo num={ings[i].moq} onNum={v=>upd(i,"moq",v)} unit={ings[i].unit} onUnit={v=>upd(i,"unit",v)} units={ALL_UNITS} step="1" placeholder="e.g. 50"/>
                          <Combo num={ings[i].pi} onNum={v=>upd(i,"pi",v)} unit={ings[i].piUnit||ings[i].unit} onUnit={v=>upd(i,"piUnit",v)} units={[...new Set([ings[i].unit,...ALL_UNITS])]} placeholder="e.g. 5"/>
                          <Combo num={ings[i].costPerLb} onNum={v=>upd(i,"costPerLb",v)} unit={ings[i].costUnit||"lb"} onUnit={v=>upd(i,"costUnit",v)} units={ALL_UNITS} step="any" placeholder="e.g. 1.86" formatDisplay={n=>`$${parseFloat(n).toFixed(2)} /`}/>
                          <td className="tdi" style={{width:98}}>
                            <input type="text" inputMode="decimal" value={pctRaw[i]!==undefined?pctRaw[i]:(ings[i].pct?pctDisp(ings[i].pct)+"%":"")} onFocus={()=>{if(pctRaw[i]===undefined) setPctRaw(r=>({...r,[i]:ings[i].pct?pctDisp(ings[i].pct):""}));}} onChange={e=>{const v=e.target.value; setPctRaw(r=>({...r,[i]:v})); const n=parseFloat(v); if(!isNaN(n)) upd(i,"pct",n/100);}} onBlur={e=>{setPctRaw(r=>{const c={...r};delete c[i];return c;}); const n=parseFloat(e.target.value); upd(i,"pct",isNaN(n)?0:n/100);}} placeholder="e.g. 69.22" style={{width:98}}/>
                          </td>
                          <td className="tr">{fmt(r.gpU,3)} g</td>
                          <td className="tr">{fmt(r.lcg,5)}</td>
                          <td className="tr">{fmtC4(r.cpU)}</td>
                          <td className="tr">{fmt(r.moqG,1)} g</td>
                          <td className="tr">{r.piG>0?fmt(r.piG,2)+" g":"—"}</td>
                          <td className="tr">{fmtC(r.moqCost)}</td>
                          <td className="tr" style={{opacity:r.anchorEl==="Y"&&r.totalEl==="Y"?1:0.3}}>{r.anchorScore>0?fmtC(r.anchorScore):"—"}</td>
                          <td className="tr" style={{opacity:r.anchorEl==="Y"&&r.totalEl==="Y"?1:0.3}}>{r.uth>0?fmt(r.uth,1):"—"}</td>
                          <td className="tc"><RankBadge rank={r.rank}/></td>
                          <td className="tc"><button className={r.anchorEl==="Y"?"ty":"tn"} onClick={()=>togAnch(i,r.autoEl)}>{r.anchorEl}</button></td>
                          <td className="tc">
                            <button className="btn-del-row" onClick={()=>delRow(i)} title="Remove ingredient">
                              <TrashIcon size={13}/>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="nc">TOTALS</td><td colSpan={3}/>
                        <td className="tr" style={{color:pctOk?"var(--green)":"var(--red)"}}>{(C.pctSum*100).toFixed(2)}%</td>
                        <td className="tr">{fmt(toG(pf(sachetQty), sachetUnit),2)} g</td>
                        <td className="tr">{fmt(C.cpg,5)}</td><td className="tr">{fmtC4(C.totCpU)}</td>
                        <td/><td/><td className="tr">{fmtC(C.totMoqCost)}</td>
                        <td colSpan={5}/>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="addbar">
                  <button className="btn b-blue" onClick={addRow}>+ Add Ingredient</button>
                  <span className="addhint">Formula % as percentage (e.g. 69.22) · <strong style={{color:"var(--green)"}}>Totals Y</strong> = include in Rec MOQ · <strong style={{color:"var(--green)"}}>Anchr Elig Y</strong> = include in anchor MOQ ranking</span>
                </div>
                {!pctOk&&(
                  <div style={{padding:"10px 16px",background:"#FEF2F2",borderTop:"2px solid var(--red)",display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontWeight:700,color:"var(--red)",fontSize:12}}>
                      {C.pctSum<1
                        ?`Recipe does not sum to 100% (${((1-C.pctSum)*100).toFixed(4)}% short)`
                        :`Recipe does not sum to 100% (${((C.pctSum-1)*100).toFixed(4)}% over)`}
                    </span>
                  </div>
                )}</>}
              </div>

              <Div label="Section 3 — What-If Scenario Analysis"/>
              <div className="card">
                <div className="cbody" style={{padding:"10px 12px 8px"}}>
                  <div className="sgrid" style={{marginBottom:4}}>
                    <div className="scard" style={{background:"#FFFBEB",border:"1px solid #FCD34D"}}>
                      <div className="slabel">What-If Units</div>
                      <input type="number" value={whatIfUnits} onChange={e=>setWI(e.target.value)} placeholder={fmt(C.recMOQ,0)} style={{fontFamily:"var(--mono)",fontSize:15,fontWeight:700,color:"#111827",border:"none",background:"transparent",outline:"none",width:"100%",padding:"2px 0 0"}} className="sval"/>
                    </div>
                    {(()=>{const d=C.ppCpG-C.cpg;const pos=d>0;return(
                    <div className="scard">
                      <div className="slabel">Cost / Gram</div>
                      <div className="srow"><div className={`sval ${pos?"c-red":"c-green"}`}>${fmt(C.ppCpG,4)}</div>
                      <div className="ssub">at {fmt(C.ppGU*100,1)}% util · <span style={{color:pos?"var(--red)":"var(--green)",fontWeight:700}}>Δ {pos?"+":""}{fmt(d,4)}</span></div></div>
                    </div>)})()}
                    {(()=>{const d=C.ppCpU-C.totCpU;const pos=d>0;return(
                    <div className="scard">
                      <div className="slabel">Cost / Unit</div>
                      <div className="srow"><div className={`sval ${pos?"c-red":"c-green"}`}>{fmtC4(C.ppCpU)}</div>
                      <div className="ssub">at {fmt(C.ppGU*100,1)}% util · <span style={{color:pos?"var(--red)":"var(--green)",fontWeight:700}}>Δ {pos?"+":""}{fmt(d,4)}</span></div></div>
                    </div>)})()}
                    <div className="scard">
                      <div className="slabel">Purchased $</div>
                      <div className="srow"><div className="sval c-blue">{fmtC4(C.totPurD)}</div>
                      <div className="ssub">{fmt(C.totPurG,0)} g{C.palletG>0?` · ${palletDisplay(C.totPurG,C.palletG)}`:""}</div></div>
                    </div>
                  </div>
                </div>
                <div className="inner-divider" style={{cursor:"pointer"}} onClick={()=>setPurBreakOpen(o=>!o)}>
                  <div className="inner-divider-line"/>
                  <span className="inner-divider-label">Purchase Breakdown</span>
                  <span style={{fontSize:11,marginLeft:6,color:"var(--g400)",userSelect:"none"}}>{purBreakOpen?"▲":"▼"}</span>
                  <div className="inner-divider-line"/>
                </div>
                <div className="twrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="grp grp-dark tl" rowSpan={2} style={{position:"sticky",left:0,zIndex:5}}>Ingredient</th>
                        <th className="grp grp-dark tip-th" rowSpan={2} data-tip="Total grams of this ingredient required for one production run.">g Needed</th>
                        <th className="grp grp-pp-pur tip-th" colSpan={5} data-tip="How much you need to buy based on MOQ and purchase increments, and what it costs.">Purchase Analysis</th>
                        <th className="grp grp-pp-gram tip-th" colSpan={4} data-tip="How grams are split between what the recipe uses and what is left over after purchasing.">Grams Utilization</th>
                        <th className="grp grp-pp-dol tip-th" colSpan={4} data-tip="How spend is split between the recipe cost and leftover inventory cost.">$ Utilization</th>
                        <th className="grp grp-pp-pal tip-th" colSpan={3} data-tip="How pallets are allocated across used and leftover quantities.">Pallet Utilization</th>
                      </tr>
                      <tr>
                        <th className="sh-pp-pur tip-th" data-tip="Number of MOQ units required (always 1 — the baseline order)."># MOQ</th>
                        <th className="sh-pp-pur tip-th" data-tip="Number of purchase increments (PI) added on top of the MOQ to cover the recipe need."># PI</th>
                        <th className="sh-pp-pur tip-th" data-tip="Total quantity to buy — MOQ plus any additional purchase increments — in the ingredient's unit.">Buy Qty</th>
                        <th className="sh-pp-pur tip-th" data-tip="Total buy quantity converted to grams.">Buy Qty (g)</th>
                        <th className="sh-pp-pur tip-th" data-tip="Total cost of the purchase (Buy Qty × Cost per unit).">Purchased $</th>
                        <th className="sh-pp-gram tip-th" data-tip="Grams consumed by the recipe from the purchased quantity.">Used grams</th>
                        <th className="sh-pp-gram tip-th" data-tip="Grams remaining after the recipe is filled (Buy Qty g − Used grams).">Leftover grams</th>
                        <th className="sh-pp-gram tip-th" data-tip="Toggle whether leftover grams are counted toward utilization. Y = include, N = exclude.">Incl Lef g</th>
                        <th className="sh-pp-gram tip-th" data-tip="Percentage of purchased grams actually used by the recipe (or 100% if leftovers are excluded).">Grams Util %</th>
                        <th className="sh-pp-dol tip-th" data-tip="Dollar value of the grams consumed by the recipe.">Used $</th>
                        <th className="sh-pp-dol tip-th" data-tip="Dollar value of the grams left over after the recipe run.">Leftover $</th>
                        <th className="sh-pp-dol tip-th" data-tip="Toggle whether leftover dollar value is counted toward utilization. Y = include, N = exclude.">Incl Lef $</th>
                        <th className="sh-pp-dol tip-th" data-tip="Percentage of purchased spend attributed to the recipe (or 100% if leftovers are excluded).">$ Util %</th>
                        <th className="sh-pp-pal tip-th" data-tip="Number of pallets consumed by the recipe quantity.">Used plts</th>
                        <th className="sh-pp-pal tip-th" data-tip="Number of pallets occupied by leftover inventory.">Leftover plts</th>
                        <th className="sh-pp-pal tip-th" data-tip="Percentage of purchased pallets used by the recipe.">Pallet Util %</th>
                      </tr>
                    </thead>
                    {purBreakOpen && <tbody>
                      {C.ppRows.map((r,i)=>(
                        <tr key={i}>
                          <td className="nc">{r.name||<em style={{color:"#94A3B8"}}>unnamed</em>}</td>
                          <td className="tr">{fmt(r.reqG,2)} g</td>
                          <td className="tc">1</td><td className="tc">{r.npiW}</td>
                          <td className="tr">
                            <span className="buy-qty-val">{fmt(r.buyQty, r.buyQty<10?3:r.buyQty<100?2:1)}</span>
                            <span className="buy-qty-unit">{r.buyUnit}</span>
                          </td>
                          <td className="tr">{fmt(r.purG,2)} g</td>
                          <td className="tr">{fmtC(r.purD)}</td>
                          <td className="tr">{fmt(r.reqG,2)} g</td>
                          <td className="tr" style={{opacity:r.gramsEl==="N"?0.35:1}}>{fmt(r.lefG,2)} g</td>
                          <td className="tc"><button className={r.gramsEl==="Y"?"ty":"tn"} onClick={()=>togGrams(i)}>{r.gramsEl}</button></td>
                          <td className="tc"><UtilPct value={r.gramsEl==="N"?1:r.gutil}/></td>
                          <td className="tr">{fmtC(r.usedD)}</td>
                          <td className="tr" style={{opacity:r.dollarEl==="N"?0.35:1}}>{fmtC(r.lefD)}</td>
                          <td className="tc"><button className={r.dollarEl==="Y"?"ty":"tn"} onClick={()=>togDollar(i)}>{r.dollarEl}</button></td>
                          <td className="tc"><UtilPct value={r.dollarEl==="N"?1:r.dutil}/></td>
                          <td className="tr">{C.palletG>0?palletDisplay(r.reqG,C.palletG):"—"}</td>
                          <td className="tr">{C.palletG>0?palletDisplay(r.lefG,C.palletG):"—"}</td>
                          <td className="tc">{C.palletG>0?<UtilPct value={r.gutil}/>:"—"}</td>
                        </tr>
                      ))}
                    </tbody>}
                    <tfoot>
                      <tr>
                        <td className="nc">TOTALS</td>
                        <td className="tr">{fmt(C.totReqG,2)} g</td>
                        <td/><td/>
                        <td/>
                        <td className="tr">{fmt(C.totPurG,2)} g</td>
                        <td className="tr">{fmtC(C.totPurD)}</td>
                        <td className="tr">{fmt(C.totReqG,2)} g</td>
                        <td className="tr">{fmt(C.totLefG,2)} g</td>
                        <td/>
                        <td className="tc"><UtilPct value={C.ppGU}/></td>
                        <td className="tr">{fmtC(C.totUsedD)}</td>
                        <td className="tr">{fmtC(C.totLefD)}</td>
                        <td/>
                        <td className="tc"><UtilPct value={C.ppDU}/></td>
                        <td className="tr">{C.palletG>0?palletDisplay(C.totReqG,C.palletG):"—"}</td>
                        <td className="tr">{C.palletG>0?palletDisplay(C.totLefG,C.palletG):"—"}</td>
                        <td className="tc">{C.palletG>0?<UtilPct value={C.ppGU}/>:"—"}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div style={{height:12}}/>
              </div>

              <div style={{textAlign:"center",padding:"4px 0 8px",color:"#6B7280",fontSize:10,fontFamily:"var(--mono)"}}>
                Raw Material &amp; Purchasing Analysis Tool · {new Date().getFullYear()}
              </div>
            </div>
          </div>
        </>)}
        </div>

      </div>

      {toast&&<div className="toast">{toast}</div>}
      <AppDialog dialog={dialog}/>
      {showSpec && <SpecSheetModal
        key={specSheetInstanceKey}
        ings={ings}
        onClose={()=>setShowSpec(false)}
        initialState={{
          ...(specSheetState || {}),
          sp: {
            ...(specSheetState?.sp || {}),
            productName,
            productId,
            productCategory,
            approvalVersion: approvalVersion || specSheetState?.sp?.approvalVersion || specSheetState?.approvalVersion || "",

          },
        }}
        onStateChange={setSpecSheetState}
        onSave={doSave}
        analysisName={analysisName}
        onRename={setName}
        analysisId={currentId}
        currentUser={currentUser}
        scenarioData={{ productName, productId, productCategory }}
        onOpenHistory={currentId ? ()=>setShowHistory(true) : null}
      />}
      {showHistory && currentId && (
        <HistoryPanel
          analysisId={currentId}
          currentData={{sachetQty,sachetUnit,anchorUtil,whatIfUnits,palletQty,palletUnit,productName,productId,productCategory,ings,specSheetState,recipeApproved,approvedDate,recipeStatus,approvalVersion}}
          onClose={()=>setShowHistory(false)}
          onRestore={doRestoreFromHistory}
          showConfirm={showConfirm}
          showAlert={showAlert}
        />
      )}
    </>
  );
}
