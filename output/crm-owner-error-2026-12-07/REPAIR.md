# CRM deal association repair - 2026-12-07

Production quote 114570000000020023 was linked to CRM Deal 2612569000192562120 (Bloomin Brands - Black Rimming Salt). Its prior Deal ID was actually Account 2612569000076067032. Read-back verification preserved every other snapshot field except a link-repair audit entry. Pricing, quantities, approvals, saved name and sales representative were unchanged. No CRM owner update, quote push, PDF upload or email was performed.

Prevention changes deployed and hash-verified in Development only: Customer Details shared CRM deal picker, distinct Account/Deal/Contact IDs, stale contact clearing, and early CRM deal validation before CRM writes in both modes. Existing legacy deal-ID fallback remains supported when it points to a real Deal. Free-text Deal Name remains editable and does not silently relink.

Validation: 6 backend tests, 8 Bulk CRM/save unit tests, desktop Customer picker test with unchanged costing fields/no writes, 6 Bulk CRM desktop scenarios, 3 CRM Customer start/clone/edit scenarios, and TypeScript/Vite build. Build retains existing chunk-size warning. All live-asset interactions during verification were read-only; CRM route regression uses mocks.

The user should reopen the saved Production quote before another save to replace stale in-memory association data. Prevention UI/API changes have not been promoted to Production.
