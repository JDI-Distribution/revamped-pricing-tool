# Production release ? December 3, 2026

Completed and source-verified. User authorized Production promotion in this conversation.

- Catalyst deployment: 56569000000616001, ?CRM launch flow and requirements tracker?. Console reports Completed, 2/2 successfully deployed, 0 failures.
- New CRM root launches ask Bulk / Customer project first, including when Customer project was previously remembered. Customer project selection then shows Start from Scratch / Clone Existing Quote with CRM parameters preserved. CRM edit/revise and saved-quote launches retain existing behavior.
- Release includes the shared Requirements tracker, numbered missing-input lists, section-grouped Requirement dropdown, and the server-derived admin source-value view tested during this session.
- Scope: quotes-api and Web Client Hosting 0.0.48. Reviewed diff: no added/deleted entities and no Data Store or other component changes. DevOps/project settings excluded. No quote, packaging, authentication-user, or CRM records migrated or written.
- Backed up previous Production assets and API archive in this folder. Live client JS/CSS and API index.js, quoteReads.js and userRoles.js match audited Development SHA-256 hashes.
- Validation: 31 focused tests and desktop scratch/clone/edit flows; desktop smoke checks load verified Production assets with page shell/sign-in SDK/app APIs mocked to avoid live writes. Unauthenticated live access correctly presents sign-in. No mobile checks per user direction.

Run `node output/production-release-2026-12-03/verify.cjs` to verify source hashes.
