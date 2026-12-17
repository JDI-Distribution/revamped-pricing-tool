# Searchable CRM deal destination

Both Customer project and Bulk use the shared searchable CRM deal selector in Customer Details. Search explicitly submits to Zoho CRM Deals (word parameter), across accounts independently of the current quote association. Recent account-related deals remain the initial list. Results include account, owner, stage, close date and Deal ID; ID-based selection distinguishes identically named deals. A no-result or failed search never changes the quote.

Selecting a deal updates separate Deal, Account and Contact IDs in the draft and marks it unsaved. It does not save, contact CRM recipients or change costs. Next Save/Send uses the selected destination. Existing CRM Quote identity is retained so the same Quote is updated with the new Deal_Name, avoiding a duplicate. Search results are fetched only on open or explicit submission; superseded/closed requests are aborted. The popup has working outside-click handling, viewport-relative positioning, Escape and keyboard-operable result buttons.

The release also includes the previously Development-only Deal lookup validation: invalid IDs fail before owner/account/quote writes with an actionable link error.

Validation: 7 focused backend association/search/relinking tests, 2 saved-read/auth route tests, 8 Bulk CRM/save unit tests, desktop shared-search checks for both modes, 6 Bulk CRM scenarios, Customer CRM start/clone/edit regression, TypeScript/Vite build. CRM writes in tests are mocked. Production and Development saved quote data are not modified by this feature release.

API reference: https://www.zoho.com/crm/developer/docs/api/v8/search-records.html

Production promotion requires Serverless (quotes-api only) and CloudScale (Web Client Hosting only). Uncheck DevOps and Settings. No datastore/schema/auth/settings deployment is intended. Prepared sources and backup evidence are in this directory.

Production promotion initiated by the user and verified on 2026-12-08. Production JS/CSS and API source hashes match the tested Development build. Production Customer and Bulk search checks passed with mocked CRM calls; no real CRM records were sent or modified during verification.
