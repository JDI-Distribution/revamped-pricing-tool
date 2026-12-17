"use strict";
const express = require("express");
const catalyst = require("zcatalyst-sdk-node");
const zlib = require("zlib");
const { searchRecipeBook } = require("./recipeBook");
const { BULK_PRODUCT_PREFIX } = require("./bulkCatalog");
const {catalystUserIsAdmin} = require("./userRoles");

const {readQuotePage,sendReadError}=require("./quoteReads");
const {readCrmDeal}=require("./crmDealAssociation");
const {normalizeInternal,approvalPatch,approvalView}=require("./crmApproval");

const app = express();
const recipientJson=express.json({limit:'512kb'}),pricingJson=express.json({limit:'15mb'}),pricingUrlEncoded=express.urlencoded({extended:true,limit:'15mb'});
const isRecipientRequest=req=>req.path.startsWith('/requirements/response/');
app.use((req,res,next)=>(isRecipientRequest(req)?recipientJson:pricingJson)(req,res,next));
app.use((req,res,next)=>isRecipientRequest(req)?next():pricingUrlEncoded(req,res,next));
app.use((error,req,res,next)=>isRecipientRequest(req)?res.status(error.status||400).json({error:'The submitted input data is invalid or too large.'}):next(error));

const PACKAGING_COST_TABLE = "Packaging_Cost_Database";
const PACKAGING_AUDIT_TABLE = "Packaging_Cost_Audit";
const QUOTE_DATA_PREFIX = "jdi:gzip:v1:";
const QUOTE_DATA_SAFE_LIMIT = 9500;
const JDI_EMAIL_DOMAIN = "@jdidistribution.com";
const APP_ACCESS_EMAILS = String(process.env.JDI_PRICING_APP_USERS || "")
  .split(/[,\s;]+/)
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);
const PACKAGING_DB_ACCESS_EMAILS = String(process.env.JDI_PACKAGING_DB_USERS || "")
  .split(/[,\s;]+/)
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-JDI-Shopify-Secret",
};

app.use((req, res, next) => {
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === "OPTIONS") return res.status(204).send("");
  next();
});

const cleanBasicText = (value, max = 255) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
const publicAppOrigin = (req) => {
  const configured = cleanBasicText(process.env.JDI_PUBLIC_APP_ORIGIN || "", 500).replace(/\/+$/, "");
  if (configured) return configured;

  const forwardedHost = cleanBasicText(req.get("x-forwarded-host") || "", 500).split(",")[0].trim();
  const requestHost = forwardedHost || cleanBasicText(req.get("host") || "", 500);
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(requestHost)) {
    throw new Error("Unable to determine the public Catalyst application origin.");
  }
  const forwardedProtocol = cleanBasicText(req.get("x-forwarded-proto") || "", 20).split(",")[0].trim();
  const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
    ? forwardedProtocol
    : req.protocol || "https";
  return `${protocol}://${requestHost}`;
};
const publicApiUrl = (req, path) => `${publicAppOrigin(req)}/server/quotes-api${path}`;
const decodeQuoteData = (value) => {
  if (value && typeof value === "object") return value;
  const stored = String(value || "");
  if (!stored) return null;
  try {
    const json = stored.startsWith(QUOTE_DATA_PREFIX)
      ? zlib.gunzipSync(Buffer.from(stored.slice(QUOTE_DATA_PREFIX.length), "base64")).toString("utf8")
      : stored;
    return JSON.parse(json);
  } catch (error) {
    const damaged = new Error("This saved quote snapshot is incomplete. Open the quote from the current browser session and click Save to repair it.");
    damaged.code = "QUOTE_DATA_CORRUPT";
    damaged.cause = error;
    throw damaged;
  }
};
const encodeQuoteData = (value) => {
  const json = typeof value === "string" ? value : JSON.stringify(value);
  try {
    JSON.parse(json);
  } catch (error) {
    const invalid = new Error("The quote snapshot is not valid JSON and was not saved.");
    invalid.code = "QUOTE_DATA_INVALID";
    invalid.cause = error;
    throw invalid;
  }
  const stored = `${QUOTE_DATA_PREFIX}${zlib.gzipSync(Buffer.from(json, "utf8"), { level: 9 }).toString("base64")}`;
  if (Buffer.byteLength(stored, "utf8") > QUOTE_DATA_SAFE_LIMIT) {
    const tooLarge = new Error("This quote contains too much saved detail for the current Data Store field. Remove unused rows or contact an administrator before saving again.");
    tooLarge.code = "QUOTE_DATA_TOO_LARGE";
    throw tooLarge;
  }
  return stored;
};
const quoteDataErrorStatus = (error) => error?.code === "QUOTE_DATA_TOO_LARGE"
  ? 413
  : error?.code === "QUOTE_DATA_INVALID" || error?.code === "QUOTE_DATA_CORRUPT"
    ? 422
    : 500;
const escapeHtml = (value) => String(value || "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");
const CRM_ORG_ID = cleanBasicText(process.env.ZOHO_CRM_ORG_ID || "648627170", 30);
const normalizeCatalystUser = (user) => {
  if (!user) return null;
  const firstName = cleanBasicText(user.first_name || user.firstName || "");
  const lastName = cleanBasicText(user.last_name || user.lastName || "");
  const email = cleanBasicText(user.email_id || user.email || "", 255).toLowerCase();
  const name = cleanBasicText([firstName, lastName].filter(Boolean).join(" ") || email || user.user_id || "", 255);
  const domainAllowed = email.endsWith(JDI_EMAIL_DOMAIN);
  const explicitlyAllowedForPackaging = PACKAGING_DB_ACCESS_EMAILS.includes(email);
  const appAccessAllowed = domainAllowed && (
    APP_ACCESS_EMAILS.includes(email) || (APP_ACCESS_EMAILS.length === 0 && !explicitlyAllowedForPackaging)
  );
  return {
    authenticated: !!email,
    userId: cleanBasicText(user.user_id || user.userId || user.zuid || "", 100),
    firstName,
    lastName,
    name,
    email,
    domainAllowed,
    appAccessAllowed,
    isAdmin: appAccessAllowed && catalystUserIsAdmin(user),
    packagingDatabaseAccessAllowed: appAccessAllowed || (domainAllowed && explicitlyAllowedForPackaging),
  };
};

const getSignedInCatalystUser = async (req) => {
  const catalystApp = catalyst.initialize(req);
  return normalizeCatalystUser(await catalystApp.userManagement().getCurrentUser());
};

const requireJdiPdfUser = async (req, res, next) => {
  try {
    const user = await getSignedInCatalystUser(req);
    if (!user?.authenticated) {
      return res.status(401).send("Please sign in with your JDI Distribution account to download this PDF.");
    }
    if (!user.domainAllowed) {
      return res.status(403).send("Only @jdidistribution.com users can download quote PDFs.");
    }
    req.jdiUser = user;
    next();
  } catch (err) {
    return res.status(401).send(err.message || "Please sign in to download this PDF.");
  }
};

const downloadCrmQuotePdf = async (req, res) => {
  try {
    const quoteId = req.query.quoteId || req.query.id;
    if (!quoteId) return res.status(400).send("Missing quoteId");

    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = credentials.headers;
    const base = "https://www.zohoapis.com/crm/v2";

    const attachmentsRes = await fetch(`${base}/Quotes/${quoteId}/Attachments?fields=id,File_Name,Created_Time`, { headers });
    const attachmentsData = await attachmentsRes.json();
    if (!attachmentsRes.ok) {
      return res.status(attachmentsRes.status).json({ error: "Failed to read Quote attachments", details: attachmentsData });
    }

    const attachments = attachmentsData?.data || [];
    const pdf = attachments
      .filter((item) => String(item.File_Name || "").toLowerCase().endsWith(".pdf"))
      .sort((a, b) => new Date(b.Created_Time || 0).getTime() - new Date(a.Created_Time || 0).getTime())[0];

    if (!pdf?.id) return res.status(404).send("No PDF attachment found for this Quote.");

    const fileRes = await fetch(`${base}/Quotes/${quoteId}/Attachments/${pdf.id}`, { headers });
    if (!fileRes.ok) {
      const text = await fileRes.text();
      return res.status(fileRes.status).send(text || "Failed to download PDF attachment");
    }

    const fileBuffer = Buffer.from(await fileRes.arrayBuffer());
    const safeName = String(pdf.File_Name || "quote.pdf").replace(/[^\w.\- ]+/g, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName.replace(/"/g, "")}"`);
    res.send(fileBuffer);
  } catch (err) {
    console.error("CRM quote PDF download error:", err);
    res.status(500).send(err.message || "Failed to download Quote PDF");
  }
};

const downloadCrmQuotePdfByAppQuote = async (req, res) => {
  try {
    const appQuoteId = cleanBasicText(req.query.appQuoteId || req.query.quoteId || "", 100);
    if (!/^\d+$/.test(appQuoteId)) return res.status(400).send("Missing or invalid appQuoteId");

    const catalystApp = catalyst.initialize(req);
    const rows = await catalystApp.zcql().executeZCQLQuery(
      `SELECT ROWID, quote_data FROM Quotes WHERE ROWID = ${appQuoteId}`
    );
    const quoteRow = rows?.[0]?.Quotes;
    if (!quoteRow?.quote_data) return res.status(404).send("No saved app quote was found.");

    let quoteData = null;
    try {
      quoteData = decodeQuoteData(quoteRow.quote_data);
    } catch {
      quoteData = null;
    }

    const crmQuoteId = cleanBasicText(quoteData?.crmQuoteId || "", 100);
    if (!crmQuoteId) return res.status(404).send("This saved app quote has not been linked to a CRM quote yet. Try again in a moment.");

    req.query.quoteId = crmQuoteId;
    return downloadCrmQuotePdf(req, res);
  } catch (err) {
    console.error("CRM quote PDF by app quote download error:", err);
    return res.status(500).send(err.message || "Failed to download Quote PDF");
  }
};

app.get("/auth/me", async (req, res) => {
  try {
    const user = await getSignedInCatalystUser(req);
    if (!user?.authenticated) {
      return res.status(401).json({ authenticated: false, user: null, error: "Not authenticated" });
    }
    if (!user.domainAllowed) {
      return res.status(403).json({ authenticated: true, user, error: "Only @jdidistribution.com users can access this app." });
    }
    if (!user.appAccessAllowed && !user.packagingDatabaseAccessAllowed) {
      return res.status(403).json({ authenticated: true, user, error: "This account is not invited to use JDI Pricing or the Packaging Cost Database." });
    }
    return res.status(200).json({ authenticated: true, user });
  } catch (err) {
    console.error("GET /auth/me error:", err.message, JSON.stringify(err, null, 2));
    return res.status(401).json({ authenticated: false, user: null, error: err.message });
  }
});

const requireJdiUser = async (req, res, next) => {
  if (req.path === "/crm/shopify/create-invoice") {
    return next();
  }

  try {
    const user = await getSignedInCatalystUser(req);
    if (!user?.authenticated) {
      return res.status(401).json({ success: false, error: "Please sign in to access JDI Pricing.", authenticated: false });
    }
    const packagingDatabaseRequest = req.path === "/packaging-costs" || req.path.startsWith("/packaging-costs/");
    const requestAllowed = packagingDatabaseRequest
      ? user.packagingDatabaseAccessAllowed
      : user.appAccessAllowed;
    if (!requestAllowed) {
      return res.status(403).json({
        success: false,
        error: packagingDatabaseRequest
          ? "This account does not have access to the Packaging Cost Database."
          : "This account is limited to the Packaging Cost Database.",
        authenticated: true,
      });
    }
    req.jdiUser = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: "Please sign in to access JDI Pricing.", authenticated: false, details: err.message });
  }
};

app.get("/crm/quote-pdf", requireJdiPdfUser, downloadCrmQuotePdf);
app.get("/crm/quote-pdf-by-app-quote", requireJdiPdfUser, downloadCrmQuotePdfByAppQuote);

// Recipient links expose only assigned input forms; pricing APIs stay protected.
// Capability tokens are accepted in POST bodies, never in API URLs.
require('./requirementResponses').registerPublicResponses(app,{catalyst,decodeQuoteData,publicAppOrigin,readRequirements:require('./requirementNotifications').requirementsOf});
app.use(requireJdiUser);
require('./requirementNotifications').registerRequirementNotifications(app,{catalyst,decodeQuoteData,publicAppOrigin});

// Legacy product catalog records remain excluded from saved quote listings.
app.get("/recipe-book/recipes", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const query = cleanBasicText(req.query.q, 200);
    return res.json(await searchRecipeBook(query));
  } catch {
    return res.status(502).json({ error: "Could not search Recipe Book. Please try again." });
  }
});

app.get("/quotes", async (req, res) => {
  res.set("Cache-Control","private, no-store");
  try {
    const catalystApp = catalyst.initialize(req);
    if(req.query.includeData==="1"||req.query.limit||req.query.after)return res.status(200).json(await readQuotePage(query=>catalystApp.zcql().executeZCQLQuery(query),req.query,decodeQuoteData));
    const rows = await catalystApp.zcql().executeZCQLQuery(
      "SELECT ROWID, quote_name, CREATEDTIME, MODIFIEDTIME FROM Quotes"
    );
    const list = (rows || []).filter(r => !String(r.Quotes.quote_name || "").startsWith(BULK_PRODUCT_PREFIX)).map((r) => ({
      id: r.Quotes.ROWID,
      quote_name: r.Quotes.quote_name,
      created_at: r.Quotes.CREATEDTIME,
      modified_at: r.Quotes.MODIFIEDTIME,
    }));
    return res.status(200).json(list);
  } catch (err) {
    console.error("GET /quotes error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.get("/crm/quote-status", async (req, res) => {
  try {
    const quoteId = cleanBasicText(req.query.quoteId || req.query.id || "", 100);
    if (!quoteId) return res.status(400).json({ success: false, error: "quoteId is required" });

    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = credentials.headers;
    const quoteRes = await fetch(
      `https://www.zohoapis.com/crm/v8/Quotes/${quoteId}?fields=id,Subject,Quote_Number,Quote_Stage,Approval_Status,Approved_Date,Approved_By,Grand_Total`,
      { headers }
    );
    if (quoteRes.status === 204) {
      return res.status(404).json({ success: false, deleted: true, error: "CRM Quote was not found" });
    }
    const quoteData = await quoteRes.json();
    if (!quoteRes.ok) {
      const code = quoteData?.data?.[0]?.code || quoteData?.code || "";
      if (code === "INVALID_DATA" || code === "NOT_FOUND") {
        return res.status(404).json({
          success: false,
          deleted: true,
          error: "CRM Quote was not found",
          details: quoteData,
        });
      }
      return res.status(quoteRes.status).json({
        success: false,
        error: quoteData?.data?.[0]?.message || quoteData?.message || "Failed to read CRM Quote",
        details: quoteData,
      });
    }

    const quote = quoteData?.data?.[0] || {};
    if (!quote?.id) {
      return res.status(404).json({ success: false, deleted: true, error: "CRM Quote was not found", details: quoteData });
    }
    return res.status(200).json({
      success: true,
      quoteId: quote.id || quoteId,
      quoteNumber: quote.Quote_Number || "",
      subject: quote.Subject || "",
      ...approvalView(quote),
      revenue: quote.Grand_Total ?? null,
    });
  } catch (err) {
    console.error("GET /crm/quote-status error:", err.message, JSON.stringify(err, null, 2));
    return res.status(500).json({ success: false, error: err.message });
  }
});

