import { useState, useMemo, useEffect, useCallback, useRef } from "react";

/* ─────────────────────────────────────────────────────────────────
   COMPUTATION HELPERS  (mirrors App.jsx exactly)
───────────────────────────────────────────────────────────────── */
const UNIT_TO_G = { lb: 453.592, g: 1, oz: 28.34952, gal: 3785.41, kg: 1000 };
const toG  = (v, u) => parseFloat(v || 0) * (UNIT_TO_G[u] || 1);
const pf   = (v)    => parseFloat(v) || 0;
const fmt  = (v, d = 2) => (v == null || isNaN(v)) ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtC = (v)    => (v == null || isNaN(v)) ? "—" : "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtC4= (v)    => (v == null || isNaN(v)) ? "—" : "$" + v.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

const piGrams    = (pi, piUnit, moqUnit) => {
  if (!pi || pf(pi) === 0) return 0;
  const u = (!piUnit || piUnit === moqUnit) ? moqUnit : piUnit;
  return toG(pf(pi), u);
};
const gramsToBuy = (needed, moqG, piG) => {
  if (piG === 0) return Math.max(needed, moqG);
  const n = moqG >= needed ? 0 : Math.ceil((needed - moqG) / piG);
  return moqG + n * piG;
};

function computeC(data) {
  const ings       = (data.ings || []).map(i => ({ costUnit: "lb", ...i }));
  const sachetQty  = data.sachetQty ?? data.sachetGrams ?? 0;
  const sachetUnit = data.sachetUnit || "g";
  const anchorUtil = data.anchorUtil != null ? data.anchorUtil : 95;
  const whatIfUnits= data.whatIfUnits ?? 0;
  const palletQty  = data.palletQty ?? 500;
  const palletUnit = data.palletUnit || "lb";

  const sg    = toG(pf(sachetQty), sachetUnit);
  const wi    = pf(whatIfUnits) || 0;
  const auDec = pf(anchorUtil) / 100;

  const rows = ings.map(ing => {
    const costU = ing.costUnit || "lb";
    const lcg   = pf(ing.costPerLb) / (UNIT_TO_G[costU] || 453.592);
    const gpU   = pf(ing.pct) * sg;
    const cpU   = gpU * lcg;
    const moqG  = toG(pf(ing.moq), ing.unit);
    const piG   = piGrams(ing.pi, ing.piUnit, ing.unit);
    const moqCost     = moqG * lcg;
    const anchorScore = moqCost * auDec;
    const uth         = gpU > 0 ? (moqG * auDec) / gpU : 0;
    const autoEl      = lcg > 0 ? "Y" : "N";
    const anchorEl    = ing.anchorOvr != null ? ing.anchorOvr : autoEl;
    const totalEl     = ing.totalOvr === "N" ? "N" : "Y";
    return { ...ing, lcg, gpU, cpU, moqG, piG, moqCost, anchorScore, uth, autoEl, anchorEl, totalEl };
  });

  const eligComp = rows
    .filter(r => r.totalEl === "Y" && r.anchorEl === "Y" && r.uth > 0 && r.cpU > 0)
    .map(r => r.uth * r.cpU);
  const ranked = rows.map(r => ({
    ...r,
    rank: r.totalEl === "Y" && r.anchorEl === "Y" && r.uth > 0 && r.cpU > 0
      ? 1 + eligComp.filter(s => s > r.uth * r.cpU).length
      : null,
  }));

  const eligRows = ranked.filter(r => r.totalEl === "Y" && r.anchorEl === "Y" && r.uth > 0 && r.cpU > 0);
  const moqPool  = eligRows.length >= 3 ? eligRows.filter(r => r.rank <= 3) : eligRows;
  const spON = moqPool.reduce((s, r) => s + r.uth * r.uth * r.cpU, 0);
  const spN  = moqPool.reduce((s, r) => s + r.uth * r.cpU, 0);
  const recMOQ = spN > 0 ? Math.ceil(spON / spN) : 0;

  const countedRows = ranked.filter(r => r.totalEl === "Y");
  const totCpU     = countedRows.reduce((s, r) => s + r.cpU, 0);
  const cpg        = sg > 0 ? totCpU / sg : 0;
  const planU      = wi || recMOQ;

  const ppRows = ranked.map(r => {
    const reqG  = r.gpU * planU;
    const purG  = gramsToBuy(reqG, r.moqG, r.piG);
    const lefG  = purG - reqG;
    const purD  = purG * r.lcg;
    const usedD = reqG * r.lcg;
    const lefD  = purD - usedD;
    return { ...r, reqG, purG, lefG, purD, usedD, lefD };
  });

  const cp = ppRows.filter(r => r.totalEl === "Y");
  const totPurG = cp.reduce((s, r) => s + r.purG, 0);
  const totReqG = cp.reduce((s, r) => s + r.reqG, 0);
  const totLefG = cp.reduce((s, r) => s + r.lefG, 0);
  const totPurD = cp.reduce((s, r) => s + r.purD, 0);
  const palletG = toG(pf(palletQty), palletUnit);

  return {
    recMOQ,
    totCpU,
    cpg,
    planU,
    ppCpU:  planU > 0 ? totPurD / planU : 0,
    ppCpG:  planU * sg > 0 ? totPurD / (planU * sg) : 0,
    totPurG, totReqG, totLefG, totPurD,
    palletsPurchased:  palletG > 0 ? totPurG / palletG : 0,
    palletsGoingOut:   palletG > 0 ? totReqG / palletG : 0,
    palletsLeftWithUs: palletG > 0 ? totLefG / palletG : 0,
  };
}

