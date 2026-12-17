Implemented and tested locally, then deployed to Development on December 17, 2026 after explicit user authorization. Deployed JS/CSS hashes match the tested local build and the assortment controls are present. Production, API functions and live quotes were not changed. No commit, CRM write or email send was performed. See development-release.json for verification. The pre-task source archive retains the existing uncommitted work; feature.patch isolates only this task's source changes.

The Raw Material section now offers Single material / Assortment in ProjectDetails and the legacy CoPackingDetails editor. Switching back retains the original single price. Assortments select an existing stable packaging-level ID and keep their SKU rows, status, weights and price units inside optional versioned snapshot metadata. No packaging level, display charge, process, testing count or setup assumption is added automatically.

The shared rawMaterialAssortment.ts helper mass-weights purchased material rates, allocates existing chargeable grams, and retains precision. Standard material, process and packaging overages remain sequential. The co-packing pipeline retains its separate rawOverage purchase basis and inboundOverage handling basis. Proportional standard samples allocate by mass; standard sample inputs can optionally name a material for SKU-specific pricing. Legacy co-packing has no separate sample-quantity input; its existing delivered-grams purchase rule is preserved.

Missing prices remain unknown, explicit zero remains zero, and cost status does not auto-confirm old values. Counts, weights, missing levels, partial assortments and invalid inputs generate warnings and missing-input entries. Incomplete calculations are labeled known-cost subtotals and are blocked from customer PDF/CRM output. Draft editing and internal export remain available. Unknown contents weight is not redistributed to known SKUs.

Internal worksheets include SKU allocations and review statuses without double counting the aggregate. The template's allocated $/g reconciles even when samples have a specific SKU. Customer PDFs do not expose supplier SKU rows or landed prices. Existing MOQ rate overrides remain explicit; ordinary assortment costing never falls back to the preserved single price. Whole packaging purchase quantities and equivalent material/labor quantities stay separate.

Validation:

- FOCUSED tests: 118 passed, including Candy, Mini Bits, unequal-size assortments, samples, both cost paths, customer supply, pending/zero, pack changes, conversions, scaling, overrides and export reconciliation.
- Full app suite: 361 passed; 15 existing failures remain. Ten calculations.test.ts failures were reproduced against the exact pre-task calculation source. Five failures are in unchanged Bulk margin/packaging tests; their source and calculation dependencies match the pre-task archive. No unrelated expectations were changed.
- npm run build passed (TypeScript plus Vite), with the existing bundle-size and Catalyst init-script notices.
- Local desktop UI: Customer draft at 1920 and 1366 pixels; entry, decimal/UOM conversion, pending warnings, duplicate/remove, mode switching, mocked Save/reopen and preserved original single price. Legacy co-packing editor: isolated local mount, same weighted total, warnings and mode switching. All API requests were mocked; no page overflow.
- Three representative single-material shaker weights (95 g, 60 g, 128 g) retain identical calculations with missing metadata versus explicit Single material mode. Live saved quotes were not opened or modified.

Candy entry:

1. For 100 retail pouches, set the first packaging level to 100 pouches and net product fill to 360 g per pouch. Alternatively use 1,200 individual sachets at 30 g each, with a parent pouch holding 12 sachets. Do not change sachet fill to pouch fill.
2. Choose We source raw material, Material costing = Assortment, and select the pouch level.
3. Add these four rows. Each row has 3 pieces per assortment and 30 g per piece:

| SKU | Name | Landed $/lb |
| --- | --- | ---: |
| BKS825 | Boo Bites | 3.15 |
| BKS824 | Creepy Peepers | 4.90 |
| BKS1060 | Witch's Brew | 3.15 |
| BKS1059 | Pumpkin Panic | 3.15 |

4. Record the appropriate cost review statuses. With no samples/overage, expect 12 pieces and 360 g per pouch, $3.5875/lb weighted cost, $2.84727244 per pouch, 9,000 g per SKU and $284.73 total at display rounding. Packaging and labor remain separate.

Compatibility and limits:

- Existing quotes without metadata default to Single material and are not migrated. Optional metadata travels through the existing save/copy/revision snapshots. Save/reopen was UI-tested against an in-memory API; no live persistence test was performed, per the local-only instruction.
- Uses the existing conversion factor 453.592 g/lb, unchanged. Full precision is retained until display/export formatting.
- An assortment must map to an existing level with an unambiguous relationship and consistent net fill. Ambiguous or missing packaging relationships are flagged rather than guessed from names such as CDU.
- This adds purchased assortment contents, not recipe composition or a Bulk resale workflow.

Changed files (complete list):

- app/src/lib/assortmentExports.test.ts
- app/src/lib/assortmentWorkbook.ts
- app/src/lib/calculations.ts
- app/src/lib/coPackingCalculations.ts
- app/src/lib/generateCoPackingExcel.ts
- app/src/lib/generateCoPackingQuotePDF.ts
- app/src/lib/generateInternalCostWorkbook.ts
- app/src/lib/generateQuotePDF.test.ts
- app/src/lib/generateQuotePDF.ts
- app/src/lib/generateQuoteXLSX.ts
- app/src/lib/internalCostReview.ts
- app/src/lib/missingQuoteInputs.ts
- app/src/lib/ProjectContext.tsx
- app/src/lib/projectCostRows.ts
- app/src/lib/rawMaterialAssortment.test.ts
- app/src/lib/rawMaterialAssortment.ts
- app/src/lib/requirementSources.ts
- app/src/lib/types.ts
- app/src/pages/Home.tsx
- app/src/pages/QuotePage.tsx
- app/src/components/project/AssortmentCostNotice.tsx
- app/src/components/project/CoPackingDetails.tsx
- app/src/components/project/CoPackingSummaryPanel.tsx
- app/src/components/project/ProjectAssortmentEditor.tsx
- app/src/components/project/ProjectDetails.tsx
- app/src/components/project/RawMaterialAssortmentEditor.tsx
- app/src/components/project/SectionOutputsPanel.tsx
