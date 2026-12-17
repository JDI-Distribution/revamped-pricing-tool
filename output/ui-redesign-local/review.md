# JDI pricing UI redesign

Implemented in the existing React/Vite client with local shadcn components and deployed to Catalyst Development at the user's subsequent request. Production and API functions were not deployed. Development serves byte-for-byte identical JS/CSS to the tested, normalized client package; see [release verification](development-release.json).

## Result

- Shared shadcn Button/Input/NativeSelect/Select, Popover/Command combobox, DropdownMenu, Tooltip, Dialog/Sheet, Badge, Collapsible, Table and Sonner primitives. Removed daisyUI dependency, both plugin blocks, theme attributes and prefixed utilities. Native field adapters preserve refs, onChange events, disabled fieldsets and decimal buffers.
- Compact neutral workspace with white fields, flat worksheet sections, a 210px section rail and a 340px economics rail. Both rails collapse independently; narrow screens use focus-managed sheets. Economics now precedes the detailed ledger and retains existing pricing handlers. Internal PPU shows four or more decimals, including tiny and negative values.
- Build Quote, Executive Review and Customer Proposal remain views of the same live worksheet. Changing destination does not force a save or introduce an approval gate. The existing preview renderer, customer descriptions, export contents and downloads remain intact.
- Executive Review leads with proposed project price, known cost, gross profit, margin and outstanding inputs. Customer approval/internal approval are separate. Existing permitted Final Review remains available. Input navigation reveals the source section and focuses its field; input completion is separate from approval.
- Bulk selected-tier gross margin and selling price are editable in the economics rail through the existing reciprocal pricing/UOM handlers. The full all-tier editor remains in Economics and Summary. Alternative tiers do not contribute extra project totals.
- Saved Quotes has search, a searchable company chooser and company sidebar, existing rep/stage/date filters, local numeric/date sorting, column visibility, flat/deal/company grouping and a scenario comparison matrix. Filters and scroll position persist per browser tab. Unlinked records remain accessible. No summed revenue for competing scenarios. Missing saved workflow metadata is shown as Not recorded; a typed deal name alone is not presented as a linked deal.
- Shared controls carry through the chooser, packaging database, owner response form, requirements tracker and auxiliary calculators. Date fields use a shadcn popover while retaining native date-only validation and explicit Apply.

## Validation

- `npm run test:ui` passed: mocked Customer and Bulk worksheets, decimal intermediate entry and focus, unchanged economics when navigating, collapse/restore, mobile sheet focus return, unsaved Keep Editing/Discard, saved search/group/comparison with 18 alternatives, restricted routes, Final Review choice, tracker/calculator dialogs, mock Save/reopen, Bulk price/margin reciprocity, UOM conversion, negative margins, PDF preview and download, and supporting screens.
- Both editor modes checked at 1440x900, 1366x768, 1024x768 and 390x844. Wide matrices scroll within their containers; no body overflow was detected. The quote-list critique found and fixed long-name column compression and search-icon overlap. Rail testing found and fixed an inaccessible restore button before release.
- Existing assortment browser regression passed: material entry, decimal/UOM conversion, missing-cost notice, duplicate/remove, single/assorted mode switching, mock Save/reopen and original single-material rate preservation. At wider sizes the table can fit without an unnecessary scrollbar.
- TypeScript passed. A Vite build passed to `app/dist-ui-review`, preserving unrelated release packages. Deployment staging uses the existing filename-normalization routine in an isolated output directory.
- Full calculation tests: 361 passed, 15 failed out of 376. The exact failing assertions match the pre-edit baseline. Failures by file: {"bulkMarginOutput.test.ts": 1, "bulkPackaging.test.ts": 2, "bulkSimplePricing.test.ts": 2, "calculations.test.ts": 10}. No new failing assertion.
- Existing numerical/schema/export/auth library files match the pre-task snapshot. The only changed existing lib file is `SectionRequiredContext.tsx` for presentation classes. New `lib/utils.ts` supplies shadcn class merging. CurrencyInput's numerical handlers are unchanged; it gained an optional accessible label. API and backend files were untouched by this redesign.
- No live quote writes, CRM updates or notification emails were used for verification. Browser tests intercept all pricing API requests. Deployment altered web-client hosting only; local Catalyst configuration was restored.

## Screens

- [Customer editor, laptop](customer-1366.png)
- [Bulk editor, laptop](bulk-1366.png)
- [Executive Review](executive-review-1366.png)
- [Bulk Executive Review](bulk-review-1366.png)
- [Saved Quotes](saved-quotes-1366.png)
- [18 independent scenarios](comparison-18-scenarios.png)
- [Narrow customer editor](customer-390.png)
- [Narrow economics sheet](customer-390-economics.png)
- [Narrow Bulk editor](bulk-390.png)
- [Requirements tracker](requirements-tracker.png)
- [Owner input form](owner-response-1366.png)
- [Packaging database](packaging-database-1366.png)
- [Pricing chooser](pricing-types-1366.png)

Original source is preserved in `before.zip`. Initial baseline screens were captured and inspected before coding; files named baseline-*.png were later overwritten during iteration and should not be treated as original before screenshots. Final verification screenshots above are the delivery artifacts.

## Boundaries and remaining gaps

- Previously approved pricing, allocations, target-versus-actual margin history and comprehensive historical ownership are not consistently available from current selectors. They are omitted or labeled unavailable rather than reconstructed. Saved Quotes retains its existing saved-snapshot price estimator; it is not a substitute for opening the full live worksheet. A reliable cross-mode cost/margin snapshot for list-level comparisons would need a separate data/selector task.
- WorkDrive had a visible button with no handler on the old overview. It was omitted rather than presented as working. Existing real CRM, save and export callbacks are retained.
- Customer Proposal uses the existing PDF renderer. Chrome's embedded PDF plugin remained blank in headless screenshots; generated/downloaded PDFs were separately rendered with PyMuPDF and checked for customer-facing content. Internal margin/known-cost details were absent. The existing local Vite asset spelling (`logo_jdi.png` versus `logo-jdi.png`) produces a known PDF-logo warning before normalization; Development's existing normalization restores the expected asset name. Long-description clipping in the legacy customer document renderer was observed and left unchanged because export content/layout changes were outside this UI task.
- The existing bundle remains large (about 2.8 MB raw main JS); build reports a size advisory and the existing external Catalyst init-script warning. No business-module split or loading behavior was changed during this UI pass.
- This is a focused keyboard/focus/layout review, not a formal screen-reader or WCAG certification. See the browser harness and reports for exercised paths. Production promotion remains a separate explicit action.

## Skills

Used Anthropic frontend-design, shadcn shadcn, Vercel web-design-guidelines and vercel-react-best-practices. Outputs and supporting-file locations are recorded under skills/. Reviewed the shadcn skill audit findings before using official registry components; no optional MCP setup or third-party registry code was run. Used the PDF inspection skill to render generated validation artifacts. No unavailable skill was claimed.

## Local commands

```powershell
cd app
npm run dev -- --host 127.0.0.1 --port 5193
npm run test:ui
npx tsc -b
npx vite build --outDir dist-ui-review
```

The UI harness uses an installed Playwright module or the available Codex runtime. See `app/tests/ui/README.md` for overrides. Development deployment receipt: 2026-12-17T22:05:50.359Z.