/* ─────────────────────────────────────────────────────────────────
   FIELD DEFINITIONS
───────────────────────────────────────────────────────────────── */
const STATIC_GROUPS = [
  {
    id: "identity", label: "Identity", color: "#93C5FD",
    fields: [
      { id: "analysisName",    label: "Analysis Name",   get: (a) => a.meta.name || "—" },
      { id: "productName",     label: "Product Name",    get: (a) => a.data.productName || "—" },
      { id: "productId",       label: "Product ID",      get: (a) => a.data.productId || "—" },
      { id: "productCategory", label: "Category",        get: (a) => a.data.productCategory || "—" },
    ],
  },
  {
    id: "status", label: "Status", color: "#86EFAC",
    fields: [
      { id: "recipeStatus",  label: "Status",        get: (a) => a.data.recipeStatus || "—" },
      { id: "approvedDate",  label: "Approved Date", get: (a) => a.data.approvedDate || "—" },
    ],
  },
  {
    id: "recipe", label: "Recipe & Cost", color: "#5EEAD4",
    fields: [
      { id: "costPerUnit", label: "Recipe Cost / Unit",  get: (a) => fmtC4(a.C.totCpU) },
      { id: "costPerGram", label: "Recipe Cost / Gram",  get: (a) => "$" + fmt(a.C.cpg, 4) },
      { id: "recMOQ",      label: "Rec. MOQ",     get: (a) => fmt(a.C.recMOQ, 0) + " units" },
    ],
  },
  {
    id: "whatif", label: "What-If", color: "#FDE68A",
    fields: [
      { id: "wiUnits", label: "What-If Units",  get: (a) => fmt(a.C.planU, 0) },
      { id: "wiCpU",   label: "WI Cost / Unit", get: (a) => fmtC4(a.C.ppCpU) },
      { id: "wiCpG",   label: "WI Cost / Gram", get: (a) => "$" + fmt(a.C.ppCpG, 4) },
    ],
  },
  {
    id: "pallets", label: "Pallets", color: "#FCA5A5",
    fields: [
      { id: "palletsPurchased",  label: "Pallets Purchased",    get: (a) => fmt(a.C.palletsPurchased, 3) },
      { id: "palletsGoingOut",   label: "Pallets Going Out",    get: (a) => fmt(a.C.palletsGoingOut, 3) },
      { id: "palletsLeftWithUs", label: "Pallets Left With Us", get: (a) => fmt(a.C.palletsLeftWithUs, 3) },
    ],
  },
];

const LS_KEY = "rb_prefs_v1";

function loadPrefs() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function savePrefs(prefs) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(prefs)); } catch {}
}