// An explicit internal decision updates only approval fields, never prices/PDFs.
app.post("/crm/quote-approval", async (req, res) => {
  const quoteId=cleanBasicText(req.body.quoteId,100),status=normalizeInternal(req.body.status);
  if(!/^\d+$/.test(quoteId)||!status)return res.status(400).json({success:false,error:"Select a valid CRM quote and internal approval status."});
  try {
    const app=catalyst.initialize(req),credentials=await app.connections().getConnectionCredentials("zohocrm");
    const headers={...credentials.headers,"Content-Type":"application/json"},url=`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`;
    const read=await fetch(`${url}?fields=id,Approval_Status,Quote_Stage,Approved_Date,Approved_By`,{headers});
    const data=read.status===204?{}:await read.json(),current=data?.data?.[0];
    if(!read.ok||!current?.id)return res.status(read.status===204||read.ok?404:read.status).json({success:false,error:"Could not read the CRM quote's approval status. No approval changes were made."});
    const patch=approvalPatch(current,status,true);
    const updated=await fetch(url,{method:"PUT",headers,body:JSON.stringify({data:[patch.fields],trigger:[]})});
    const result=await updated.json();
    if(!updated.ok||result?.data?.[0]?.status!=="success")return res.status(updated.ok?422:updated.status).json({success:false,error:result?.data?.[0]?.message||result?.message||"CRM rejected the approval change."});
    return res.json({success:true,...approvalView({...current,...patch.fields})});
  } catch(error){return res.status(502).json({success:false,error:"Could not update CRM approval. Please retry.",details:error.message});}
});

