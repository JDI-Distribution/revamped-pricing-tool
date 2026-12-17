# Bulk economics Production release ? 2026-12-03

Catalyst deployment 56569000000616014: Deployment Successful.

Economics and Summary now lists every quantity tier grouped by SKU, with gross margin and Sell PPU editable side by side. SKU-wide margin changes update all its tiers; individual edits affect only that tier. Editing margin holds the margin; editing price holds that price rate. Uses the existing calculator and UOM conversions. Only selected tiers contribute to totals.

Packaging, Quantity Tiers and Production & Other Charges have section-local copy actions with source selection and overwrite confirmation. No universal copy action. Existing worksheet schema, costs, pricing and approval metadata remain unchanged on load. Customer project is unchanged.

Validation: 52 focused tests, TypeScript/build, local and live Development/Production desktop checks passed. Tests cover all-tier visibility, reciprocal pricing, SKU-wide editing, invalid margins, rate UOM conversion, selected totals, section-only copying/cancel, target costs and save/reopen. All UI test data APIs were mocked; no live quote or CRM writes.

Reviewed promotion diff: one updated Web Client Hosting entity. Serverless, DevOps and Settings excluded. Other Cloud Scale entities unchanged. Production JS/CSS hashes equal tested Development; API source hashes unchanged. Backups and hashes stored alongside this report.
