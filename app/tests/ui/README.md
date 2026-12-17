# Local UI regression checks

Start Vite on port 5193 from app/: `npm run dev -- --host 127.0.0.1 --port 5193`.
Run `npm run test:ui` from app/. Requires Chrome and Playwright. Uses an installed `playwright` package or the bundled Codex runtime; set PLAYWRIGHT_MODULE to its absolute module path when needed. Set JDI_UI_BASE_URL to use another local server.

All scripts intercept all /server/ API traffic and use synthetic records. They never send CRM updates or modify live quotes. Mock Save/reopen exercises the existing serializer and persistence callbacks. Preview downloads go to output/ui-redesign-local.

Coverage: decimal intermediate states/focus, economics reconciliation, pricing-driver reciprocity, UOM conversion, negative margins, rail/sheet restoration, four viewport sizes, unsaved guards, restricted routing, status choices, search/group/columns, 18 independent scenarios, shared dialogs, Customer/Bulk proposal generation/download, requirements entry and auxiliary pages.

Known baseline issue: the existing customer PDF renderer requests logo_jdi.png while the local public asset is logo-jdi.png. The check records this specific warning; any other console error fails. Export renderer/content is deliberately unchanged by the UI redesign.

The assortment regression also checks that Material costing stays on one line, all table headers retain readable widths, Open Sans has actually loaded, and the expanded economics panel is at least 390px wide.
