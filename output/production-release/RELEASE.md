# Pricing tool Production release

Status: PROMOTED and source-verified. Catalyst reports Deployment Successful. Authorized by the user's production-release request on November 27, 2026.

Project: jdi-pricing-tool (56569000000131004), organization 914416811.

## Completed console action

1. Open the project in Catalyst: https://console.catalyst.zoho.com/baas/914416811/project/56569000000131004/Development
2. Settings > Environments > Deployments > Create Deployment.
3. Choose Development to Production. Commit message: Pricing tool UI and workflow release - 2026-11-27.
4. Select Web Client Hosting and Functions > quotes-api. Production's API is older and lacks quoteReads.js; the frontend and API should be released together.
5. Do not select Data Store record migration, Bulk catalog records, test records, authentication user migration, or unrelated services. Preserve Production integration credentials, allowlists and environment-specific configuration. Review the generated diff before initiating; if required schema/configuration changes are listed, inspect them rather than overwriting Production settings wholesale.
6. Generate Diff, review, then Initiate Deployment / Yes, Proceed.

## Tested release

- Entry JS: /app/assets/indexmwzfv5ct.js
- Entry CSS: /app/assets/indexmwzfv5ct.css
- Full checksums and source comparisons: release-audit.json.
- Latest focused validation: 43 tests plus Customer/Bulk desktop/mobile checks. Earlier checks covered PDF changes, removed composition controls, single-row navbar, saving and unsaved-change protection.
- No Production writes were made while preparing this release.

## Backups

- production-index.html and production-before-* contain the previous public entry assets.
- quotes-api-production-before.zip contains the pre-release Production API code.
- No quote, packaging database, authentication, or CRM records were changed or migrated.

## Verify after promotion

From the repository root:

    node output/production-release/verify.cjs

Then check authenticated access in Production: Customer and Bulk open correctly, existing quotes load, the Development badge is absent, and PDF previews work. Any save verification should use an explicitly identified test quote; do not send anything to CRM as part of release verification.

## Completed release

Deployment ID: 56569000000589002. The reviewed diff contained two updates: quotes-api and Web Client Hosting 0.0.48, with no Data Store or other component changes. Production JavaScript, CSS, index.js and quoteReads.js match the audited Development release hashes. Backups remain in this folder.