/* ─────────────────────────────────────────────────────────────────
   CSS
───────────────────────────────────────────────────────────────── */
const CSS = `
.rb-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  overflow: hidden;
  font-family: 'IBM Plex Sans', sans-serif;
  background: #EAEDF0;
}

/* ── TOPBAR ── */
.rb-topbar {
  height: 44px;
  background: #141C27;
  border-bottom: 1px solid rgba(255,255,255,.07);
  display: flex;
  align-items: center;
  padding: 0 16px;
  gap: 10px;
  flex-shrink: 0;
}
.rb-title {
  font-size: 13px;
  font-weight: 700;
  color: #F9FAFB;
  letter-spacing: .3px;
  display: flex;
  align-items: center;
  gap: 7px;
}
.rb-title-badge {
  font-size: 9px;
  font-weight: 800;
  color: #FCD34D;
  background: rgba(252,211,77,.12);
  border: 1px solid rgba(252,211,77,.25);
  border-radius: 3px;
  padding: 1px 5px;
  letter-spacing: .8px;
  text-transform: uppercase;
}
.rb-spacer { flex: 1; }
.rb-topbar-meta {
  font-size: 11px;
  color: #4B5563;
  font-family: 'IBM Plex Mono', monospace;
}
.rb-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 5px;
  border: none;
  font-family: 'IBM Plex Sans', sans-serif;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all .15s;
  white-space: nowrap;
}
.rb-btn-green { background: #15803D; color: #fff; }
.rb-btn-green:hover { background: #166534; }
.rb-btn-blue { background: #2563EB; color: #fff; }
.rb-btn-blue:hover { background: #1D4ED8; }
.rb-btn-ghost {
  background: rgba(255,255,255,.06);
  color: #9CA3AF;
  border: 1px solid rgba(255,255,255,.08);
}
.rb-btn-ghost:hover { background: rgba(255,255,255,.12); color: #E5E7EB; }
.rb-btn:disabled { opacity: .4; cursor: not-allowed; }

/* ── BODY ── */
.rb-body {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ── LEFT PANEL ── */
.rb-panel {
  width: 248px;
  flex-shrink: 0;
  background: #1A2333;
  border-right: 1px solid rgba(255,255,255,.06);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.rb-panel-hdr {
  padding: 11px 12px 8px;
  border-bottom: 1px solid rgba(255,255,255,.06);
  flex-shrink: 0;
}
.rb-panel-hdr-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 7px;
}
.rb-panel-hdr-title {
  font-size: 9px;
  font-weight: 800;
  color: #4B5563;
  text-transform: uppercase;
  letter-spacing: 1.1px;
}
.rb-panel-reset {
  background: transparent;
  border: none;
  color: #4B5563;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  font-family: 'IBM Plex Sans', sans-serif;
  padding: 1px 4px;
  border-radius: 3px;
  transition: all .12s;
}
.rb-panel-reset:hover { background: rgba(255,255,255,.07); color: #9CA3AF; }
.rb-search {
  width: 100%;
  background: rgba(255,255,255,.06);
  border: 1px solid rgba(255,255,255,.08);
  border-radius: 5px;
  color: #E5E7EB;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  padding: 5px 9px;
  outline: none;
  box-sizing: border-box;
}
.rb-search:focus { border-color: #FCD34D; }
.rb-search::placeholder { color: #374151; }

.rb-panel-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 6px 16px;
}
.rb-panel-list::-webkit-scrollbar { width: 3px; }
.rb-panel-list::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 2px; }

/* Group */
.rb-group { margin-bottom: 2px; }
.rb-group-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 6px 3px;
}
.rb-group-label {
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 1.1px;
}
.rb-group-btns { display: flex; gap: 3px; }
.rb-group-btn {
  background: transparent;
  border: none;
  color: #374151;
  font-size: 9px;
  font-weight: 700;
  cursor: pointer;
  padding: 1px 4px;
  border-radius: 3px;
  font-family: 'IBM Plex Sans', sans-serif;
  transition: all .1s;
  text-transform: uppercase;
  letter-spacing: .4px;
}
.rb-group-btn:hover { background: rgba(255,255,255,.07); color: #6B7280; }

/* Field row */
.rb-field-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 4px;
  cursor: pointer;
  transition: background .1s;
  border: 1px solid transparent;
  user-select: none;
}
.rb-field-row:hover { background: rgba(255,255,255,.05); }
.rb-field-row.drag-over {
  background: rgba(252,211,77,.08);
  border-color: rgba(252,211,77,.3);
}
.rb-drag-handle {
  color: #1F2937;
  font-size: 12px;
  cursor: grab;
  flex-shrink: 0;
  line-height: 1;
  transition: color .1s;
}
.rb-field-row:hover .rb-drag-handle { color: #374151; }
.rb-drag-handle:active { cursor: grabbing; }
.rb-check {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1.5px solid #1F2937;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all .12s;
  position: relative;
}
.rb-check.on::after {
  content: '';
  width: 7px;
  height: 4px;
  border-left: 1.5px solid #fff;
  border-bottom: 1.5px solid #fff;
  transform: rotate(-45deg) translate(0px, -1px);
  display: block;
}
.rb-field-label {
  font-size: 11.5px;
  color: #374151;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color .1s;
}
.rb-field-row:hover .rb-field-label,
.rb-field-row.on .rb-field-label { color: #9CA3AF; }
.rb-field-row.on-active .rb-field-label { color: #E5E7EB; font-weight: 500; }

.rb-ing-sep {
  padding: 8px 6px 3px;
  font-size: 9px;
  font-weight: 800;
  color: #374151;
  text-transform: uppercase;
  letter-spacing: 1.1px;
  border-top: 1px solid rgba(255,255,255,.05);
  margin-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

/* ── MAIN AREA ── */
.rb-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

/* Toolbar */
.rb-toolbar {
  height: 38px;
  background: #F1F3F5;
  border-bottom: 1px solid #DEE2E6;
  display: flex;
  align-items: center;
  padding: 0 14px;
  gap: 10px;
  flex-shrink: 0;
}
.rb-toolbar-stat {
  font-size: 11px;
  color: #6B7280;
  font-family: 'IBM Plex Mono', monospace;
  white-space: nowrap;
}
.rb-toolbar-stat b { color: #111827; }
.rb-divider-v { width: 1px; height: 16px; background: #DEE2E6; flex-shrink: 0; }
.rb-filter {
  background: #fff;
  border: 1px solid #DEE2E6;
  border-radius: 5px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  color: #111827;
  padding: 4px 9px;
  outline: none;
  width: 220px;
}
.rb-filter:focus { border-color: #2563EB; box-shadow: 0 0 0 2px rgba(37,99,235,.1); }
.rb-filter::placeholder { color: #9CA3AF; }
.rb-clear {
  background: transparent;
  border: 1px solid #DEE2E6;
  border-radius: 4px;
  color: #9CA3AF;
  font-size: 10px;
  font-weight: 600;
  padding: 3px 7px;
  cursor: pointer;
  font-family: 'IBM Plex Sans', sans-serif;
  transition: all .1s;
}
.rb-clear:hover { background: #F1F3F5; color: #6B7280; }
.rb-toolbar-hint {
  font-size: 10px;
  color: #9CA3AF;
  white-space: nowrap;
}

/* ── TABLE ── */
.rb-table-wrap {
  flex: 1;
  overflow: auto;
  background: #fff;
  position: relative;
}
.rb-table-wrap::-webkit-scrollbar { width: 7px; height: 7px; }
.rb-table-wrap::-webkit-scrollbar-track { background: #F1F3F5; }
.rb-table-wrap::-webkit-scrollbar-thumb { background: #CED4DA; border-radius: 4px; }
.rb-table-wrap::-webkit-scrollbar-corner { background: #F1F3F5; }

.rb-table {
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12px;
  width: max-content;
  min-width: 100%;
}

/* Group header row */
.rb-th-grp {
  position: sticky;
  top: 0;
  z-index: 3;
  background: #0D1520;
  color: #E5E7EB;
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 1.1px;
  padding: 5px 10px;
  text-align: center;
  border-right: 1px solid rgba(255,255,255,.05);
  white-space: nowrap;
}
.rb-th-grp.sticky-col {
  left: 0;
  z-index: 5;
  text-align: left;
}

/* Sub-header */
.rb-th {
  position: sticky;
  top: 27px;
  z-index: 3;
  background: #1A2333;
  color: #94A3B8;
  font-size: 10px;
  font-weight: 600;
  padding: 6px 10px;
  text-align: left;
  border-bottom: 1px solid rgba(255,255,255,.05);
  border-right: 1px solid rgba(255,255,255,.04);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background .1s, color .1s;
  font-family: 'IBM Plex Sans', sans-serif;
}
.rb-th:hover { background: #243044; color: #E5E7EB; }
.rb-th.sticky-col {
  left: 0;
  z-index: 5;
  box-shadow: 3px 0 8px rgba(0,0,0,.25);
}
.rb-th .sort-icon { margin-left: 4px; font-size: 8px; opacity: .6; }

/* Data cells */
.rb-td {
  padding: 7px 10px;
  border-bottom: 1px solid #F1F3F5;
  border-right: 1px solid #F1F3F5;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11.5px;
  color: #1E293B;
  white-space: nowrap;
  background: #fff;
  vertical-align: middle;
  transition: background .08s;
}
.rb-td.sticky-col {
  position: sticky;
  left: 0;
  z-index: 2;
  background: #fff;
  font-family: 'IBM Plex Sans', sans-serif;
  font-size: 12.5px;
  font-weight: 600;
  color: #111827;
  box-shadow: 3px 0 8px rgba(0,0,0,.06);
}
.rb-tr:nth-child(even) .rb-td { background: #F8FAFC; }
.rb-tr:nth-child(even) .rb-td.sticky-col { background: #F8FAFC; }
.rb-tr:hover .rb-td { background: #EFF6FF !important; }
.rb-tr:hover .rb-td.sticky-col { background: #EFF6FF !important; }

/* Status pills */
.status-approved {
  display: inline-flex; align-items: center; gap: 4px;
  color: #15803D; font-weight: 700; font-family: 'IBM Plex Sans', sans-serif;
  font-size: 11px;
}
.status-testing {
  display: inline-flex; align-items: center; gap: 4px;
  color: #D97706; font-weight: 700; font-family: 'IBM Plex Sans', sans-serif;
  font-size: 11px;
}
.status-rejected {
  display: inline-flex; align-items: center; gap: 4px;
  color: #DC2626; font-weight: 700; font-family: 'IBM Plex Sans', sans-serif;
  font-size: 11px;
}
.rb-ing-empty { color: #E2E8F0; }

/* Empty states */
.rb-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 10px;
  color: #6B7280;
  font-size: 13px;
}
.rb-empty-icon { font-size: 32px; }

/* ── FILTER BAR ── */
.rb-filterbar {
  background: #F8FAFC;
  border-bottom: 1px solid #DEE2E6;
  padding: 7px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
}
.rb-filterbar-label {
  font-size: 10px;
  font-weight: 700;
  color: #6B7280;
  text-transform: uppercase;
  letter-spacing: .7px;
  white-space: nowrap;
  flex-shrink: 0;
}
.rb-filter-group {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
.rb-filter-group-label {
  font-size: 10px;
  font-weight: 600;
  color: #9CA3AF;
  white-space: nowrap;
}
.rb-filter-input {
  background: #fff;
  border: 1px solid #DEE2E6;
  border-radius: 5px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  color: #111827;
  padding: 3px 8px;
  outline: none;
  height: 26px;
}
.rb-filter-input:focus { border-color: #2563EB; box-shadow: 0 0 0 2px rgba(37,99,235,.1); }
.rb-filter-input::placeholder { color: #9CA3AF; }
.rb-filter-select {
  background: #fff;
  border: 1px solid #DEE2E6;
  border-radius: 5px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  color: #111827;
  padding: 3px 8px;
  outline: none;
  height: 26px;
  cursor: pointer;
  max-width: 180px;
}
.rb-filter-select:focus { border-color: #2563EB; }
.rb-filter-divider { width: 1px; height: 18px; background: #DEE2E6; flex-shrink: 0; }
.rb-filter-active-badge {
  font-size: 9px;
  font-weight: 800;
  color: #fff;
  background: #2563EB;
  border-radius: 10px;
  padding: 1px 6px;
  letter-spacing: .3px;
}
.rb-filter-clear-all {
  background: transparent;
  border: 1px solid #DEE2E6;
  border-radius: 4px;
  color: #9CA3AF;
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  cursor: pointer;
  font-family: 'IBM Plex Sans', sans-serif;
  transition: all .1s;
  white-space: nowrap;
}
.rb-filter-clear-all:hover { background: #FEF2F2; color: #DC2626; border-color: #FECACA; }

/* ── Multiselect dropdown ── */
.rb-ms-wrap {
  position: relative;
  flex-shrink: 0;
}
.rb-ms-trigger {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  background: #fff;
  border: 1px solid #DEE2E6;
  border-radius: 5px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  color: #111827;
  cursor: pointer;
  outline: none;
  min-width: 130px;
  max-width: 200px;
  transition: border-color .1s;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rb-ms-trigger.active { border-color: #2563EB; box-shadow: 0 0 0 2px rgba(37,99,235,.1); }
.rb-ms-trigger .rb-ms-caret { margin-left: auto; flex-shrink: 0; font-size: 8px; color: #9CA3AF; }
.rb-ms-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 200;
  background: #fff;
  border: 1px solid #DEE2E6;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0,0,0,.12);
  min-width: 180px;
  max-width: 260px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px 0;
}
.rb-ms-dropdown::-webkit-scrollbar { width: 4px; }
.rb-ms-dropdown::-webkit-scrollbar-thumb { background: #DEE2E6; border-radius: 2px; }
.rb-ms-item {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 11px;
  color: #111827;
  cursor: pointer;
  transition: background .08s;
  white-space: nowrap;
}
.rb-ms-item:hover { background: #F1F5F9; }
.rb-ms-item.checked { color: #1D4ED8; }
.rb-ms-checkbox {
  width: 13px;
  height: 13px;
  border-radius: 3px;
  border: 1.5px solid #D1D5DB;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  transition: all .1s;
}
.rb-ms-item.checked .rb-ms-checkbox {
  background: #2563EB;
  border-color: #2563EB;
}
.rb-ms-checkbox-check {
  width: 7px;
  height: 4px;
  border-left: 1.5px solid #fff;
  border-bottom: 1.5px solid #fff;
  transform: rotate(-45deg) translate(0, -1px);
  display: none;
}
.rb-ms-item.checked .rb-ms-checkbox-check { display: block; }
.rb-ms-badge {
  font-size: 9px;
  font-weight: 800;
  color: #fff;
  background: #2563EB;
  border-radius: 8px;
  padding: 1px 5px;
  margin-left: 3px;
  flex-shrink: 0;
}
`;


