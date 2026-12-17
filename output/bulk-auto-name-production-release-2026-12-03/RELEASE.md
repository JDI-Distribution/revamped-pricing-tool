# Bulk automatic naming Production release ? 2026-12-03

Catalyst deployment 56569000000616016: Deployment Successful. User initiated the reviewed deployment.

Bulk quote-name menu now offers Auto rename with a generated-name preview and Apply name. Names use product names/SKUs, selected quantities/UOMs, company, date and version. Automatic names refresh on Save while retaining their date/version. Manual rename opts out. Existing legacy/custom names remain manual. New saves/copies suggest generated, versioned names. Preview/cancel never write; explicit Auto rename keeps the quote ID and persists only saved naming metadata/title without committing unsaved pricing edits. Customer project naming is unchanged.

Validation: 11 focused unit tests, TypeScript/build, local and live Development/Production desktop checks passed. Checked preview/cancel, preserved draft costs, automatic Save refresh, manual opt-out, versioned Save New, reload and metadata preservation. UI test data APIs were mocked; no live quote or CRM writes.

Reviewed diff: one Web Client Hosting update. All other Cloud Scale components have zero changes; Serverless/DevOps/Settings excluded. Verified Production JS/CSS hashes match tested Development and API source remains unchanged. Production backups and hashes stored in this folder.