app.get("/crm/deal-latest-quote-state", async (req, res) => {
  try {
    const dealId = cleanBasicText(req.query.dealId || req.query.crmDealId || "", 100);
    if (!dealId) return res.status(400).json({ success: false, error: "dealId is required" });

    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const relatedQuoteRes = await fetch(
      `https://www.zohoapis.com/crm/v8/Deals/${dealId}/Quotes?fields=id,Subject,Quote_Number,Quote_Stage,Grand_Total,Modified_Time,Modified_By,Created_Time&per_page=200`,
      { headers: credentials.headers },
    );
    const relatedQuoteData = relatedQuoteRes.status === 204 ? { data: [] } : await relatedQuoteRes.json();
    if (!relatedQuoteRes.ok && relatedQuoteRes.status !== 204) {
      return res.status(relatedQuoteRes.status).json({
        success: false,
        error: relatedQuoteData?.data?.[0]?.message || relatedQuoteData?.message || "Could not load Quotes related to this Deal.",
        details: relatedQuoteData,
      });
    }
    const crmQuotes = Array.isArray(relatedQuoteData?.data) ? relatedQuoteData.data : [];
    const rows = await catalystApp.zcql().executeZCQLQuery(
      "SELECT ROWID, quote_name, quote_data, CREATEDTIME, MODIFIEDTIME FROM Quotes"
    );

    const matches = (rows || [])
      .map((row) => {
        const q = row.Quotes || {};
        let data = null;
        try {
          data = decodeQuoteData(q.quote_data);
        } catch {
          data = null;
        }
        if (!data) return null;
        const linkedDealId = cleanBasicText(data.crmDealId || data.crmAccountId || "", 100);
        if (linkedDealId !== dealId) return null;
        if (data.archivedFromCrm) return null;
        return {
          id: q.ROWID,
          quote_name: q.quote_name,
          quote_data: data,
          created_at: q.CREATEDTIME,
          modified_at: q.MODIFIEDTIME,
          crmQuoteId: data.crmQuoteId || "",
          crmQuoteNumber: data.crmQuoteNumber || "",
          quoteVersion: Number(data.quoteVersion || 0) || 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const versionDelta = (b.quoteVersion || 0) - (a.quoteVersion || 0);
        if (versionDelta !== 0) return versionDelta;
        return new Date(b.modified_at || b.created_at || 0).getTime() - new Date(a.modified_at || a.created_at || 0).getTime();
      });

    const matchesByCrmQuoteId = new Map();
    for (const match of matches) {
      if (!match.crmQuoteId) continue;
      if (!matchesByCrmQuoteId.has(match.crmQuoteId)) matchesByCrmQuoteId.set(match.crmQuoteId, match);
    }

    if (crmQuotes.length === 0) {
      return res.status(404).json({ success: false, error: "No CRM Quotes are associated with this Deal." });
    }

    const quotes = crmQuotes
      .map((crmQuote) => {
        const crmQuoteId = cleanBasicText(crmQuote.id || "", 100);
        const match = matchesByCrmQuoteId.get(crmQuoteId);
        return {
          id: match?.id || "",
          quoteName: cleanBasicText(crmQuote.Subject || match?.quote_name || crmQuote.Quote_Number || "Untitled quote", 255),
          crmQuoteId,
          crmQuoteNumber: cleanBasicText(crmQuote.Quote_Number || match?.crmQuoteNumber || "", 100),
          quoteVersion: match?.quoteVersion || 0,
          createdAt: crmQuote.Created_Time || match?.created_at || "",
          modifiedAt: crmQuote.Modified_Time || match?.modified_at || "",
          modifiedByName: cleanBasicText(crmQuote.Modified_By?.name || "", 255),
          modifiedByEmail: cleanBasicText(crmQuote.Modified_By?.email || "", 255),
          approvalStatus: cleanBasicText(
            crmQuote.Quote_Stage
              || match?.quote_data?.customerApprovalStatus
              || match?.quote_data?.quoteApproval?.status
              || "",
            100,
          ),
          companyName: cleanBasicText(match?.quote_data?.customer?.customer || "", 255),
          contactName: cleanBasicText(match?.quote_data?.customer?.name || "", 255),
          dealName: cleanBasicText(match?.quote_data?.crmDealName || "", 255),
          editable: !!match,
          unavailableReason: match ? "" : "Pricing-tool source data is not available for this CRM Quote.",
        };
      })
      .filter((quote) => quote.crmQuoteId)
      .sort((a, b) => new Date(b.modifiedAt || b.createdAt || 0).getTime() - new Date(a.modifiedAt || a.createdAt || 0).getTime());

    const firstEditableQuote = quotes.find((quote) => quote.editable);
    const firstEditableMatch = firstEditableQuote ? matchesByCrmQuoteId.get(firstEditableQuote.crmQuoteId) : null;

    return res.status(200).json({
      success: true,
      quote: firstEditableMatch || null,
      quotes,
      count: quotes.length,
      editableCount: quotes.filter((quote) => quote.editable).length,
      dealName: quotes.find((quote) => quote.dealName)?.dealName || "",
    });
  } catch (err) {
    console.error("GET /crm/deal-latest-quote-state error:", err.message, JSON.stringify(err, null, 2));
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/crm/quote-state", async (req, res) => {
  try {
    const quoteId = cleanBasicText(req.query.quoteId || req.query.crmQuoteId || "", 100);
    if (!quoteId) return res.status(400).json({ success: false, error: "quoteId is required" });

    const catalystApp = catalyst.initialize(req);
    const rows = await catalystApp.zcql().executeZCQLQuery(
      "SELECT ROWID, quote_name, quote_data, CREATEDTIME, MODIFIEDTIME FROM Quotes"
    );

    const matches = (rows || [])
      .map((row) => {
        const q = row.Quotes || {};
        let data = null;
        try {
          data = decodeQuoteData(q.quote_data);
        } catch {
          data = null;
        }
        if (!data) return null;
        const linkedQuoteId = cleanBasicText(data.crmQuoteId || "", 100);
        if (linkedQuoteId !== quoteId) return null;
        if (data.archivedFromCrm) return null;
        return {
          id: q.ROWID,
          quote_name: q.quote_name,
          quote_data: data,
          created_at: q.CREATEDTIME,
          modified_at: q.MODIFIEDTIME,
          crmQuoteId: data.crmQuoteId || "",
          crmQuoteNumber: data.crmQuoteNumber || "",
          quoteVersion: Number(data.quoteVersion || 0) || 0,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const versionDelta = (b.quoteVersion || 0) - (a.quoteVersion || 0);
        if (versionDelta !== 0) return versionDelta;
        return new Date(b.modified_at || b.created_at || 0).getTime() - new Date(a.modified_at || a.created_at || 0).getTime();
      });

    if (matches.length === 0) {
      return res.status(404).json({ success: false, error: "No app-created quote state was found for this CRM quote." });
    }

    return res.status(200).json({ success: true, quote: matches[0], count: matches.length });
  } catch (err) {
    console.error("GET /crm/quote-state error:", err.message, JSON.stringify(err, null, 2));
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/quotes", async (req, res) => {
  try {
    const { quote_name, quote_data } = req.body || {};
    if (!quote_name || !quote_data) {
      return res.status(400).json({ error: "quote_name and quote_data are required" });
    }
    const catalystApp = catalyst.initialize(req);

    // Duplicate name check â€” escape single quotes in the name
    const safeName = quote_name.replace(/'/g, "''");
    const existing = await catalystApp.zcql().executeZCQLQuery(
      `SELECT ROWID FROM Quotes WHERE quote_name = '${safeName}'`
    );
    if (existing && existing.length > 0) {
      return res.status(409).json({
        error: `A quote named "${quote_name}" already exists`,
        existing_id: existing[0].Quotes.ROWID,
      });
    }

    const inserted = await catalystApp.datastore().table("Quotes").insertRow({
      quote_name,
      quote_data: encodeQuoteData(quote_data),
    });
    return res.status(201).json({
      id: inserted.ROWID,
      quote_name: inserted.quote_name,
      created_at: inserted.CREATEDTIME,
    });
  } catch (err) {
    console.error("POST /quotes error:", err.message, JSON.stringify(err, null, 2));
    return res.status(quoteDataErrorStatus(err)).json({ error: err.message, code: err.code || "QUOTE_SAVE_FAILED" });
  }
});

app.get("/quotes/:id", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const rows = await catalystApp.zcql().executeZCQLQuery(
      `SELECT ROWID, quote_name, quote_data, CREATEDTIME, MODIFIEDTIME FROM Quotes WHERE ROWID = ${req.params.id}`
    );
    if (!rows || rows.length === 0) return res.status(404).json({ error: "Not found" });
    const r = rows[0].Quotes;
    return res.status(200).json({
      id: r.ROWID,
      quote_name: r.quote_name,
      quote_data: decodeQuoteData(r.quote_data),
      created_at: r.CREATEDTIME,
      modified_at: r.MODIFIEDTIME,
    });
  } catch (err) {
    console.error("GET /quotes/:id error:", err.message, JSON.stringify(err, null, 2));
    return res.status(quoteDataErrorStatus(err)).json({ error: err.message, code: err.code || "QUOTE_LOAD_FAILED" });
  }
});

app.put("/quotes/:id", async (req, res) => {
  try {
    const { quote_name, quote_data } = req.body || {};
    const catalystApp = catalyst.initialize(req);

    // If renaming, check the new name isn't already taken by a different quote
    if (quote_name) {
      const safeName = quote_name.replace(/'/g, "''");
      const existing = await catalystApp.zcql().executeZCQLQuery(
        `SELECT ROWID FROM Quotes WHERE quote_name = '${safeName}'`
      );
      if (existing && existing.length > 0 && existing[0].Quotes.ROWID !== req.params.id) {
        return res.status(409).json({
          error: `A quote named "${quote_name}" already exists`,
          existing_id: existing[0].Quotes.ROWID,
        });
      }
    }

    const payload = { ROWID: req.params.id };
    if (quote_name) payload.quote_name = quote_name;
    if (quote_data) {
      payload.quote_data = encodeQuoteData(quote_data);
    } else if (quote_name) {
      // A name-only update is an explicit user rename. Preserve that choice so
      // later saves do not replace it with the generated naming convention.
      const currentRows = await catalystApp.zcql().executeZCQLQuery(
        `SELECT quote_data FROM Quotes WHERE ROWID = ${req.params.id}`
      );
      const currentQuoteData = currentRows?.[0]?.Quotes?.quote_data;
      let parsedQuoteData = {};
      try {
        parsedQuoteData = decodeQuoteData(currentQuoteData) || {};
      } catch {
        parsedQuoteData = {};
      }
      payload.quote_data = encodeQuoteData({
        ...parsedQuoteData,
        quoteNameMode: "manual",
        quoteNameManuallyRenamed: true,
      });
    }
    const updated = await catalystApp.datastore().table("Quotes").updateRow(payload);
    return res.status(200).json({ id: updated.ROWID, quote_name: updated.quote_name });
  } catch (err) {
    console.error("PUT /quotes/:id error:", err.message, JSON.stringify(err, null, 2));
    return res.status(quoteDataErrorStatus(err)).json({ error: err.message, code: err.code || "QUOTE_UPDATE_FAILED" });
  }
});

app.delete("/quotes/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const catalystApp = catalyst.initialize(req);
    await catalystApp.zcql().executeZCQLQuery(
      `DELETE FROM Quotes WHERE ROWID = ${id}`
    );
    return res.status(200).json({ deleted: id });
  } catch (err) {
    console.error("DELETE /quotes/:id error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

function toPackagingRow(item) {
  return {
    Category: item.category || "",
    Subcategory: item.subcategory || "",
    Item_Name: item.itemName || "",
    Vendor: item.vendor || "",
    Description: item.description || "",
    MOQ: item.moq || "",
    Landed_Cost_Ea: Number(item.landedCostEa) || 0,
    Recent_Landed_Cost_Ea: Number(item.recentLandedCostEa) || 0,
    Average_Landed_Cost_Ea: Number.isFinite(Number(item.averageLandedCostEa))
      ? Number(item.averageLandedCostEa)
      : Number(item.landedCostEa) || 0,
    Landed_Cost_Sample_Count: Math.max(1, Math.trunc(Number(item.landedCostSampleCount) || 1)),
    Intake_Packout_Config: item.intakePackoutConfig || "",
  };
}

function fromPackagingRow(row) {
  const description = row.Description || "";
  const landedCostEa = Number(row.Landed_Cost_Ea) || 0;
  const landedCostSampleCount = Math.max(1, Math.trunc(Number(row.Landed_Cost_Sample_Count) || 1));
  const storedAverage = Number(row.Average_Landed_Cost_Ea);
  return {
    id: String(row.ROWID),
    category: row.Category || "",
    subcategory: row.Subcategory || "",
    itemName: row.Item_Name || "",
    vendor: row.Vendor || "",
    description,
    moq: row.MOQ || "",
    landedCostEa,
    recentLandedCostEa: landedCostSampleCount > 1 ? Number(row.Recent_Landed_Cost_Ea) || 0 : null,
    averageLandedCostEa: Number.isFinite(storedAverage) && row.Average_Landed_Cost_Ea !== null &&
      row.Average_Landed_Cost_Ea !== undefined && row.Average_Landed_Cost_Ea !== ""
      ? storedAverage
      : landedCostEa,
    landedCostSampleCount,
    intakePackoutConfig: row.Intake_Packout_Config || "",
    createdAt: row.CREATEDTIME || "",
    modifiedAt: row.MODIFIEDTIME || "",
  };
}

function fromAuditRow(row) {
  let details = row.Details || row.Item_Name || "";
  let recordId = "";
  let changes = [];
  try {
    const parsed = JSON.parse(details);
    if (parsed && typeof parsed === "object") {
      details = parsed.message || row.Item_Name || "";
      recordId = String(parsed.recordId || "");
      changes = Array.isArray(parsed.changes) ? parsed.changes : [];
    }
  } catch {
    // Legacy audit details were stored as plain text.
  }
  const storedUser = String(row.User_Name || "").trim().toLowerCase();
  const userEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(storedUser)
    ? storedUser
    : "Email unavailable (legacy entry)";
  return {
    id: String(row.ROWID),
    action: row.Action || "",
    itemName: row.Item_Name || "",
    at: row.Event_Time || row.CREATEDTIME || new Date().toISOString(),
    user: userEmail,
    details,
    recordId,
    changes,
  };
}

async function insertPackagingAudit(catalystApp, action, itemName, details, userEmail, recordId = "", changes = []) {
  try {
    await catalystApp.datastore().table(PACKAGING_AUDIT_TABLE).insertRow({
      Event_Time: new Date().toISOString(),
      User_Name: userEmail,
      Action: action,
      Item_Name: itemName || "",
      Details: JSON.stringify({ message: details || itemName || "", recordId: String(recordId || ""), changes }),
    });
  } catch (err) {
    console.error("Packaging audit insert error:", err.message);
  }
}

async function getPackagingItems(catalystApp) {
  const rows = await catalystApp.zcql().executeZCQLQuery(
    `SELECT ROWID, Category, Subcategory, Item_Name, Vendor, Description, MOQ, Landed_Cost_Ea, Recent_Landed_Cost_Ea, Average_Landed_Cost_Ea, Landed_Cost_Sample_Count, Intake_Packout_Config, CREATEDTIME, MODIFIEDTIME FROM ${PACKAGING_COST_TABLE}`
  );
  return (rows || []).map((result) => fromPackagingRow(result[PACKAGING_COST_TABLE]));
}

async function getPackagingItem(catalystApp, id) {
  if (!/^\d+$/.test(String(id))) throw new Error("Invalid packaging cost record ID");
  const rows = await catalystApp.zcql().executeZCQLQuery(
    `SELECT ROWID, Category, Subcategory, Item_Name, Vendor, Description, MOQ, Landed_Cost_Ea, Recent_Landed_Cost_Ea, Average_Landed_Cost_Ea, Landed_Cost_Sample_Count, Intake_Packout_Config, CREATEDTIME, MODIFIEDTIME FROM ${PACKAGING_COST_TABLE} WHERE ROWID = ${id}`
  );
  const row = rows?.[0]?.[PACKAGING_COST_TABLE];
  return row ? fromPackagingRow(row) : null;
}

const PACKAGING_AUDIT_FIELDS = [
  ["category", "Category"],
  ["subcategory", "Subcategory"],
  ["itemName", "Item Name"],
  ["vendor", "Vendor"],
  ["description", "Description"],
  ["moq", "MOQ"],
  ["landedCostEa", "Current Landed Cost / Ea"],
  ["intakePackoutConfig", "Intake Packout Configuration"],
];

function packagingItemChanges(before, after) {
  return PACKAGING_AUDIT_FIELDS.flatMap(([field, label]) => {
    const previousValue = before?.[field] ?? "";
    const nextValue = after?.[field] ?? "";
    return String(previousValue) === String(nextValue)
      ? []
      : [{ field, label, before: previousValue, after: nextValue }];
  });
}

function normalizePackagingIdentity(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function validatePackagingItems(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Import must contain at least one packaging cost row");
  }
  if (value.length > 1000) {
    throw new Error("Import cannot contain more than 1,000 rows");
  }

  return value.map((item, index) => {
    const sourceCategory = normalizePackagingIdentity(item?.category);
    const itemName = normalizePackagingIdentity(item?.itemName);
    const description = String(item?.description || "").trim();
    const landedCostEa = Number(item?.landedCostEa);
    if (!sourceCategory) throw new Error(`Row ${index + 2}: Category is required`);
    if (!itemName) throw new Error(`Row ${index + 2}: Item name is required`);
    if (!Number.isFinite(landedCostEa) || landedCostEa < 0) {
      throw new Error(`Row ${index + 2}: Landed cost/ea must be zero or greater`);
    }
    return {
      category: sourceCategory,
      subcategory: normalizePackagingIdentity(item?.subcategory),
      itemName,
      vendor: normalizePackagingIdentity(item?.vendor),
      description,
      moq: String(item?.moq || "").trim(),
      landedCostEa,
      recentLandedCostEa: null,
      averageLandedCostEa: landedCostEa,
      landedCostSampleCount: 1,
      intakePackoutConfig: String(item?.intakePackoutConfig || "").trim(),
    };
  });
}

app.get("/packaging-costs", async (req, res) => {
  try {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    const catalystApp = catalyst.initialize(req);
    const items = await getPackagingItems(catalystApp);
    items.sort((a, b) =>
      a.category.localeCompare(b.category) ||
      a.subcategory.localeCompare(b.subcategory) ||
      a.itemName.localeCompare(b.itemName)
    );
    return res.status(200).json({ data: items });
  } catch (err) {
    console.error("GET /packaging-costs error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.post("/packaging-costs", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const validatedItem = validatePackagingItems([req.body || {}])[0];
    const inserted = await catalystApp.datastore().table(PACKAGING_COST_TABLE).insertRow(toPackagingRow(validatedItem));
    const item = fromPackagingRow(inserted);
    await insertPackagingAudit(catalystApp, "Added row", item.itemName, item.itemName, req.jdiUser.email, item.id);
    return res.status(201).json({ data: item });
  } catch (err) {
    console.error("POST /packaging-costs error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.post("/packaging-costs/import", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const incomingItems = validatePackagingItems(req.body?.items);
    const existingItems = await getPackagingItems(catalystApp);
    const table = catalystApp.datastore().table(PACKAGING_COST_TABLE);
    const inserted = [];
    try {
      for (const item of incomingItems) {
        inserted.push(await table.insertRow(toPackagingRow(item)));
      }
    } catch (insertError) {
      for (const row of inserted) {
        try {
          await catalystApp.zcql().executeZCQLQuery(
            `DELETE FROM ${PACKAGING_COST_TABLE} WHERE ROWID = ${row.ROWID}`
          );
        } catch (rollbackError) {
          console.error("Packaging import rollback error:", rollbackError.message);
        }
      }
      throw insertError;
    }

    for (const item of existingItems) {
      await catalystApp.zcql().executeZCQLQuery(
        `DELETE FROM ${PACKAGING_COST_TABLE} WHERE ROWID = ${item.id}`
      );
    }

    const items = inserted.map(fromPackagingRow).sort((a, b) =>
      a.category.localeCompare(b.category) ||
      a.subcategory.localeCompare(b.subcategory) ||
      a.itemName.localeCompare(b.itemName)
    );
    await insertPackagingAudit(
      catalystApp,
      "Replaced database",
      "Packaging cost database",
      `CSV import replaced ${existingItems.length} rows with ${items.length} rows`,
      req.jdiUser.email
    );
    for (const item of items) {
      await insertPackagingAudit(catalystApp, "Imported row", item.itemName, item.itemName, req.jdiUser.email, item.id);
    }
    return res.status(200).json({ data: items, deleted: existingItems.length, inserted: items.length });
  } catch (err) {
    console.error("POST /packaging-costs/import error:", err.message, JSON.stringify(err, null, 2));
    const status = /Import|Row \d+:|1,000 rows/.test(err.message) ? 400 : 500;
    return res.status(status).json({ error: err.message, details: err });
  }
});

app.put("/packaging-costs/:id", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const existingItem = await getPackagingItem(catalystApp, req.params.id);
    if (!existingItem) return res.status(404).json({ error: "Packaging cost item not found" });
    const validatedItem = validatePackagingItems([req.body || {}])[0];
    const costChanged = validatedItem.landedCostEa !== existingItem.landedCostEa;
    const priorSampleCount = Math.max(1, existingItem.landedCostSampleCount || 1);
    const costHistory = costChanged
      ? {
          recentLandedCostEa: existingItem.landedCostEa,
          averageLandedCostEa:
            ((existingItem.averageLandedCostEa * priorSampleCount) + validatedItem.landedCostEa) /
            (priorSampleCount + 1),
          landedCostSampleCount: priorSampleCount + 1,
        }
      : {
          recentLandedCostEa: existingItem.recentLandedCostEa,
          averageLandedCostEa: existingItem.averageLandedCostEa,
          landedCostSampleCount: priorSampleCount,
        };
    const updated = await catalystApp.datastore().table(PACKAGING_COST_TABLE).updateRow({
      ROWID: req.params.id,
      ...toPackagingRow({ ...validatedItem, ...costHistory }),
    });
    const item = fromPackagingRow(updated);
    const changes = packagingItemChanges(existingItem, item);
    if (changes.length > 0) {
      await insertPackagingAudit(
        catalystApp,
        "Updated row",
        item.itemName,
        `${changes.length} field${changes.length === 1 ? "" : "s"} changed`,
        req.jdiUser.email,
        item.id,
        changes
      );
    }
    return res.status(200).json({ data: item });
  } catch (err) {
    console.error("PUT /packaging-costs/:id error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.delete("/packaging-costs/:id", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    await catalystApp.zcql().executeZCQLQuery(
      `DELETE FROM ${PACKAGING_COST_TABLE} WHERE ROWID = ${req.params.id}`
    );
    await insertPackagingAudit(
      catalystApp,
      "Deleted row",
      req.query.name || "Packaging item",
      req.query.name || req.params.id,
      req.jdiUser.email,
      req.params.id
    );
    return res.status(200).json({ deleted: req.params.id });
  } catch (err) {
    console.error("DELETE /packaging-costs/:id error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.get("/packaging-costs/audit", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const rows = await catalystApp.zcql().executeZCQLQuery(
      `SELECT ROWID, Event_Time, User_Name, Action, Item_Name, Details, CREATEDTIME FROM ${PACKAGING_AUDIT_TABLE}`
    );
    const audit = (rows || []).map((result) => fromAuditRow(result[PACKAGING_AUDIT_TABLE]));
    audit.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return res.status(200).json({ data: audit.slice(0, 100) });
  } catch (err) {
    console.error("GET /packaging-costs/audit error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.get("/packaging-costs/:id/audit", async (req, res) => {
  try {
    const recordId = String(req.params.id);
    if (!/^\d+$/.test(recordId)) return res.status(400).json({ error: "Invalid packaging cost record ID" });
    const catalystApp = catalyst.initialize(req);
    const rows = await catalystApp.zcql().executeZCQLQuery(
      `SELECT ROWID, Event_Time, User_Name, Action, Item_Name, Details, CREATEDTIME FROM ${PACKAGING_AUDIT_TABLE}`
    );
    const audit = (rows || [])
      .map((result) => fromAuditRow(result[PACKAGING_AUDIT_TABLE]))
      .filter((entry) => entry.recordId === recordId)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return res.status(200).json({ data: audit });
  } catch (err) {
    console.error("GET /packaging-costs/:id/audit error:", err.message, JSON.stringify(err, null, 2));
    return sendReadError(res,err);
  }
});

app.get("/crm/search-accounts", async (req, res) => {
  const query = req.query.q;
  if (!query || query.length < 2) return res.json({ data: [] });

  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers };
    const base = "https://www.zohoapis.com/crm/v2";

    const accountFields = "Account_Name,Auto_Account_Record,Phone,id";
    const accountCriteria = encodeURIComponent(`(Account_Name:contains:${query})`);
    const accountRes = await fetch(
      `${base}/Accounts/search?criteria=${accountCriteria}&fields=${accountFields}`,
      { headers }
    );
    const accountData = await accountRes.json();
    console.log("Account criteria search response:", JSON.stringify(accountData).slice(0, 500));

    let accounts = accountData?.data ?? [];
    if (accounts.length === 0) {
      const wordRes = await fetch(
        `${base}/Accounts/search?word=${encodeURIComponent(query)}&fields=${accountFields}`,
        { headers }
      );
      const wordData = await wordRes.json();
      console.log("Account word search response:", JSON.stringify(wordData).slice(0, 500));
      accounts = wordData?.data ?? [];
    }

    if (accounts.length === 0) {
      const contactRes = await fetch(
        `${base}/Contacts/search?word=${encodeURIComponent(query)}&fields=Full_Name,Email,Phone,Mobile,id,Account_Name&per_page=20`,
        { headers }
      );
      const contactData = await contactRes.json();
      console.log("Contact word search response:", JSON.stringify(contactData).slice(0, 500));
      const contacts = contactData?.data ?? [];
      const accountMap = new Map();
      contacts.forEach((contact) => {
        const accountRef = contact?.Account_Name;
        if (!accountRef?.id || accountMap.has(accountRef.id)) return;
        accountMap.set(accountRef.id, {
          id: accountRef.id,
          Account_Name: accountRef.name,
          Auto_Account_Record: "",
          Phone: "",
        });
      });
      accounts = Array.from(accountMap.values());
    }

    const normalizedQuery = String(query).trim().toLowerCase();
    const seenAccountIds = new Set();
    accounts = accounts.filter((account) => {
      const accountName = String(account?.Account_Name ?? "").toLowerCase();
      const accountId = account?.id;
      if (!accountId || seenAccountIds.has(accountId)) return false;
      if (!accountName.includes(normalizedQuery)) return false;
      seenAccountIds.add(accountId);
      return true;
    });

    const accountResults = await Promise.all(accounts.slice(0, 6).map(async (account) => {
      let contacts = [];
      const relatedContactRes = await fetch(
        `${base}/Accounts/${account.id}/Contacts?fields=Full_Name,Email,Phone,Mobile,id&per_page=20`,
        { headers }
      );
      const relatedContactData = await relatedContactRes.json();
      contacts = relatedContactData?.data ?? [];

      if (contacts.length === 0) {
        const contactCriteria = encodeURIComponent(`(Account_Name:equals:${account.Account_Name})`);
        const contactRes = await fetch(
          `${base}/Contacts/search?criteria=${contactCriteria}&fields=Full_Name,Email,Phone,Mobile,id&per_page=20`,
          { headers }
        );
        const contactData = await contactRes.json();
        contacts = contactData?.data ?? [];
      }

      if (contacts.length === 0) return [{
        accountId: account.id,
        accountName: account.Account_Name,
        customerId: account.Auto_Account_Record ?? "",
        contactName: "",
        phone: account.Phone ?? "",
        email: "",
        contactId: null,
      }];

      return contacts.map((contact) => ({
        accountId: account.id,
        accountName: account.Account_Name,
        customerId: account.Auto_Account_Record ?? "",
        contactName: contact?.Full_Name ?? "",
        phone: contact?.Phone ?? contact?.Mobile ?? account.Phone ?? "",
        email: contact?.Email ?? "",
        contactId: contact?.id ?? null,
      }));
    }));
    const results = accountResults.flat();

    res.json({ data: results });
  } catch (err) {
    console.error("CRM search error:", err.message, err.stack);
    res.json({ data: [], error: err.message });
  }
});

app.get("/crm/search-deals", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const searchTerm = cleanBasicText(req.query.q || "", 100);
  const accountIdOrDealId = cleanBasicText(req.query.accountId || req.query.crmAccountId || "", 100);
  const contactId = cleanBasicText(req.query.contactId || req.query.crmContactId || "", 100);
  const accountName = cleanBasicText(req.query.accountName || req.query.company || "", 255);

  if (searchTerm && searchTerm.length < 2) return res.status(400).json({data:[],error:"Enter at least 2 characters to search CRM deals."});
  if (!searchTerm && !contactId && !accountIdOrDealId && accountName.length < 2) return res.json({ data: [] });

  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers };
    const base = "https://www.zohoapis.com/crm/v2";
    const dealFields = "id,Deal_Name,Stage,Created_Time,Modified_Time,Closing_Date,Account_Name,Contact_Name,Owner";
    const readZohoJson = async (response) => {
      const body = await response.text();
      if (!body.trim()) return {};
      try {
        return JSON.parse(body);
      } catch {
        throw new Error(`Zoho CRM returned an invalid response (${response.status})`);
      }
    };

    const normalizeDeals = (deals) => (deals || [])
      .map((deal) => ({
        dealId: deal.id || "",
        dealName: deal.Deal_Name || "",
        stage: deal.Stage || "",
        createdTime: deal.Created_Time || "",
        modifiedTime: deal.Modified_Time || "",
        closingDate: deal.Closing_Date || "",
        accountId: deal.Account_Name?.id || "",
        accountName: deal.Account_Name?.name || "",
        contactId: deal.Contact_Name?.id || "",
        contactName: deal.Contact_Name?.name || "",
        ownerName: deal.Owner?.name || "",
      }))
      .filter((deal) => deal.dealId && deal.dealName);

    const sortRecent = (deals) => deals.sort((a, b) => (
      new Date(b.modifiedTime || b.createdTime || 0).getTime() -
      new Date(a.modifiedTime || a.createdTime || 0).getTime()
    ));

    // An explicit search spans Deals, independent of the current account/contact.
    // Use Zoho's word parameter instead of interpolating user input into criteria.
    if (searchTerm) {
      const searchRes = await fetch(`https://www.zohoapis.com/crm/v8/Deals/search?word=${encodeURIComponent(searchTerm)}&fields=${dealFields}&per_page=100`, {headers});
      const searchData = await readZohoJson(searchRes);
      if (!searchRes.ok && searchRes.status !== 204) return res.status(searchRes.status).json({data:[],error:searchData?.message || "Could not search CRM deals. Please retry."});
      return res.json({data:sortRecent(normalizeDeals(searchData?.data)),more:!!searchData?.info?.more_records});
    }

    const fetchRelatedDeals = async (moduleName, recordId) => {
      const relatedRes = await fetch(
        `${base}/${moduleName}/${recordId}/Deals?fields=${dealFields}&per_page=200`,
        { headers }
      );
      const relatedData = await readZohoJson(relatedRes);
      if (!relatedRes.ok && relatedRes.status !== 204) {
        throw new Error(relatedData?.message || `Could not load deals for CRM ${moduleName.slice(0, -1).toLowerCase()} ${recordId}`);
      }
      return normalizeDeals(relatedData?.data);
    };
    const fetchAccountDeals = async (accountId) => {
      const relatedDeals = await fetchRelatedDeals("Accounts", accountId);
      return relatedDeals.filter((deal) => !deal.accountId || deal.accountId === accountId);
    };

    let deals = [];
    let accountId = "";

    if (contactId) {
      try {
        deals = await fetchRelatedDeals("Contacts", contactId);
      } catch (contactError) {
        console.error("CRM contact deal lookup error:", contactError.message);
      }
    }

    if (deals.length === 0 && accountIdOrDealId) {
      const accountRes = await fetch(
        `${base}/Accounts/${accountIdOrDealId}?fields=id,Account_Name`,
        { headers }
      );
      const accountData = await readZohoJson(accountRes);
      accountId = accountData?.data?.[0]?.id || "";

      if (!accountId) {
        const dealRes = await fetch(
          `${base}/Deals/${accountIdOrDealId}?fields=id,Account_Name`,
          { headers }
        );
        const dealData = await readZohoJson(dealRes);
        accountId = dealData?.data?.[0]?.Account_Name?.id || "";
      }

      if (accountId) deals = await fetchAccountDeals(accountId);
    }

    // Use the account name only when no supplied CRM ID could be resolved. An
    // account with zero deals should stay empty instead of leaking name matches.
    if (deals.length === 0 && !accountId && accountName.length >= 2) {
      const accountCriteria = encodeURIComponent(`(Account_Name:equals:${accountName})`);
      const accountRes = await fetch(
        `${base}/Accounts/search?criteria=${accountCriteria}&fields=id,Account_Name`,
        { headers }
      );
      const accountData = await readZohoJson(accountRes);
      const accountIds = (accountData?.data || []).map((account) => account.id).filter(Boolean).slice(0, 3);
      const dealGroups = await Promise.all(accountIds.map(async (id) => {
        try {
          return await fetchAccountDeals(id);
        } catch (accountError) {
          console.error("CRM account deal lookup error:", accountError.message);
          return [];
        }
      }));
      deals = dealGroups.flat();
    }

    const seen = new Set();
    const uniqueRecent = sortRecent(deals)
      .filter((deal) => {
        if (seen.has(deal.dealId)) return false;
        seen.add(deal.dealId);
        return true;
      })
      .slice(0, 100);

    return res.status(200).json({ data: uniqueRecent });
  } catch (err) {
    console.error("CRM deal search error:", err.message, err.stack);
    return res.json({ data: [], error: err.message });
  }
});

app.get("/crm/contact", async (req, res) => {
  const contactId = cleanBasicText(req.query.contactId || req.query.crmContactId || "", 100);
  if (!/^\d+$/.test(contactId)) {
    return res.status(400).json({ success: false, data: null, error: "contactId is required" });
  }

  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers };
    const base = "https://www.zohoapis.com/crm/v2";
    const contactRes = await fetch(
      `${base}/Contacts/${contactId}?fields=id,Full_Name,First_Name,Last_Name,Email,Phone,Mobile,Account_Name,Owner`,
      { headers }
    );
    const contactData = await contactRes.json();
    const contact = contactData?.data?.[0];

    if (!contactRes.ok || !contact?.id) {
      return res.status(contactRes.status === 204 ? 404 : contactRes.status).json({
        success: false,
        data: null,
        error: contactData?.data?.[0]?.message || contactData?.message || "CRM contact was not found",
        details: contactData,
      });
    }

    const accountId = cleanBasicText(contact.Account_Name?.id || "", 100);
    let company = cleanBasicText(contact.Account_Name?.name || "", 255);
    let customerId = "";
    let accountPhone = "";

    if (accountId) {
      try {
        const accountRes = await fetch(
          `${base}/Accounts/${accountId}?fields=id,Account_Name,Auto_Account_Record,Account_Number,Auto_Number,Customer_ID,Phone`,
          { headers }
        );
        const accountData = await accountRes.json();
        const account = accountData?.data?.[0];
        if (accountRes.ok && account) {
          company = cleanBasicText(account.Account_Name || company, 255);
          customerId = cleanBasicText(
            account.Auto_Account_Record || account.Account_Number || account.Auto_Number || account.Customer_ID || "",
            100
          );
          accountPhone = cleanBasicText(account.Phone || "", 100);
        }
      } catch (accountError) {
        console.error("CRM contact account lookup error:", accountError);
      }
    }

    const contactName = cleanBasicText(
      contact.Full_Name || [contact.First_Name, contact.Last_Name].filter(Boolean).join(" "),
      255
    );

    return res.status(200).json({
      success: true,
      data: {
        contactId: cleanBasicText(contact.id, 100),
        contactName,
        email: cleanBasicText(contact.Email || "", 255),
        phone: cleanBasicText(contact.Phone || contact.Mobile || accountPhone, 100),
        company,
        customerId,
        accountId,
        salesRep: cleanBasicText(contact.Owner?.name || "", 255),
      },
    });
  } catch (err) {
    console.error("CRM contact fetch error:", err.message, err.stack);
    return res.status(500).json({ success: false, data: null, error: err.message });
  }
});

app.get("/crm/deal-contact", async (req, res) => {
  const dealId = req.query.dealId;
  console.log("=== DEAL CONTACT FETCH ===");
  console.log("Deal ID received:", dealId);

  if (!dealId) return res.json({ data: null });

  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers };
    console.log("Connection credentials obtained:", credentials ? "YES" : "NO");
    const base = "https://www.zohoapis.com/crm/v2";

    // 1. Get the Deal to find the Account ID
    const dealUrl = `${base}/Deals/${dealId}?fields=Deal_Name,Account_Name,Contact_Name,Phone,Mobile,Email,Owner`;
    console.log("Fetching deal:", dealUrl);
    const dealRes = await fetch(dealUrl, { headers });
    const dealData = await dealRes.json();
    console.log("Deal response status:", dealRes.status);
    console.log("Deal data:", JSON.stringify(dealData, null, 2));

    const deal = dealData?.data?.[0];
    const accountId = deal?.Account_Name?.id ?? null;
    let accountName = deal?.Account_Name?.name || "";
    console.log("Account ID:", accountId);
    console.log("Deal phone:", deal?.Phone);
    console.log("Deal mobile:", deal?.Mobile);
    console.log("Deal email:", deal?.Email);

    // 2. Get contact roles for phone/email
    let phone = "", email = "", contactName = "", contactId = "";
    try {
      const contactUrl = `${base}/Deals/${dealId}/Contact_Roles`;
      console.log("Fetching contact roles:", contactUrl);
      const contactRes = await fetch(contactUrl, { headers });
      const contactData = await contactRes.json();
      console.log("Contact roles status:", contactRes.status);
      console.log("Contact roles data:", JSON.stringify(contactData, null, 2));

      const contact = contactData?.data?.[0];
      console.log("Contact fields:", Object.keys(contact || {}));
      if (contact) {
        contactId = contact.id || contact.Contact_Name?.id || "";
        phone = contact.Phone || contact.Mobile || deal?.Phone || deal?.Mobile || "";
        email = contact.Email || deal?.Email || "";
        contactName = contact.Full_Name || contact.Name || contact.Contact_Name?.name || "";
      } else {
        phone = deal?.Phone || deal?.Mobile || "";
        email = deal?.Email || "";
      }
    } catch (e) {
      console.error("Contact roles fetch error:", e);
      phone = deal?.Phone || deal?.Mobile || "";
      email = deal?.Email || "";
    }

    // Contact_Roles commonly returns only the contact identity. Fetch the full
    // record so email, phone, account, and owner data are available reliably.
    contactId = contactId || deal?.Contact_Name?.id || "";
    contactName = contactName || deal?.Contact_Name?.name || "";
    if (contactId) {
      try {
        const contactUrl = `${base}/Contacts/${contactId}?fields=id,Full_Name,First_Name,Last_Name,Email,Phone,Mobile,Account_Name`;
        const contactRes = await fetch(contactUrl, { headers });
        const contactData = await contactRes.json();
        const contact = contactData?.data?.[0];
        if (contactRes.ok && contact) {
          contactName = contact.Full_Name
            || [contact.First_Name, contact.Last_Name].filter(Boolean).join(" ")
            || contactName;
          email = contact.Email || email;
          phone = contact.Phone || contact.Mobile || phone;
          accountName = contact.Account_Name?.name || accountName;
        }
      } catch (e) {
        console.error("Contact detail fetch error:", e);
      }
    }

    // 3. Get the Account's customer number
    let accountNumber = "";
    if (accountId) {
      try {
        const accountUrl = `${base}/Accounts/${accountId}`;
        console.log("Fetching account:", accountUrl);
        const accountRes = await fetch(accountUrl, { headers });
        const accountData = await accountRes.json();
        console.log("Account status:", accountRes.status);
        console.log("Account data:", JSON.stringify(accountData, null, 2));

        const account = accountData?.data?.[0];
        console.log("All account fields:", Object.keys(account || {}));
        accountName = account?.Account_Name || accountName;
        accountNumber = account?.Auto_Account_Record
                     || account?.Account_Number
                     || account?.Auto_Number
                     || account?.Customer_ID
                     || "";
        console.log("Account number found:", accountNumber);
      } catch (e) {
        console.error("Account fetch error:", e);
      }
    }

    console.log("Final values:", { phone, email, contactName, contactId, accountId, accountName, accountNumber });

    res.json({
      data: {
        phone,
        email,
        dealName: deal?.Deal_Name || "",
        contactName,
        contactId,
        accountId,
        accountName,
        accountNumber,
        salesRep: cleanBasicText(deal?.Owner?.name || "", 255),
      },
    });
  } catch (err) {
    console.error("Deal contact fetch ERROR:", err);
    console.error("Error stack:", err.stack);
    res.json({ data: null });
  }
});

