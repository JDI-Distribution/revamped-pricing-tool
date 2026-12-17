"use strict";
/** Role details come only from Catalyst's authenticated getCurrentUser result. */
const ADMIN_ROLES = new Set(["admin", "administrator", "super admin", "super administrator", "app admin", "app administrator"]);
function catalystUserIsAdmin(user) {
  const role = user?.role_details?.role_name;
  return typeof role === "string" && ADMIN_ROLES.has(role.trim().toLowerCase().replace(/\s+/g, " "));
}
module.exports = {catalystUserIsAdmin};
