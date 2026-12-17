"use strict";

// Validate the association before any owner, account, or quote writes occur.
async function readCrmDeal(fetcher, base, headers, dealId) {
  const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
  const invalid = () => fail(422, "CRM_DEAL_INVALID", "The linked CRM deal could not be found. Select the actual deal using Link CRM deal in Customer Details; typing a Deal Name does not change its CRM association.");
  if (!/^\d+$/.test(String(dealId))) throw invalid();
  let response;
  try {
    response = await fetcher(`${base}/Deals/${dealId}?fields=id,Deal_Name,Stage,Account_Name,Contact_Name`, { headers });
  } catch {
    throw fail(502, "CRM_DEAL_LOOKUP_FAILED", "Could not verify the linked CRM deal. CRM could not be reached; please retry. No CRM changes were made.");
  }
  if (response.status === 401 || response.status === 403) {
    throw fail(403, "CRM_DEAL_ACCESS_DENIED", "CRM denied access to the linked deal. Check the CRM connection and deal permissions before retrying. No CRM changes were made.");
  }
  if (response.status === 429 || response.status >= 500) {
    throw fail(503, "CRM_DEAL_LOOKUP_FAILED", "CRM is temporarily unable to verify the linked deal. Please retry later. No CRM changes were made.");
  }
  if (!response.ok || response.status === 204) throw invalid();
  let payload;
  try { payload = await response.json(); } catch {
    throw fail(502, "CRM_DEAL_LOOKUP_FAILED", "CRM returned an unreadable deal response. Please retry. No CRM changes were made.");
  }
  const deal = payload?.data?.[0];
  if (!deal?.id || String(deal.id) !== String(dealId)) throw invalid();
  return deal;
}

module.exports = { readCrmDeal };
