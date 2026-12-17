# Bulk CRM Production release ? 2026-12-03

Catalyst deployment 56569000000616018: Deployment Successful. Production client and API hashes match the tested Development build.

Bulk now uses the shared Navbar Send to CRM action and existing CRM push, PDF upload and quote-status endpoints. It validates selected tiers, saves the worksheet, sends one line per selected SKU quantity and attaches the customer-facing Bulk PDF. Alternative tiers never accumulate in totals. Preserve CRM quote identity before PDF follow-up so repeat sends and retries update the same quote. Missing deals and incomplete selected tiers block sending. The shared deal selector has isolated Bulk bindings. Linked worksheets display actual CRM customer status and quote number. Ordinary Bulk Save stays local; only Send to CRM sends. No automatic approval changes.

CRM edit links now detect Bulk snapshots and open Bulk instead of loading Customer project context. Customer project retains its existing send flow. API skips an omitted lead-time description rather than writing undefined weeks; no cost calculations or access settings changed.

Validated 21 focused frontend tests, 2 backend route tests, TypeScript/build, Customer project desktop CRM scratch/clone/edit regression, and local/Development/Production desktop scenarios: existing saved worksheet; new worksheet; PDF-failure same-ID retry after reload; pending-cost block; missing deal/shared picker; CRM edit link. All data APIs were mocked in desktop QA; no live CRM or quote writes.

Reviewed diff: quotes-api and Web Client Hosting updated, all other entities zero changes. DevOps and Settings excluded. Production backup assets/API archives and hashes stored alongside this report.