/* ─────────────────────────────────────────────────────────────────
   STATUS CELL
───────────────────────────────────────────────────────────────── */
function StatusCell({ value }) {
  if (value === "Approved") return <span className="status-approved">Approved</span>;
  if (value === "Testing")  return <span className="status-testing">Testing</span>;
  if (value === "Rejected") return <span className="status-rejected">Rejected</span>;
  return <span style={{ color: "#9CA3AF" }}>—</span>;
}

/* ─────────────────────────────────────────────────────────────────
   MULTISELECT DROPDOWN
───────────────────────────────────────────────────────────────── */
function MultiSelect({ options, selected, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const toggle = (val) => {
    const next = new Set(selected);
    next.has(val) ? next.delete(val) : next.add(val);
    onChange(next);
  };

  const label = selected.size === 0
    ? placeholder
    : selected.size === 1
      ? Array.from(selected)[0]
      : `${selected.size} selected`;

  return (
    <div className="rb-ms-wrap" ref={wrapRef}>
      <button
        className={`rb-ms-trigger${open ? " active" : ""}`}
        onClick={() => setOpen(o => !o)}
        type="button"
        title={selected.size > 0 ? Array.from(selected).join(", ") : placeholder}
      >
        <span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",textAlign:"left"}}>{label}</span>
        {selected.size > 0 && <span className="rb-ms-badge">{selected.size}</span>}
        <span className="rb-ms-caret">▼</span>
      </button>
      {open && (
        <div className="rb-ms-dropdown">
          {options.map(opt => {
            const checked = selected.has(opt);
            return (
              <div
                key={opt}
                className={`rb-ms-item${checked ? " checked" : ""}`}
                onMouseDown={e => { e.preventDefault(); toggle(opt); }}
              >
                <div className="rb-ms-checkbox">
                  <div className="rb-ms-checkbox-check"/>
                </div>
                {opt}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
   FIELD ROW
───────────────────────────────────────────────────────────────── */
function FieldRow({ field, active, color, onToggle, onDragStart, onDragOver, onDrop, isDragOver }) {
  return (
    <div
      className={`rb-field-row${isDragOver ? " drag-over" : ""}${active ? " on-active" : ""}`}
      onClick={() => onToggle(field.id)}
      draggable
      onDragStart={e => { e.dataTransfer.effectAllowed = "move"; onDragStart(field.id); }}
      onDragOver={e => { e.preventDefault(); onDragOver(field.id); }}
      onDrop={e => { e.preventDefault(); onDrop(field.id); }}
    >
      <span className="rb-drag-handle">⠿</span>
      <div
        className={`rb-check${active ? " on" : ""}`}
        style={active ? { background: color, borderColor: color } : {}}
      />
      <span className="rb-field-label">{field.label}</span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
   REPORT BUILDER
   Props:
     saved  — array of analysis metadata from App.jsx state
     fullData — Map<id, data> of loaded full data objects (may be partial)
     onLoadFull — callback(id) to trigger loading a full analysis data object
───────────────────────────────────────────────────────────────── */
export default function ReportBuilder({ saved = [], fullData = new Map(), onLoadFull, onClose }) {
  /* ── Build enriched analysis list from saved + fullData ── */
  const analyses = useMemo(() => {
    return saved
      .filter(a => !a.isDraft)
      .map(meta => {
        const data = fullData.get(meta.id) || meta.data || {};
        const C    = computeC(data);
        return { meta, data, C };
      });
  }, [saved, fullData]);

  /* ── Unique ingredient names across all analyses ── */
  const allIngNames = useMemo(() => {
    const set = new Set();
    analyses.forEach(a => {
      (a.data.ings || []).forEach(ing => {
        if (ing.name?.trim()) set.add(ing.name.trim());
      });
    });
    return Array.from(set).sort();
  }, [analyses]);

  /* ── Unique product categories ── */
  const allCategories = useMemo(() => {
    const set = new Set();
    analyses.forEach(a => {
      const cat = a.data.productCategory?.trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [analyses]);

  /* ── Build all field definitions ── */
  const allStaticFields = useMemo(() =>
    STATIC_GROUPS.flatMap(g =>
      g.fields.map(f => ({ ...f, groupId: g.id, groupLabel: g.label, groupColor: g.color }))
    ), []);

  const allIngFields = useMemo(() =>
    allIngNames.map(name => ({
      id:         `ing__${name}`,
      label:      name,
      groupId:    "ingredients",
      groupLabel: "Ingredients",
      groupColor: "#DDD6FE",
      isIng:      true,
      ingName:    name,
      get: (a) => {
        const ing = (a.data.ings || []).find(i => i.name?.trim() === name);
        if (!ing) return null;
        const pct = parseFloat(ing.pct);
        return isNaN(pct) ? null : (pct * 100).toFixed(4) + "%";
      },
    })), [allIngNames]);

  const allFields     = useMemo(() => [...allStaticFields, ...allIngFields], [allStaticFields, allIngFields]);
  const fieldMap      = useMemo(() => Object.fromEntries(allFields.map(f => [f.id, f])), [allFields]);
  const defaultFieldIds = useMemo(() => allStaticFields.map(f => f.id), [allStaticFields]);

  /* ── Prefs: visible fields + order + filter ── */
  const [initialized, setInitialized] = useState(false);
  const [visibleIds,  setVisibleIds]  = useState(() => new Set(defaultFieldIds));
  const [fieldOrder,  setFieldOrder]  = useState(() => defaultFieldIds);
  const [rowFilter,   setRowFilter]   = useState("");
  const [fieldSearch, setFieldSearch] = useState("");
  const [showPanel,   setShowPanel]   = useState(true);
  const [sortCol,     setSortCol]     = useState(null);
  const [sortDir,     setSortDir]     = useState("asc");
  const [dragOverId,  setDragOverId]  = useState(null);
  const [dateFrom,    setDateFrom]    = useState("");
  const [dateTo,      setDateTo]      = useState("");
  const [catFilter,   setCatFilter]   = useState(new Set());
  const [ingFilter,   setIngFilter]   = useState(new Set());
  const dragId = useRef(null);

  /* Load prefs from localStorage once on mount */
  useEffect(() => {
    const prefs = loadPrefs();
    if (prefs) {
      if (prefs.visibleIds) setVisibleIds(new Set(prefs.visibleIds));
      if (prefs.fieldOrder) setFieldOrder(prefs.fieldOrder);
      if (prefs.rowFilter)  setRowFilter(prefs.rowFilter);
    }
    setInitialized(true);
  }, []);

  /* Sync ingredient fields into fieldOrder when analyses load */
  useEffect(() => {
    if (!initialized) return;
    setFieldOrder(prev => {
      const existing = new Set(prev);
      const newIngs  = allIngNames
        .map(n => `ing__${n}`)
        .filter(id => !existing.has(id));
      return newIngs.length ? [...prev, ...newIngs] : prev;
    });
  }, [allIngNames, initialized]);

  /* Persist prefs */
  useEffect(() => {
    if (!initialized) return;
    savePrefs({
      visibleIds: Array.from(visibleIds),
      fieldOrder,
      rowFilter,
    });
  }, [visibleIds, fieldOrder, rowFilter, initialized]);

  /* ── Ordered visible columns ── */
  const orderedVisible = useMemo(() => {
    const seen = new Set();
    return fieldOrder
      .filter(id => {
        if (seen.has(id)) return false;
        seen.add(id);
        return !!fieldMap[id] && visibleIds.has(id);
      })
      .map(id => fieldMap[id]);
  }, [fieldOrder, fieldMap, visibleIds]);

  /* ── Group spans for header ── */
  const groupSpans = useMemo(() => {
    const spans = [];
    let last = null, count = 0;
    orderedVisible.forEach((f, i) => {
      if (f.groupId !== last) {
        if (last !== null) spans.push({ groupId: last, count, label: orderedVisible[i - 1]?.groupLabel, color: orderedVisible[i - 1]?.groupColor });
        last = f.groupId; count = 1;
      } else count++;
    });
    if (last !== null) spans.push({ groupId: last, count, label: orderedVisible[orderedVisible.length - 1]?.groupLabel, color: orderedVisible[orderedVisible.length - 1]?.groupColor });
    return spans;
  }, [orderedVisible]);

  /* ── Row data ── */
  const rows = useMemo(() => {
    let data = analyses.map(a => ({
      id:    a.meta.id,
      name:  a.meta.name,
      _date: a.data.approvedDate || "",
      _cat:  (a.data.productCategory || "").trim().toLowerCase(),
      _ings: (a.data.ings || []).map(i => i.name?.trim().toLowerCase()).filter(Boolean),
      cells: orderedVisible.map(f => ({
        fieldId: f.id,
        raw:     f.get ? f.get(a) : null,
        isIng:   !!f.isIng,
        isStatus: f.id === "recipeStatus",
      })),
    }));

    // text row filter
    if (rowFilter.trim()) {
      const q = rowFilter.toLowerCase();
      data = data.filter(row =>
        row.name?.toLowerCase().includes(q) ||
        row.cells.some(c => String(c.raw ?? "").toLowerCase().includes(q))
      );
    }

    // date range filter
    if (dateFrom) data = data.filter(row => row._date >= dateFrom);
    if (dateTo)   data = data.filter(row => row._date && row._date <= dateTo);

    // category filter
    if (catFilter.size > 0) data = data.filter(row => catFilter.has(row._cat) || [...catFilter].some(c => c.toLowerCase() === row._cat));

    // ingredient filter
    if (ingFilter.size > 0) data = data.filter(row => [...ingFilter].some(f => row._ings.includes(f.toLowerCase())));

    if (sortCol !== null) {
      data.sort((ra, rb) => {
        const va = String(ra.cells.find(c => c.fieldId === sortCol)?.raw ?? "");
        const vb = String(rb.cells.find(c => c.fieldId === sortCol)?.raw ?? "");
        const na = parseFloat(va.replace(/[^0-9.-]/g, ""));
        const nb = parseFloat(vb.replace(/[^0-9.-]/g, ""));
        if (!isNaN(na) && !isNaN(nb)) return sortDir === "asc" ? na - nb : nb - na;
        return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }
    return data;
  }, [analyses, orderedVisible, rowFilter, dateFrom, dateTo, catFilter, ingFilter, sortCol, sortDir]);

  /* ── Handlers ── */
  const toggleField = useCallback((id) => {
    setVisibleIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const toggleGroup = useCallback((groupId, on) => {
    const ids = groupId === "ingredients"
      ? allIngNames.map(n => `ing__${n}`)
      : (STATIC_GROUPS.find(g => g.id === groupId)?.fields || []).map(f => f.id);
    setVisibleIds(prev => {
      const next = new Set(prev);
      ids.forEach(id => on ? next.add(id) : next.delete(id));
      return next;
    });
  }, [allIngNames]);

  const resetPrefs = useCallback(() => {
    setVisibleIds(new Set(defaultFieldIds));
    setFieldOrder(defaultFieldIds);
    setRowFilter("");
    setSortCol(null);
  }, [defaultFieldIds]);

  const handleSort = useCallback((fieldId) => {
    if (sortCol === fieldId) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(fieldId); setSortDir("asc"); }
  }, [sortCol]);

  const handleDragStart = useCallback((id) => { dragId.current = id; }, []);
  const handleDragOver  = useCallback((id) => { if (id !== dragId.current) setDragOverId(id); }, []);
  const handleDrop      = useCallback((targetId) => {
    const from = dragId.current;
    if (!from || from === targetId) { dragId.current = null; setDragOverId(null); return; }
    setFieldOrder(prev => {
      const arr = [...prev];
      const fi  = arr.indexOf(from);
      const ti  = arr.indexOf(targetId);
      if (fi < 0 || ti < 0) return prev;
      arr.splice(fi, 1);
      arr.splice(ti, 0, from);
      return arr;
    });
    dragId.current = null; setDragOverId(null);
  }, []);

  const exportCSV = useCallback(() => {
    const headers = orderedVisible.map(f => `"${f.label}"`).join(",");
    const csvRows = rows.map(row =>
      row.cells.map(c => `"${String(c.raw ?? "").replace(/"/g, '""')}"`).join(",")
    );
    const csv  = [headers, ...csvRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = "analytics_report.csv"; a.click();
    URL.revokeObjectURL(url);
  }, [orderedVisible, rows]);

  /* ── Filtered panel field list ── */
  const panelGroups = useMemo(() => {
    const q = fieldSearch.toLowerCase();
    return STATIC_GROUPS
      .map(g => ({ ...g, fields: g.fields.filter(f => !q || f.label.toLowerCase().includes(q)) }))
      .filter(g => g.fields.length > 0);
  }, [fieldSearch]);

  const panelIngs = useMemo(() => {
    const q = fieldSearch.toLowerCase();
    return allIngNames.filter(n => !q || n.toLowerCase().includes(q));
  }, [fieldSearch, allIngNames]);

  const activeFilterCount = (dateFrom?1:0)+(dateTo?1:0)+catFilter.size+ingFilter.size;

  /* ── Render ── */
  return (
    <>
      <style>{CSS}</style>
      <div className="rb-wrap">

        {/* TOP BAR */}
        <div className="rb-topbar">
          <div className="rb-title">
            <span>Analytics Dashboard</span>
          </div>
          <div className="rb-spacer" />
          <span className="rb-topbar-meta">
            {analyses.length} analyses · {orderedVisible.length} columns
          </span>
          <button
            className="rb-btn rb-btn-ghost"
            onClick={() => setShowPanel(v => !v)}
            title={showPanel ? "Hide filters" : "Show filters"}
          >
            {showPanel ? "Hide Filters" : "Show Filters"}
          </button>
          <button
            className="rb-btn rb-btn-green"
            onClick={exportCSV}
            disabled={rows.length === 0 || orderedVisible.length === 0}
          >
            ⬇ Export CSV
          </button>
          {onClose && (
            <button className="rb-btn rb-btn-blue" onClick={onClose}>Close</button>
          )}
        </div>

        <div className="rb-body">

          {/* ── LEFT PANEL ── */}
          {showPanel && <div className="rb-panel">
            <div className="rb-panel-hdr">
              <div className="rb-panel-hdr-row">
                <span className="rb-panel-hdr-title">Columns</span>
                <button className="rb-panel-reset" onClick={resetPrefs}>Reset</button>
              </div>
              <input
                className="rb-search"
                type="text"
                placeholder="Search fields…"
                value={fieldSearch}
                onChange={e => setFieldSearch(e.target.value)}
              />
            </div>

            <div className="rb-panel-list">
              {/* Static groups */}
              {panelGroups.map(g => (
                <div key={g.id} className="rb-group">
                  <div className="rb-group-hdr">
                    <span className="rb-group-label" style={{ color: g.color }}>{g.label}</span>
                    <div className="rb-group-btns">
                      <button className="rb-group-btn" onClick={() => toggleGroup(g.id, true)}>All</button>
                      <button className="rb-group-btn" onClick={() => toggleGroup(g.id, false)}>None</button>
                    </div>
                  </div>
                  {g.fields.map(f => (
                    <FieldRow
                      key={f.id}
                      field={f}
                      active={visibleIds.has(f.id)}
                      color={g.color}
                      onToggle={toggleField}
                      onDragStart={handleDragStart}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      isDragOver={dragOverId === f.id}
                    />
                  ))}
                </div>
              ))}

              {/* Ingredient fields */}
              {panelIngs.length > 0 && (
                <div className="rb-group">
                  <div className="rb-ing-sep">
                    <span style={{ color: "#DDD6FE" }}>Ingredients</span>
                    <div className="rb-group-btns">
                      <button className="rb-group-btn" onClick={() => toggleGroup("ingredients", true)}>All</button>
                      <button className="rb-group-btn" onClick={() => toggleGroup("ingredients", false)}>None</button>
                    </div>
                  </div>
                  {panelIngs.map(name => {
                    const id = `ing__${name}`;
                    return (
                      <FieldRow
                        key={id}
                        field={{ id, label: name }}
                        active={visibleIds.has(id)}
                        color="#DDD6FE"
                        onToggle={toggleField}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        isDragOver={dragOverId === id}
                      />
                    );
                  })}
                </div>
              )}

              {panelGroups.length === 0 && panelIngs.length === 0 && (
                <div style={{ padding: "20px 10px", color: "#374151", fontSize: 11, textAlign: "center" }}>
                  No fields match
                </div>
              )}
            </div>
          </div>}

          {/* ── MAIN TABLE AREA ── */}
          <div className="rb-main">

            {/* Toolbar */}
            <div className="rb-toolbar">
              <span className="rb-toolbar-stat">
                <b>{rows.length}</b> rows · <b>{orderedVisible.length}</b> cols
              </span>
              <div className="rb-divider-v" />
              <input
                className="rb-filter"
                type="text"
                placeholder="Filter rows…"
                value={rowFilter}
                onChange={e => setRowFilter(e.target.value)}
              />
              {rowFilter && (
                <button className="rb-clear" onClick={() => setRowFilter("")}>✕ Clear</button>
              )}
              <div style={{ flex: 1 }} />
              <span className="rb-toolbar-hint">
                Click header to sort · Drag fields to reorder
              </span>
            </div>

            {/* Filter Bar */}
            <div className="rb-filterbar">
              <span className="rb-filterbar-label">Filters</span>
              {activeFilterCount > 0 && (
                <span className="rb-filter-active-badge">{activeFilterCount} active</span>
              )}

              <div className="rb-filter-divider" />

              {/* Approved Date Range */}
              <div className="rb-filter-group">
                <span className="rb-filter-group-label">Approved Date</span>
                <input
                  type="date"
                  className="rb-filter-input"
                  value={dateFrom}
                  onChange={e => setDateFrom(e.target.value)}
                  title="From date"
                  style={{ width: 130 }}
                />
                <span style={{ fontSize: 10, color: "#9CA3AF" }}>to</span>
                <input
                  type="date"
                  className="rb-filter-input"
                  value={dateTo}
                  onChange={e => setDateTo(e.target.value)}
                  title="To date"
                  style={{ width: 130 }}
                />
              </div>

              <div className="rb-filter-divider" />

              {/* Product Category */}
              <div className="rb-filter-group">
                <span className="rb-filter-group-label">Category</span>
                <MultiSelect
                  options={allCategories}
                  selected={catFilter}
                  onChange={setCatFilter}
                  placeholder="All categories"
                />
              </div>

              <div className="rb-filter-divider" />

              {/* Ingredient */}
              <div className="rb-filter-group">
                <span className="rb-filter-group-label">Ingredient</span>
                <MultiSelect
                  options={allIngNames}
                  selected={ingFilter}
                  onChange={setIngFilter}
                  placeholder="All ingredients"
                />
              </div>

              {activeFilterCount > 0 && (
                <>
                  <div className="rb-filter-divider" />
                  <button
                    className="rb-filter-clear-all"
                    onClick={() => { setDateFrom(""); setDateTo(""); setCatFilter(new Set()); setIngFilter(new Set()); }}
                  >
                    ✕ Clear all
                  </button>
                </>
              )}
            </div>

            {/* Table */}
            <div className="rb-table-wrap">
              {analyses.length === 0 ? (
                <div className="rb-empty">
                  <div>No saved analyses found.</div>
                  <div style={{ fontSize: 11, color: "#9CA3AF" }}>Save an analysis in Recipe Book to see it here.</div>
                </div>
              ) : orderedVisible.length === 0 ? (
                <div className="rb-empty">
                  <div>Select at least one column from the panel.</div>
                </div>
              ) : rows.length === 0 ? (
                <div className="rb-empty">
                  <div>No rows match "<b>{rowFilter}</b>"</div>
                  <button className="rb-clear" style={{ marginTop: 4 }} onClick={() => setRowFilter("")}>Clear filter</button>
                </div>
              ) : (
                <table className="rb-table">
                  <thead>
                    {/* Group row */}
                    <tr>
                      {groupSpans.map((span, i) => (
                        <th
                          key={i}
                          className={`rb-th-grp${i === 0 ? " sticky-col" : ""}`}
                          colSpan={span.count}
                          style={{ color: span.color || "#6B7280" }}
                        >
                          {span.label}
                        </th>
                      ))}
                    </tr>
                    {/* Sub-header */}
                    <tr>
                      {orderedVisible.map((f, ci) => (
                        <th
                          key={f.id}
                          className={`rb-th${ci === 0 ? " sticky-col" : ""}`}
                          onClick={() => handleSort(f.id)}
                        >
                          {f.label}
                          {sortCol === f.id && (
                            <span className="sort-icon">{sortDir === "asc" ? "▲" : "▼"}</span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => (
                      <tr key={row.id} className="rb-tr">
                        {row.cells.map((cell, ci) => (
                          <td
                            key={ci}
                            className={`rb-td${ci === 0 ? " sticky-col" : ""}`}
                          >
                            {cell.isStatus
                              ? <StatusCell value={cell.raw} />
                              : cell.isIng && cell.raw === null
                              ? <span className="rb-ing-empty">—</span>
                              : (cell.raw ?? "—")
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}