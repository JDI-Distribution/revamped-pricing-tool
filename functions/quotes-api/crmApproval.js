"use strict";
const INTERNAL_STATUSES = ["Draft", "Final Review", "Approved", "Rejected"];
const CUSTOMER_STATUSES = ["Quoting in progress", "Ready to send", "In review by customer", "Approved", "Rejected", "Expired"];
const normalizeInternal = value => INTERNAL_STATUSES.find(s => s === String(value || "").replace(/\s+/g, " ").trim());

// CRM owns an existing decision unless the user explicitly changes it in the tool.
// Ordinary saves must never move an approved quote back from a sales-owned state.
function approvalPatch(current, requested, explicit = false) {
  const previous = normalizeInternal(current?.Approval_Status);
  const internal = !current || explicit ? normalizeInternal(requested) || "Draft" : previous || "Draft";
  const fields = {};
  if (!current || explicit) fields.Approval_Status = internal;
  if (internal === "Draft") fields.Quote_Stage = "Quoting in progress";
  else if (internal === "Approved" && (!current || previous !== "Approved")) fields.Quote_Stage = "Ready to send";
  else if (!current) fields.Quote_Stage = "Quoting in progress";
  return { internal, customer: fields.Quote_Stage || current?.Quote_Stage || "", fields };
}
function approvalView(quote) {
  return {
    internalApprovalStatus: normalizeInternal(quote.Approval_Status) || "Draft",
    customerApprovalStatus: quote.Quote_Stage || "",
    approval: {
      status: normalizeInternal(quote.Approval_Status) || "Draft",
      decidedAt: quote.Approved_Date || "",
      decidedBy: quote.Approved_By?.name || "",
      decidedByCrmUserId: quote.Approved_By?.id || "",
      syncPending: false,
    },
  };
}
module.exports = { INTERNAL_STATUSES, CUSTOMER_STATUSES, normalizeInternal, approvalPatch, approvalView };