app.post("/crm/push-quote", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers, "Content-Type": "application/json" };
    const base = "https://www.zohoapis.com/crm/v2";
    const body = req.body;

    const cleanText = (value, max = 255) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
    const asNumber = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };
    const zohoErrorText = (payload) => {
      const first = payload?.data?.[0];
      return first?.message || first?.code || payload?.message || payload?.code || "";
    };
    const cleanNamePart = (value) => cleanText(value, 120).replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ") || "Quote";
    const formatDatePart = (date = new Date()) => {
      const p = (n) => String(n).padStart(2, "0");
      return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
    };
    const formatZohoDateTime = (value) => {
      const date = value ? new Date(value) : new Date();
      if (Number.isNaN(date.getTime())) return null;
      const p = (n) => String(n).padStart(2, "0");
      const offsetMin = -date.getTimezoneOffset();
      const sign = offsetMin >= 0 ? "+" : "-";
      const abs = Math.abs(offsetMin);
      const offset = `${sign}${p(Math.floor(abs / 60))}:${p(abs % 60)}`;
      return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}${offset}`;
    };
    const getDealQuotes = async (id) => {
      if (!id) return { existingQuotes: [], lookup: { success: false, reason: "No deal ID." } };
      try {
        const relatedRes = await fetch(`${base}/Deals/${id}/Quotes?fields=id,Subject,Quote_Number,Description,PDF_Download_URL,Created_Time,Modified_Time`, { headers });
        if (relatedRes.status === 204) {
          return { existingQuotes: [], lookup: { success: true, status: relatedRes.status } };
        }
        const relatedData = await relatedRes.json();
        const existingQuotes = Array.isArray(relatedData?.data) ? relatedData.data : [];
        if (!relatedRes.ok && relatedRes.status !== 204) {
          console.error("Deal quote version lookup failed:", relatedRes.status, JSON.stringify(relatedData));
        }
        return {
          existingQuotes,
          lookup: {
            success: relatedRes.ok,
            status: relatedRes.status,
            message: zohoErrorText(relatedData),
            details: relatedRes.ok ? undefined : relatedData,
          },
        };
      } catch (e) {
        console.error("Deal quote version lookup exception:", e);
        return { existingQuotes: [], lookup: { success: false, error: e.message } };
      }
    };
    const getDealQuoteVersion = async (id) => {
      const result = await getDealQuotes(id);
      return { version: result.existingQuotes.length + 1, existingQuotes: result.existingQuotes, lookup: result.lookup };
    };
    const getCrmQuoteDetails = async (id) => {
      if (!id) return null;
      try {
        const quoteLookupRes = await fetch(`${base}/Quotes/${id}?fields=id,Quote_Number,Subject,Quote_Event_Type,Deal_Name,Approval_Status,Quote_Stage,Approved_Date,Approved_By`, { headers });
        const quoteLookupData = await quoteLookupRes.json();
        if (!quoteLookupRes.ok) {
          console.error("CRM Quote detail lookup failed:", quoteLookupRes.status, JSON.stringify(quoteLookupData));
          return null;
        }
        return quoteLookupData?.data?.[0] || null;
      } catch (e) {
        console.error("CRM Quote detail lookup exception:", e);
        return null;
      }
    };
    const getCurrentCatalystUser = async () => {
      try {
        return normalizeCatalystUser(await catalystApp.userManagement().getCurrentUser());
      } catch (e) {
        console.error("Catalyst current user lookup failed:", e);
        return null;
      }
    };
    const resolveCrmUserByEmail = async (email) => {
      const normalizedEmail = cleanText(email, 255).toLowerCase();
      if (!normalizedEmail) return { userId: null, user: null, error: "No approver email was provided." };

      const attempts = [];
      for (const type of ["ActiveUsers", "AllUsers", "CurrentUser"]) {
        const usersRes = await fetch(`https://www.zohoapis.com/crm/v8/users?type=${type}`, { headers });
        const usersData = await usersRes.json();
        const users = Array.isArray(usersData?.users) ? usersData.users : [];
        const seenEmails = users.map(user => String(user.email || "").toLowerCase()).filter(Boolean);
        const match = users.find(user => String(user.email || "").toLowerCase() === normalizedEmail);
        attempts.push({
          type,
          ok: usersRes.ok,
          status: usersRes.status,
          message: zohoErrorText(usersData),
          seenEmails,
          details: usersRes.ok ? undefined : usersData,
        });
        if (usersRes.ok && match?.id) {
          return { userId: match.id, user: match, error: "", attempts };
        }
      }

      const failedAttempt = attempts.find(attempt => !attempt.ok);
      if (failedAttempt) {
        return {
          userId: null,
          user: null,
          status: failedAttempt.status,
          error: `CRM users lookup failed while searching for ${normalizedEmail}: ${failedAttempt.message || `HTTP ${failedAttempt.status}`}.`,
          attempts,
        };
      }

      return {
        userId: null,
        user: null,
        error: `No CRM user email matched ${normalizedEmail}.`,
        attempts,
      };
    };
    const resolveCrmUserByName = async (name) => {
      const normalizedName = cleanText(name, 255).toLowerCase();
      if (!normalizedName) return { userId: null, user: null, error: "No sales representative was provided." };

      const attempts = [];
      for (const type of ["ActiveUsers", "AllUsers"]) {
        const usersRes = await fetch(`https://www.zohoapis.com/crm/v8/users?type=${type}`, { headers });
        const usersData = await usersRes.json();
        const users = Array.isArray(usersData?.users) ? usersData.users : [];
        const match = users.find(user => {
          const candidate = cleanText(user.full_name || user.name || "", 255).toLowerCase();
          return candidate === normalizedName;
        });
        attempts.push({
          type,
          ok: usersRes.ok,
          status: usersRes.status,
          message: zohoErrorText(usersData),
          details: usersRes.ok ? undefined : usersData,
        });
        if (usersRes.ok && match?.id) return { userId: match.id, user: match, error: "", attempts };
      }

      const failedAttempt = attempts.find(attempt => !attempt.ok);
      return {
        userId: null,
        user: null,
        status: failedAttempt?.status,
        error: failedAttempt
          ? `CRM users lookup failed while assigning ${name}: ${failedAttempt.message || `HTTP ${failedAttempt.status}`}.`
          : `No active CRM user matched the selected Sales Representative, ${name}.`,
        attempts,
      };
    };
    const dealId = body.crmDealId || body.crmAccountId || null;
    let contactId = body.crmContactId || null;
    let accountId = null;
    let dealName = "";
    let dealStage = "";

    if (dealId) {
      try {
        const deal = await readCrmDeal(fetch, base, headers, dealId);
        dealName = deal?.Deal_Name || "";
        dealStage = deal?.Stage || "";
        accountId = deal?.Account_Name?.id || null;
        contactId = contactId || deal?.Contact_Name?.id || null;
      } catch (e) {
        console.error("Deal lookup for Quote association failed:", e);
        return res.status(e.status || 502).json({success:false,code:e.code || "CRM_DEAL_LOOKUP_FAILED",error:e.message});
      }
    }

    const salesRepresentative = cleanText(body.salesRepresentative || "", 255);
    let dealOwnerUpdate = { success: false, skipped: true, reason: "No sales representative was selected." };
    if (dealId && salesRepresentative) {
      const ownerLookup = await resolveCrmUserByName(salesRepresentative);
      if (!ownerLookup.userId) {
        return res.status(422).json({
          success: false,
          error: ownerLookup.error,
          dealOwnerUpdate: { success: false, salesRepresentative, lookup: ownerLookup },
        });
      }

      const ownerUpdateRes = await fetch(`${base}/Deals/${dealId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ data: [{ Owner: { id: ownerLookup.userId } }] }),
      });
      const ownerUpdateData = await ownerUpdateRes.json();
      const ownerUpdated = ownerUpdateRes.ok && ownerUpdateData?.data?.[0]?.status === "success";
      dealOwnerUpdate = {
        success: ownerUpdated,
        skipped: false,
        salesRepresentative,
        ownerId: ownerLookup.userId,
        status: ownerUpdateRes.status,
        message: zohoErrorText(ownerUpdateData),
        details: ownerUpdateData,
      };
      if (!ownerUpdated) {
        return res.status(422).json({
          success: false,
          error: `Could not assign ${salesRepresentative} as the CRM Deal Owner: ${dealOwnerUpdate.message || "CRM rejected the Owner update"}.`,
          dealOwnerUpdate,
        });
      }
    }

    if (!accountId && body.crmAccountId && body.crmAccountId !== dealId) {
      accountId = body.crmAccountId;
    }

    if (!accountId && body.customerName) {
      const searchRes = await fetch(
        `${base}/Accounts/search?criteria=(Account_Name:equals:${encodeURIComponent(body.customerName)})&fields=id`,
        { headers }
      );
      const searchData = await searchRes.json();
      accountId = searchData?.data?.[0]?.id ?? null;
    }

    if (!accountId) {
      const createRes = await fetch(`${base}/Accounts`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: [{ Account_Name: body.customerName }] }),
      });
      const createData = await createRes.json();
      accountId = createData?.data?.[0]?.details?.id ?? null;
    }

    if (!contactId && body.email) {
      const contactSearch = await fetch(
        `${base}/Contacts/search?criteria=(Email:equals:${encodeURIComponent(body.email)})&fields=id`,
        { headers }
      );
      const contactData = await contactSearch.json();
      contactId = contactData?.data?.[0]?.id ?? null;

      if (!contactId) {
        const createContact = await fetch(`${base}/Contacts`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            data: [{
              Last_Name: body.contactName || body.customerName,
              Email: body.email,
              Phone: body.phone,
              Account_Name: { id: accountId },
            }],
          }),
        });
        const newContact = await createContact.json();
        contactId = newContact?.data?.[0]?.details?.id ?? null;
      }
    }

    const productCodeForLine = (line) => {
      const explicit = cleanText(line.productCode || line.crmProductCode || "", 80).toUpperCase();
      if (explicit) return explicit;

      const desc = cleanText(line.description || "", 500).toLowerCase();
      if (desc.includes("project setup") || desc.includes("quality assurance")) return "SETUP";
      if (desc.includes("palletization") || desc.includes("outbound")) return "OUTBOUND-PALLET";
      if (desc.startsWith("product filling") || desc.includes("intake")) return "COPACK-PRIMARY";
      if (desc.startsWith("secondary packout")) return "COPACK-SECONDARY";
      if (desc.includes("inner") || desc.includes("case pack")) return "COPACK-INNERS";
      if (desc.includes("shipper")) return "COPACK-SHIPPERS";
      return "PROCESS";
    };

    const productCache = new Map();
    const getProductByCode = async (code) => {
      const normalizedCode = cleanText(code, 80).toUpperCase();
      if (productCache.has(normalizedCode)) return productCache.get(normalizedCode);

      const criteria = encodeURIComponent(`(Product_Code:equals:${normalizedCode})`);
      const productsRes = await fetch(
        `${base}/Products/search?criteria=${criteria}&fields=id,Product_Name,Product_Code`,
        { headers }
      );
      const productsData = await productsRes.json();
      const product = productsData?.data?.[0] || null;
      if (!productsRes.ok || !product?.id) {
        const missing = {
          code: normalizedCode,
          status: productsRes.status,
          message: zohoErrorText(productsData),
          details: productsData,
        };
        productCache.set(normalizedCode, null);
        throw Object.assign(new Error(`Missing CRM Product with Product Code ${normalizedCode}`), { crmProductLookup: missing });
      }

      productCache.set(normalizedCode, product);
      return product;
    };

    const rawLineItems = Array.isArray(body.lineItems) ? body.lineItems : [];
    const quoteLineItems = [];
    for (let idx = 0; idx < rawLineItems.length; idx += 1) {
      const line = rawLineItems[idx] || {};
      const quantity = Math.max(asNumber(line.quantity, 1), 1);
      const unitPrice = asNumber(line.unitPrice, quantity > 0 ? asNumber(line.total, 0) / quantity : asNumber(line.total, 0));
      const productCode = productCodeForLine(line);
      const product = body.crmProductId ? { id: body.crmProductId } : await getProductByCode(productCode);
      quoteLineItems.push({
        product: { id: product.id },
        quantity,
        list_price: unitPrice,
        product_description: cleanText(line.description, 2000),
      });
    }

    if (quoteLineItems.length === 0) {
      const total = asNumber(body.adjustedRevenue || body.totalRevenue, 0);
      const product = body.crmProductId ? { id: body.crmProductId } : await getProductByCode("COPACK-PRIMARY");
      quoteLineItems.push({
        product: { id: product.id },
        quantity: 1,
        list_price: total,
        product_description: cleanText(body.productName || "JDI Quote", 2000),
      });
    }

    let quotePdfUpload = null;
    let quotePdfAttachment = null;
    let quotePdfFieldPayload = null;

    const closingDate = new Date(
      Date.now() + (body.leadTimeWeeks || 4) * 7 * 24 * 60 * 60 * 1000
    ).toISOString().split("T")[0];

    const productLabel = cleanText(body.productName || body.customerName || dealName || "Quote", 160);
    let requestedCrmQuoteId = cleanText(body.crmQuoteId || "", 100);
    const appQuoteId = cleanText(body.quoteId || "", 100);
    if (!requestedCrmQuoteId && /^\d+$/.test(appQuoteId)) {
      try {
        const savedRows = await catalystApp.zcql().executeZCQLQuery(
          `SELECT quote_data FROM Quotes WHERE ROWID = ${appQuoteId}`
        );
        const savedValue = savedRows?.[0]?.Quotes?.quote_data;
        const savedData = decodeQuoteData(savedValue);
        requestedCrmQuoteId = cleanText(savedData?.crmQuoteId || "", 100);
      } catch (e) {
        console.error("Could not recover CRM Quote ID from saved quote:", e);
      }
    }
    if (!requestedCrmQuoteId && /^\d+$/.test(appQuoteId) && dealId) {
      const dealQuoteResult = await getDealQuotes(dealId);
      const identityMarker = `App Draft ID: ${appQuoteId}`;
      const matchingQuotes = dealQuoteResult.existingQuotes
        .filter((quote) => String(quote.Description || "").includes(identityMarker))
        .sort((a, b) => new Date(a.Created_Time || 0).getTime() - new Date(b.Created_Time || 0).getTime());
      requestedCrmQuoteId = cleanText(matchingQuotes[0]?.id || "", 100);
    }
    const existingCrmQuote = requestedCrmQuoteId ? await getCrmQuoteDetails(requestedCrmQuoteId) : null;
    if (requestedCrmQuoteId && !existingCrmQuote?.id) {
      return res.status(404).json({
        success: false,
        error: "The linked CRM Quote no longer exists. Clear the archived link or use Save New before sending another quote.",
      });
    }
    const isUpdatingExisting = !!existingCrmQuote?.id;
    const { version: nextDealQuoteVersion, existingQuotes, lookup: existingQuoteLookup } = await getDealQuoteVersion(dealId);
    const requestedQuoteVersion = asNumber(body.quoteVersion, 0);
    const quoteVersion = requestedQuoteVersion > 0
      ? requestedQuoteVersion
      : isUpdatingExisting ? 1 : nextDealQuoteVersion;
    const quoteEventType = isUpdatingExisting
      ? cleanText(existingCrmQuote.Quote_Event_Type || "", 100) || (existingQuotes.length <= 1 ? "First Quote" : "Additional Quote")
      : existingQuotes.length === 0 ? "First Quote" : "Additional Quote";
    const stagesThatShouldNotAutoMove = ["Quote Created", "Quote Sent", "Invoice Sent", "Final Review", "Closed/Won", "Closed Won", "Closed Lost", "Closed-Lost to Competition"];
    const pdfDownloadUrlFieldApiName = cleanText(body.pdfDownloadUrlFieldApiName || "PDF_Download_URL", 100);
    const appQuotePdfDownloadUrl = body.quoteId && pdfDownloadUrlFieldApiName
      ? publicApiUrl(req, `/crm/quote-pdf-by-app-quote?appQuoteId=${encodeURIComponent(cleanText(body.quoteId, 100))}`)
      : "";
    const dealUrl = dealId
      ? `https://crm.zoho.com/crm/org${CRM_ORG_ID}/tab/Potentials/${encodeURIComponent(cleanText(dealId, 100))}`
      : "";
    const ppuDenominatorLabel = Math.round(asNumber(body.ppuDenominator, 0)).toLocaleString("en-US");
    const generatedQuoteName = [
      cleanNamePart(productLabel),
      ...(cleanText(body.productSku || "", 120) ? [cleanNamePart(body.productSku)] : []),
      cleanNamePart(ppuDenominatorLabel),
      cleanNamePart(body.customerName || dealName || "Customer"),
      formatDatePart(),
      `v${quoteVersion}`,
    ].filter(Boolean).join("_");
    const humanQuoteName = isUpdatingExisting
      ? cleanText(body.quoteName || existingCrmQuote.Subject || generatedQuoteName, 255)
      : cleanText(body.quoteName || generatedQuoteName, 255);
    const initialSubject = cleanText(humanQuoteName, 255);
    const approvalTransition = approvalPatch(existingCrmQuote,body.approvalStatus,body.approvalChangeRequested===true);
    const approvalStatus = approvalTransition.internal;
    const approvalDate = body.approvalDate ? new Date(body.approvalDate).toISOString() : null;
    const revisionOfCrmQuoteId = cleanText(body.revisionOfCrmQuoteId || "", 100);
    const revisionOfCrmQuoteNumber = cleanText(body.revisionOfCrmQuoteNumber || "", 100);
    const currentCatalystUser = await getCurrentCatalystUser();
    const approvalBy = cleanText(body.approvalBy || currentCatalystUser?.name || "", 255);
    const approvalByEmail = cleanText(body.approvalByEmail || currentCatalystUser?.email || "", 255).toLowerCase();
    let approvalByCrmUserId = cleanText(body.approvalByCrmUserId || "", 100);
    let approvalUserLookup = null;
    if (!approvalByCrmUserId) {
      approvalUserLookup = await resolveCrmUserByEmail(approvalByEmail);
      approvalByCrmUserId = approvalUserLookup.userId || "";
    }
    const crmQuotePayload = {
      Subject: initialSubject,
      Account_Name: { id: accountId },
      Contact_Name: contactId ? { id: contactId } : undefined,
      Deal_Name: dealId ? { id: dealId } : undefined,
      Owner: approvalByCrmUserId ? { id: approvalByCrmUserId } : undefined,
      ...approvalTransition.fields,
      Quote_Event_Type: quoteEventType,
      Valid_Till: closingDate,
      Product_Details: quoteLineItems,
      ...(appQuotePdfDownloadUrl ? { [pdfDownloadUrlFieldApiName]: appQuotePdfDownloadUrl } : {}),
      ...(quotePdfFieldPayload || {}),
      Description: [
        `App Draft ID: ${body.quoteId || "DRAFT"}`,
        `Quote Version: v${quoteVersion}`,
        revisionOfCrmQuoteId ? `Revision Of CRM Quote ID: ${revisionOfCrmQuoteId}` : "",
        revisionOfCrmQuoteNumber ? `Revision Of CRM Quote Number: ${revisionOfCrmQuoteNumber}` : "",
        `Brand: ${body.brand}`,
        `Product: ${body.productName}`,
        dealUrl ? `Deal URL: ${dealUrl}` : "",
        `Project Type: ${body.projectType}`,
        `Total Revenue: ${body.adjustedRevenue || body.totalRevenue || 0}`,
        `Our Cost: ${body.ourCost}`,
        `Margin: ${body.marginPercent}%`,
        body.leadTimeWeeks != null && body.leadTimeWeeks !== "" ? `Lead Time: ${body.leadTimeWeeks} wks` : "",
      ].filter(Boolean).join("\n"),
    };
    const quoteRes = await fetch(isUpdatingExisting ? `${base}/Quotes/${requestedCrmQuoteId}` : `${base}/Quotes`, {
      method: isUpdatingExisting ? "PUT" : "POST",
      headers,
      body: JSON.stringify({
        data: [crmQuotePayload],
      }),
    });
    const quoteData = await quoteRes.json();
    const quoteId = quoteData?.data?.[0]?.details?.id || (isUpdatingExisting ? requestedCrmQuoteId : "");

    if (!quoteRes.ok || !quoteId || quoteData?.data?.[0]?.status !== "success") {
      console.error("CRM Quote create failed:", quoteRes.status, JSON.stringify(quoteData));
      return res.status(quoteRes.status || 500).json({
        success: false,
        error: quoteData?.data?.[0]?.message || quoteData?.message || `Failed to ${isUpdatingExisting ? "update" : "create"} CRM Quote`,
        details: quoteData,
      });
    }

    const createdQuote = await getCrmQuoteDetails(quoteId);
    const postCreateDealQuotes = await getDealQuotes(dealId);
    const quotesOtherThanThisOne = postCreateDealQuotes.existingQuotes.filter((quote) => String(quote.id || "") !== String(quoteId));
    const isFirstQuoteForDeal = dealId && quotesOtherThanThisOne.length === 0;
    const resolvedQuoteEventType = isFirstQuoteForDeal ? "First Quote" : quoteEventType;
    const shouldMoveDealToQuoteCreated = !isUpdatingExisting && isFirstQuoteForDeal && !stagesThatShouldNotAutoMove.includes(dealStage);
    let dealStageUpdate = null;
    if (shouldMoveDealToQuoteCreated) {
      try {
        const stageUpdateRes = await fetch(`${base}/Deals/${dealId}`, {
          method: "PUT",
          headers,
          body: JSON.stringify({
            data: [{
              Stage: "Quote Created",
            }],
          }),
        });
        const stageUpdateData = await stageUpdateRes.json();
        dealStageUpdate = {
          success: stageUpdateRes.ok && stageUpdateData?.data?.[0]?.status === "success",
          previousStage: dealStage,
          stage: "Quote Created",
          status: stageUpdateRes.status,
          message: zohoErrorText(stageUpdateData),
          firstQuoteForDeal: !!isFirstQuoteForDeal,
          preCreateQuoteCount: existingQuotes.length,
          postCreateOtherQuoteCount: quotesOtherThanThisOne.length,
          details: stageUpdateData,
        };
      } catch (e) {
        console.error("CRM Deal stage update failed:", e);
        dealStageUpdate = {
          success: false,
          previousStage: dealStage,
          stage: "Quote Created",
          error: e.message,
          firstQuoteForDeal: !!isFirstQuoteForDeal,
          preCreateQuoteCount: existingQuotes.length,
          postCreateOtherQuoteCount: quotesOtherThanThisOne.length,
        };
      }
    } else {
      dealStageUpdate = {
        success: false,
        skipped: true,
        reason: !dealId
          ? "No deal was linked."
          : !isFirstQuoteForDeal
            ? "Deal already had other quotes."
            : `Deal stage '${dealStage || "unknown"}' should not be auto-moved.`,
        previousStage: dealStage,
        firstQuoteForDeal: !!isFirstQuoteForDeal,
        preCreateQuoteCount: existingQuotes.length,
        preCreateLookup: existingQuoteLookup,
        postCreateQuoteCount: postCreateDealQuotes.existingQuotes.length,
        postCreateOtherQuoteCount: quotesOtherThanThisOne.length,
        postCreateLookup: postCreateDealQuotes.lookup,
      };
    }
    const quoteNumber = cleanText(createdQuote?.Quote_Number || quoteId, 100);
    const displayQuoteNumber = quoteNumber.length > 8 && /^\d+$/.test(quoteNumber)
      ? quoteNumber.slice(-6)
      : quoteNumber;
    const officialSubject = cleanText(humanQuoteName, 255);

    let approvalStatusUpdate = null;
    try {
      const updateApprovalFields = async (payload, label) => {
        const updateRes = await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`, {
          method: "PUT",
          headers,
          body: JSON.stringify({ data: [payload] }),
        });
        const updateData = await updateRes.json();
        return {
          label,
          payload,
          success: updateRes.ok && updateData?.data?.[0]?.status === "success",
          status: updateRes.status,
          message: zohoErrorText(updateData),
          details: updateData,
        };
      };

      const attempts = [];
      // The primary Quote write already applied the approval transition atomically.

      if (body.approvalChangeRequested===true && ["Approved","Rejected"].includes(approvalStatus) && !approvalByCrmUserId) {
        throw Object.assign(
          new Error(approvalUserLookup?.error || `No CRM user was found for approver ${approvalByEmail || approvalBy || "unknown"}.`),
          { approvalUserLookup }
        );
      }

      if (body.approvalChangeRequested===true && ["Approved","Rejected"].includes(approvalStatus)) {
        const formattedApprovalDate = formatZohoDateTime(approvalDate);
        if (formattedApprovalDate) {
          attempts.push(await updateApprovalFields({ Approved_Date: formattedApprovalDate }, "Approved_Date"));
        }
        attempts.push(await updateApprovalFields({ Approved_By: { id: approvalByCrmUserId } }, "Approved_By"));
      }

      const failedAttempt = attempts.find((attempt) => !attempt.success);
      approvalStatusUpdate = {
        success: !failedAttempt,
        status: failedAttempt?.status || 200,
        approvalUserLookup,
        message: failedAttempt ? `${failedAttempt.label}: ${failedAttempt.message || "CRM rejected the field value"}` : "",
        attempts,
      };
    } catch (e) {
      console.error("CRM Quote approval status update failed:", e);
      approvalStatusUpdate = { success: false, error: e.message, approvalUserLookup: e.approvalUserLookup || approvalUserLookup };
    }

    if (quotePdfFieldPayload && quotePdfUpload?.fileId) {
      const updateRes = await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          data: [quotePdfFieldPayload],
        }),
      });
      const updateData = await updateRes.json();
      quotePdfUpload = {
        ...quotePdfUpload,
        stage: "quote-field-update",
        updateSuccess: updateRes.ok && updateData?.data?.[0]?.status === "success",
        updateStatus: updateRes.status,
        updateDetails: updateData,
      };
    }

    const pdfDownloadUrl = publicApiUrl(req, `/crm/quote-pdf?quoteId=${encodeURIComponent(quoteId)}`);
    let pdfDownloadUrlUpdate = null;
    if (pdfDownloadUrlFieldApiName) {
      try {
        const urlUpdateRes = await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`, {
          method: "PUT",
          headers,
          body: JSON.stringify({
            data: [{
              Subject: officialSubject,
              Quote_Event_Type: resolvedQuoteEventType,
              [pdfDownloadUrlFieldApiName]: pdfDownloadUrl,
            }],
          }),
        });
        const urlUpdateData = await urlUpdateRes.json();
        pdfDownloadUrlUpdate = {
          success: urlUpdateRes.ok && urlUpdateData?.data?.[0]?.status === "success",
          fieldApiName: pdfDownloadUrlFieldApiName,
          status: urlUpdateRes.status,
          message: zohoErrorText(urlUpdateData),
          details: urlUpdateData,
        };
      } catch (e) {
        console.error("CRM Quote PDF URL update failed:", e);
        pdfDownloadUrlUpdate = { success: false, fieldApiName: pdfDownloadUrlFieldApiName, error: e.message };
      }
    }

    res.json({
      success: true,
      operation: isUpdatingExisting ? "updated" : "created",
      quoteId,
      quoteNumber,
      displayQuoteNumber,
      displayQuoteLabel: humanQuoteName,
      quoteVersion,
      quoteEventType: resolvedQuoteEventType,
      officialSubject,
      existingQuoteCount: quotesOtherThanThisOne.length,
      dealStageUpdate,
      dealOwnerUpdate,
      dealUrl,
      dealId,
      accountId,
      contactId,
      quotePdfUpload,
      quotePdfAttachment,
      pdfDownloadUrl,
      pdfDownloadUrlUpdate,
      approvalStatusUpdate,
      ...approvalView({...existingCrmQuote,...approvalTransition.fields}),
    });
  } catch (err) {
    console.error("CRM push error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/crm/upload-quote-pdf", async (req, res) => {
  try {
    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const headers = { ...credentials.headers, "Content-Type": "application/json" };
    const base = "https://www.zohoapis.com/crm/v2";
    const body = req.body || {};
    const cleanText = (value, max = 255) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
    const zohoErrorText = (payload) => {
      const first = payload?.data?.[0];
      return first?.message || first?.code || payload?.message || payload?.code || "";
    };

    const quoteId = cleanText(body.quoteId || "", 100);
    if (!quoteId) return res.status(400).json({ success: false, error: "quoteId is required" });
    if (!body.quotePdf?.base64) return res.status(400).json({ success: false, error: "quotePdf.base64 is required" });

    const quoteNumber = cleanText(body.quoteNumber || quoteId, 100);
    const pdfFieldApiName = cleanText(body.quotePdf.fieldApiName || "Quote_PDF", 100);
    const pdfDownloadUrlFieldApiName = cleanText(body.pdfDownloadUrlFieldApiName || "PDF_Download_URL", 100);
    const fallbackName = `${quoteNumber}-${body.productName || body.customerName || "quote"}.pdf`;
    const filename = cleanText(body.quotePdf.filename || fallbackName, 180) || "quote.pdf";
    const contentType = body.quotePdf.contentType || "application/pdf";
    const fileBuffer = Buffer.from(String(body.quotePdf.base64), "base64");

    const uploadMultipart = async (url, boundaryPrefix) => {
      const boundary = `----${boundaryPrefix}${Date.now().toString(36)}`;
      const multipartHead = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${filename.replace(/"/g, "")}"\r\n` +
        `Content-Type: ${contentType}\r\n\r\n`
      );
      const multipartTail = Buffer.from(`\r\n--${boundary}--\r\n`);
      const multipartBody = Buffer.concat([multipartHead, fileBuffer, multipartTail]);
      return fetch(url, {
        method: "POST",
        headers: {
          ...credentials.headers,
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
        },
        body: multipartBody,
      });
    };

    const fileRes = await uploadMultipart("https://www.zohoapis.com/crm/v8/files", "jdiquote");
    const fileData = await fileRes.json();
    const fileId = fileData?.data?.[0]?.details?.id
      || fileData?.data?.[0]?.details?.file_id
      || fileData?.data?.[0]?.File_Id__s;
    const quotePdfUpload = {
      success: fileRes.ok && !!fileId,
      stage: "file-upload",
      fieldApiName: pdfFieldApiName,
      fileId,
      status: fileRes.status,
      message: zohoErrorText(fileData),
      details: fileData,
    };

    let quotePdfAttachment = null;
    const attachmentRes = await uploadMultipart(`${base}/Quotes/${quoteId}/Attachments`, "jdiattach");
    const attachmentData = await attachmentRes.json();
    const attachmentId = attachmentData?.data?.[0]?.details?.id;
    quotePdfAttachment = {
      success: attachmentRes.ok && !!attachmentId,
      status: attachmentRes.status,
      attachmentId,
      filename,
      message: zohoErrorText(attachmentData),
      details: attachmentData,
    };

    let quotePdfFieldUpdate = null;
    if (fileId) {
      const updateRes = await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          data: [{
            [pdfFieldApiName]: [{ File_Id__s: fileId }],
          }],
        }),
      });
      const updateData = await updateRes.json();
      quotePdfFieldUpdate = {
        success: updateRes.ok && updateData?.data?.[0]?.status === "success",
        status: updateRes.status,
        message: zohoErrorText(updateData),
        details: updateData,
      };
    }

    const pdfDownloadUrl = publicApiUrl(req, `/crm/quote-pdf?quoteId=${encodeURIComponent(quoteId)}`);
    let pdfDownloadUrlUpdate = null;
    if (pdfDownloadUrlFieldApiName) {
      const urlUpdateRes = await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          data: [{
            [pdfDownloadUrlFieldApiName]: pdfDownloadUrl,
          }],
        }),
      });
      const urlUpdateData = await urlUpdateRes.json();
      pdfDownloadUrlUpdate = {
        success: urlUpdateRes.ok && urlUpdateData?.data?.[0]?.status === "success",
        fieldApiName: pdfDownloadUrlFieldApiName,
        status: urlUpdateRes.status,
        message: zohoErrorText(urlUpdateData),
        details: urlUpdateData,
      };
    }

    return res.json({
      success: quotePdfUpload.success || quotePdfAttachment.success,
      quoteId,
      quoteNumber,
      quotePdfUpload,
      quotePdfFieldUpdate,
      quotePdfAttachment,
      pdfDownloadUrl,
      pdfDownloadUrlUpdate,
    });
  } catch (err) {
    console.error("CRM PDF upload error:", err);
    return res.status(500).json({ success: false, error: err.message || "Failed to upload Quote PDF" });
  }
});

app.all("/crm/shopify/create-invoice", async (req, res) => {
  const quoteIdForFailure = cleanBasicText(req.body?.quoteId || req.query?.quoteId || "", 100);
  try {
    const shopDomain = cleanBasicText(process.env.SHOPIFY_SHOP_DOMAIN || "bakell-llc.myshopify.com", 120);
    const configuredShopifyToken = cleanBasicText(process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || "", 500);
    const shopifyClientId = cleanBasicText(process.env.SHOPIFY_CLIENT_ID || "", 500);
    const shopifyClientSecret = cleanBasicText(process.env.SHOPIFY_CLIENT_SECRET || "", 1000);
    const apiVersion = cleanBasicText(process.env.SHOPIFY_API_VERSION || "2026-07", 20);
    const getShopifyAccessToken = async () => {
      if (configuredShopifyToken) return configuredShopifyToken;
      if (!shopifyClientId || !shopifyClientSecret) {
        throw new Error("Shopify credentials are not configured in Catalyst. Add SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET, or SHOPIFY_ADMIN_ACCESS_TOKEN.");
      }

      const tokenRes = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: shopifyClientId,
          client_secret: shopifyClientSecret,
        }),
      });
      const tokenText = await tokenRes.text();
      let tokenData = null;
      try {
        tokenData = tokenText ? JSON.parse(tokenText) : null;
      } catch {
        tokenData = null;
      }
      if (!tokenRes.ok || !tokenData?.access_token) {
        const details = tokenData?.error_description || tokenData?.error || tokenText || `HTTP ${tokenRes.status}`;
        throw new Error(`Shopify access token request failed: ${details}`);
      }
      return cleanBasicText(tokenData.access_token, 500);
    };
    const shopifyToken = await getShopifyAccessToken();

    const quoteId = quoteIdForFailure;
    if (!quoteId) return res.status(400).json({ success: false, error: "quoteId is required" });

    const catalystApp = catalyst.initialize(req);
    const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
    const crmHeaders = { ...credentials.headers, "Content-Type": "application/json" };
    const crmBase = "https://www.zohoapis.com/crm/v2";
    const crmV8Base = "https://www.zohoapis.com/crm/v8";

    const zohoErrorText = (payload) => {
      const first = payload?.data?.[0];
      return first?.message || first?.code || payload?.message || payload?.code || "";
    };
    const readResponsePayload = async (response) => {
      const text = await response.text();
      if (!text) return { data: null, text: "" };
      try {
        return { data: JSON.parse(text), text };
      } catch (e) {
        return { data: null, text };
      }
    };
    const updateQuoteShopifyFields = async (fields) => {
      const updateRes = await fetch(`${crmV8Base}/Quotes/${quoteId}`, {
        method: "PUT",
        headers: crmHeaders,
        body: JSON.stringify({ data: [fields] }),
      });
      const { data: updateData, text: updateText } = await readResponsePayload(updateRes);
      return {
        success: updateRes.ok && updateData?.data?.[0]?.status === "success",
        status: updateRes.status,
        message: zohoErrorText(updateData) || updateText.slice(0, 500),
        details: updateData || updateText,
      };
    };
    const failAndWrite = async (message, details = {}) => {
      const update = await updateQuoteShopifyFields({
        Shopify_Invoice_Status: "Failed",
        Shopify_Invoice_Error: cleanBasicText(message, 4000),
      });
      return res.status(400).json({ success: false, error: message, details, crmUpdate: update });
    };

    const quoteRes = await fetch(
      `${crmBase}/Quotes/${quoteId}?fields=id,Subject,Quote_Number,Account_Name,Contact_Name,Product_Details,Grand_Total`,
      { headers: credentials.headers }
    );
    const { data: quoteData, text: quoteText } = await readResponsePayload(quoteRes);
    const quote = quoteData?.data?.[0];
    if (!quoteRes.ok || !quote) {
      return failAndWrite(`Could not fetch CRM quote ${quoteId}: ${zohoErrorText(quoteData) || quoteText.slice(0, 500) || `HTTP ${quoteRes.status}`}`, quoteData || quoteText);
    }

    const quoteSubject = cleanBasicText(quote.Subject || `CRM Quote ${quoteId}`, 255);
    const productDetails = Array.isArray(quote.Product_Details) ? quote.Product_Details : [];
    if (productDetails.length === 0) {
      return failAndWrite("No quoted items were found on this CRM quote.");
    }

    let contactEmail = "";
    let customerName = cleanBasicText(quote.Account_Name?.name || "", 255);
    if (quote.Contact_Name?.id) {
      try {
        const contactRes = await fetch(`${crmBase}/Contacts/${quote.Contact_Name.id}?fields=id,Email,Full_Name,First_Name,Last_Name`, { headers: credentials.headers });
        const { data: contactData } = await readResponsePayload(contactRes);
        const contact = contactData?.data?.[0];
        contactEmail = cleanBasicText(contact?.Email || "", 255);
      } catch (e) {
        console.error("CRM contact lookup for Shopify invoice failed:", e);
      }
    }

    const shopifyHeaders = {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": shopifyToken,
    };
    const draftOrderUrl = `https://${shopDomain}/admin/api/${apiVersion}/draft_orders.json`;

    const lineItems = [];
    const missingSkus = [];
    for (const line of productDetails) {
      const product = line.product || line.Product_Name || {};
      const sku = cleanBasicText(product.Product_Code || line.Product_Code || "", 100);
      const productName = cleanBasicText(product.name || line.product_name || "Quoted item", 255);
      const description = cleanBasicText(line.product_description || productName, 1000);
      const quantity = Math.max(Number(line.quantity || line.Quantity || 1) || 1, 1);
      const lineTotal = Number(
        line.total_after_discount
        || line.Total_After_Discount
        || line.net_total
        || line.Net_Total
        || line.total
        || line.Total
        || 0
      ) || 0;
      const candidatePrices = [
        Number(line.list_price || line.List_Price || 0),
        Number(line.unit_price || line.Unit_Price || 0),
        lineTotal > 0 && quantity > 0 ? lineTotal / quantity : 0,
      ];
      const price = candidatePrices.find(value => Number.isFinite(value) && value > 0) || 0;

      if (!sku) {
        missingSkus.push(`Missing SKU for ${description}`);
        continue;
      }

      if (price <= 0) {
        missingSkus.push(`Missing quote price for SKU ${sku}`);
        continue;
      }

      lineItems.push({
        title: description || productName,
        quantity,
        price: price.toFixed(2),
        sku,
        requires_shipping: true,
        taxable: false,
        properties: [
          { name: "CRM Quote Line", value: description },
          { name: "CRM SKU", value: sku },
          { name: "CRM Product", value: productName },
        ],
      });
    }

    if (missingSkus.length > 0) {
      return failAndWrite(missingSkus.join("; "), { missingSkus });
    }

    const draftOrderPayload = {
      draft_order: {
        line_items: lineItems,
        email: contactEmail || undefined,
        note: "",
        tags: ["Zoho CRM Quote", customerName, quote.Quote_Number || quoteId].filter(Boolean).join(", "),
        note_attributes: [
          { name: "CRM Quote ID", value: quoteId },
          { name: "CRM Quote Number", value: cleanBasicText(quote.Quote_Number || "", 100) },
          { name: "CRM Quote Subject", value: quoteSubject },
        ],
      },
    };

    const draftRes = await fetch(draftOrderUrl, {
      method: "POST",
      headers: shopifyHeaders,
      body: JSON.stringify(draftOrderPayload),
    });
    const { data: draftData, text: draftText } = await readResponsePayload(draftRes);
    const draftOrder = draftData?.draft_order;
    if (!draftRes.ok || !draftOrder?.id) {
      return failAndWrite(`Shopify draft order creation failed: ${draftData?.errors ? JSON.stringify(draftData.errors) : draftText.slice(0, 1500) || `HTTP ${draftRes.status}`}`, draftData || draftText);
    }
    const shopHandle = shopDomain.replace(/\.myshopify\.com$/i, "").replace(/[^a-zA-Z0-9-]/g, "");
    const draftOrderAdminUrl = shopHandle
      ? `https://admin.shopify.com/store/${shopHandle}/draft_orders/${draftOrder.id}`
      : `https://${shopDomain}/admin/draft_orders/${draftOrder.id}`;

    const crmUpdate = await updateQuoteShopifyFields({
      Shopify_Draft_Order_ID: String(draftOrder.id || ""),
      Shopify_Draft_Order_Number: cleanBasicText(draftOrder.name || draftOrder.order_number || "", 100),
      Shopify_Invoice_URL: cleanBasicText(draftOrder.invoice_url || draftOrder.admin_graphql_api_id || "", 1000),
      Shopify_Invoice_Status: "Draft Created",
      Shopify_Invoice_Created_At: draftOrder.created_at || new Date().toISOString(),
      Shopify_Invoice_Error: "",
    });

    if (["1", "true", "yes"].includes(String(req.query?.redirect || "").toLowerCase())) {
      const safeUrl = escapeHtml(draftOrderAdminUrl);
      const safeNumber = escapeHtml(draftOrder.name || "draft order");
      const safeQuoteSubject = escapeHtml(quoteSubject);
      const safeQuoteNumber = escapeHtml(quote.Quote_Number || quoteId);
      const safeCustomerName = escapeHtml(customerName || "Not set");
      const currencyCode = escapeHtml(draftOrder.currency || quote.Currency || "USD");
      const draftTotal = Number(draftOrder.total_price || draftOrder.subtotal_price || quote.Grand_Total || 0) || 0;
      const quoteTotal = Number(quote.Grand_Total || 0) || 0;
      const formatCurrency = (value) => `$${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const safeDraftTotal = escapeHtml(formatCurrency(draftTotal));
      const safeQuoteTotal = escapeHtml(formatCurrency(quoteTotal));
      const safeLineCount = escapeHtml(String(lineItems.length));
      return res.status(200).type("html").send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Opening Shopify Draft Order</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
      main { max-width: 720px; margin: 10vh auto; padding: 28px; background: white; border: 1px solid #dbe3ef; border-radius: 10px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.12); }
      h1 { font-size: 22px; margin: 0 0 8px; }
      p { color: #475569; line-height: 1.5; margin: 0 0 18px; }
      .summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin: 18px 0; }
      .item { padding: 14px 16px; border-bottom: 1px solid #e2e8f0; }
      .item:nth-child(odd) { border-right: 1px solid #e2e8f0; }
      .item:nth-last-child(-n+2) { border-bottom: 0; }
      .label { display: block; color: #64748b; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 6px; }
      .value { display: block; font-size: 16px; font-weight: 700; overflow-wrap: anywhere; }
      .muted { color: #64748b; font-weight: 400; }
      .actions { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
      a.button { display: inline-block; color: white; background: #ef513b; text-decoration: none; padding: 11px 15px; border-radius: 6px; font-weight: 700; }
      a.secondary { color: #334155; text-decoration: none; font-weight: 700; }
      @media (max-width: 640px) {
        main { margin: 0; min-height: 100vh; border-radius: 0; box-shadow: none; }
        .summary { grid-template-columns: 1fr; }
        .item:nth-child(odd) { border-right: 0; }
        .item:nth-last-child(2) { border-bottom: 1px solid #e2e8f0; }
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Shopify draft order created</h1>
      <p>Opening ${safeNumber} in a new Shopify tab. If it does not open automatically, use the button below.</p>
      <div class="summary">
        <div class="item">
          <span class="label">Draft Order</span>
          <span class="value">${safeNumber}</span>
        </div>
        <div class="item">
          <span class="label">Draft Total</span>
          <span class="value">${safeDraftTotal} <span class="muted">${currencyCode}</span></span>
        </div>
        <div class="item">
          <span class="label">CRM Quote</span>
          <span class="value">${safeQuoteNumber}</span>
        </div>
        <div class="item">
          <span class="label">CRM Quote Total</span>
          <span class="value">${safeQuoteTotal}</span>
        </div>
        <div class="item">
          <span class="label">Customer</span>
          <span class="value">${safeCustomerName}</span>
        </div>
        <div class="item">
          <span class="label">Line Items</span>
          <span class="value">${safeLineCount}</span>
        </div>
        <div class="item" style="grid-column: 1 / -1;">
          <span class="label">Quote Name</span>
          <span class="value">${safeQuoteSubject}</span>
        </div>
      </div>
      <div class="actions">
        <a class="button" href="${safeUrl}" target="_blank" rel="noopener">Open Shopify Draft Order</a>
        <a class="secondary" href="javascript:window.close()">Close this page</a>
      </div>
    </main>
    <script>
      const shopifyUrl = ${JSON.stringify(draftOrderAdminUrl)};
      const opened = window.open(shopifyUrl, "_blank", "noopener");
      if (!opened) {
        document.querySelector("p").textContent = "Your browser blocked the new tab. Opening the Shopify draft order in this tab instead.";
        window.setTimeout(() => window.location.replace(shopifyUrl), 700);
      }
    </script>
  </body>
</html>`);
    }

    return res.json({
      success: true,
      quoteId,
      draftOrderId: draftOrder.id,
      draftOrderNumber: draftOrder.name || "",
      invoiceUrl: draftOrder.invoice_url || "",
      draftOrderAdminUrl,
      crmUpdate,
    });
  } catch (err) {
    console.error("Shopify invoice creation error:", err);
    try {
      if (quoteIdForFailure) {
        const catalystApp = catalyst.initialize(req);
        const credentials = await catalystApp.connections().getConnectionCredentials("zohocrm");
        await fetch(`https://www.zohoapis.com/crm/v8/Quotes/${quoteIdForFailure}`, {
          method: "PUT",
          headers: { ...credentials.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ data: [{ Shopify_Invoice_Status: "Failed", Shopify_Invoice_Error: cleanBasicText(err.message || "Shopify invoice creation failed.", 4000) }] }),
        });
      }
    } catch (writeErr) {
      console.error("Failed to write Shopify invoice error to CRM:", writeErr);
    }
    return res.status(500).json({ success: false, error: err.message || "Shopify invoice creation failed." });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

module.exports = app;
