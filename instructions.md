# JDI Quoting Tool UX and Costing Implementation Instructions

## Purpose and authority

This file is the implementation source of truth for the current UX, costing, and workflow overhaul of the JDI Quoting Tool.

The requirements below combine:

- the existing user-approved UI instructions;
- the October 2, 2026 project review;
- the post-meeting direction summarized in that review; and
- implementation decisions already completed in the development environment.

Where requirements conflict, the post-meeting direction summarized in the CEO review governs. Observations listed under **Open investigations** are not approved formula changes and must not be implemented as facts until the business definition is confirmed.

All changes must be made and validated in the Catalyst development environment first. Production must remain stable until the revised development build has passed regression review and has been explicitly approved for promotion.

## Product principles

1. Organize the quote by operational workflow and department ownership.
2. Keep one continuously updating Project Cost Summary visible as the quote is built.
3. Normalize every applicable summarized operational cost to finished deliverable units.
4. Preserve detailed, auditable operating calculations inside their relevant sections.
5. Make Sell PPU the primary editable commercial control. Pricing changes must never change project cost.
6. Remove all markup controls and markup effects throughout the app and exports. Baseline selling prices equal project costs (zero margin). Selling prices and margins come from the Price Adjustment Sell PPU values. Ignore saved legacy markup values; preserve costs, quote history, CRM links, and explicit price adjustments. MOQ pricing shows derived PPU and margins rather than independent pricing inputs.
7. Attribute each cost exactly once. Moving a field to a different section must not duplicate its cost in the project total.
8. Keep shipment preparation costs separate from carrier freight.
9. Allow quoting before final destinations, TI/HI, or full freight planning are known.
10. Preserve quote history, auditability, CRM associations, and active quote data throughout migration and release.

## Shared UI components

- Both modes share searchable Link CRM deal controls in Customer Details. Opening lists recent related deals; explicit searches span CRM Deals independently of the current account/contact, using Zoho's word search with a minimum of two characters. Search only on submit, cancel stale responses, and keep the popup usable after scrolling and with keyboard controls. Selecting updates separate Deal/Account/Contact IDs without sending, saving or changing costs. Next Save/Send uses the selected deal; retain an existing CRM Quote ID and update its Deal_Name relationship instead of silently creating another Quote. Show account, owner and ID in results and explain that selection takes effect on Save.

- Customer Details includes the shared Link CRM deal picker. Deal Name remains editable display text; changing it alone never changes the association. Store Account, Deal and Contact IDs separately when selecting a deal, clearing stale contact links when none exists. Both modes' CRM push must validate the actual Deal record before any owner/account/quote writes; invalid, inaccessible or temporarily unavailable lookups stop with a clear association error rather than continuing into an owner-update failure.

- Saved Quotes includes a main quote search across quote name/ID, company, contact, product/SKU, CRM number and reviewer metadata, plus an independent searchable company-only sidebar. Company selection shares the existing company filter and combines with other filters; All companies resets that selection, while each search has its own clear action. Use the loaded cached snapshots only: typing, company lookup and filtering must never fetch quote details, call CRM or write data. Derive Bulk company/contact/SKU data from its worksheet, retain unassigned/legacy quote access, and keep the company sidebar responsive and aligned beneath the measured navbar.

- Open internal exports from Navbar > Tools > Internal cost worksheet on desktop and mobile. Customer project uses a shared dialog containing the existing cost review, PDF/Excel downloads, owner/source notes and tracking register; do not render that report as a main-page section. Bulk opens its existing SKU/tier PDF selector in preliminary mode and offers the existing internal CSV there. Next and customer Export PDF still default to customer output. Opening, previewing and downloading never save, approve or send to CRM; reuse the live UI calculation inputs and existing exporters.

- Main sections own the outer card border. Nested form subsections, Bulk SKU groups, embedded Recipe Book and Lead Time use the flat worksheet-subsection treatment with consistent 8px group spacing and shared title dividers; never retain a second card frame around them. Required toggles use a neutral segmented surface and only a red bottom underline for the selected state. Purchasing actions reuse shared daisyUI buttons. Testing reserves a readable 280px amount/status column inside its own horizontal scroll container.

- Cost review selectors share the same horizontal row as their source costs, to the right of the amount (never above or below it), never only in the Internal cost worksheet. Customer-project selectors use the existing internalCostReview cost IDs and Not reviewed / Estimated / Confirmed / Pending values, preserving notes, owners, expected dates and legacy zeros. The worksheet keeps exports and editable notes/source references with read-only recorded statuses. Missing source amounts stay visibly pending even if Confirmed is selected. Pending explanations sit to the right of their status selector, never underneath it; keep the amount and selector vertically aligned and preserve readable currency width on narrow screens. Bulk landed-cost status is visible beside Base Cost PPU, and charge/label statuses follow their cost rows. Status edits do not alter calculator inputs, pricing or approval.

- Editable inputs, dropdowns, text areas and custom field triggers (including dates and Sales Representative) use matching neutral borders and a subtle gray fill (#f4f6f8) against white section boxes in both modes and shared dialogs. Preserve validation borders, single-outline compound fields, keyboard focus, disabled states and raw decimal edit buffers.

- Shared UI changes apply to both Bulk and Customer project unless explicitly scoped to one workflow. Verify both modes, including Bulk's own summaries and UOM readouts, before deploying.
- Use the shared Motion Primitives TextMorph for changing formatted output values and UOM labels. Animate display text only; never parse/round/write calculations to drive animation, never animate raw input buffers. Keep component keys stable through UOM changes, preserve exact formatted strings and word boundaries, honor reduced-motion preferences and print/export final values. Saved worksheet data and quantity hierarchy must remain unchanged by view transitions.

- Customer-project purchasing subsections reuse the expandable FieldGroupHeader, including Testing, Raw Material, Inventory Handling and Pricing and Samples. Quote Overview uses neutral review tables and flat custom-quantity/lead-time figures. Legacy co-packing forms use the shared gray field fill and neutral input borders; preserve state/warning colors and all operational inputs. Internal worksheet and distribution actions use shared daisyUI buttons, with text disclosures and dashed additions.

- Apply the gray/white design to lower sections and overlays too: neutral matrix headers and index markers; plain calculated values; text disclosures; neutral Required controls with a red selected underline; flat cost breakdown rows and margin figures. Post-production and legacy search/co-packing inputs use the shared gray field fill, never orange/yellow fills. Conversion popovers stay inside the viewport, scroll internally when necessary, and close with Escape. PDF details use neutral chrome and JDI red actions; rounded Download remains intentional. Preserve warning/status colors and cost status colors.

- Main pricing workspaces use clean white operational section boxes and white headers on a soft gray app canvas (#edf0f4), with gray separation only between main sections and white interiors between field groups, with the shared FieldGroupHeader. Subsections use a thin neutral rule extending from the title toward their actions, with consistent vertical spacing; avoid gray bands, decorative icons and an extra full-width border below these headers. Bulk SKU groups, Lead Time and Distribution subsections share this treatment. Main section headers and the sidebar reuse relevant icons; subsection headings and nested sidebar links are plain text. The desktop sidebar stays 240 CSS pixels wide (never divided by devicePixelRatio), uses a 256px main offset, and aligns with the approval panel at the measured navbar height plus 16px. Main sidebar text is 13px and subsection text is 12px. The sidebar discovers actual worksheet subsections (including Bulk SKU groups), supports expanding/collapsing navigation groups, and opens the target section when navigating. Approval statuses retain their semantic colors while their surrounding strip stays neutral. Keep summary economics in aligned, lightly divided rows instead of nested metric cards. Current quote identity in the navbar has a light border and a shared inline title editor. Double-click (or Enter/F2 from keyboard focus) edits the saved name using a borderless input over the unchanged title footprint; entering edit mode must not resize the title or navbar or add a second outline. Enter or blur commits, Escape cancels. Preserve the quote ID, existing rename validation, dirty-draft handling, and the text action menu; Save/Save New remain distinct actions. Replace unsaved dots with a shared caution-symbol flag immediately next to Save New reading "You have unsaved changes" in both modes, including new drafts; show it only while dirty and keep the main navbar on one row; shorten long titles with ellipsis and use the overflow menu on narrower screens. Preserve editable-field red meaning, operational matrices, pending notices and numeric precision.

- Saved quote names and company expanders are text actions, never default bordered buttons. Preserve visible keyboard focus and wrapping names. Use a quiet filter strip, sentence-case table headers, light row dividers and borderless menu items; keep horizontal table overflow inside the list and preserve batch/cache fetching.

- Use flat subtle-gray section surfaces, light dividers and small (4px) corners. Avoid card shadows and stacked oversized radii. Use daisyUI button primary/default/ghost/outline variants for action hierarchy; additions use dashed borders. Reserve the round pill treatment for PDF Download actions in the shared preview, with an explicit download icon. Shared buttons expose shape, size, icon, loading and variant props backed by daisyUI component classes.

- Use actual daisyUI components across both modes, with the prefixed d- component classes and custom jdi theme declared in globals.css. Keep colors, density and 4px radii centralized there. Buttons, native inputs/selects/checkboxes/radios, cards, tables, menus, badges, joins, collapses and native modal dialogs use the library patterns directly. Ant Design and its runtime dependencies have been removed.
- Reuse `TextInput`, `TextArea`, `ActionButton`, shared help, date, approval, navigation and save-dialog components. Numeric fields retain string edit buffers and native event/ref contracts; do not replace them with coercing numeric controls that reset decimal entry. Native selects inherit disabled worksheet fieldsets. Date-only fields use native date controls with explicit Apply/Cancel and range validation, without UTC conversions. Shared native modal dialogs contain keyboard focus and return focus on close.
- Worksheet matrices retain semantic tables, sticky columns and independent horizontal scrolling through `WorksheetTable`; UI migration must not introduce new calculation or export engines. Native checkbox/radio/file controls and remaining specialized selects/overlays may be migrated incrementally while preserving their existing behavior.
- Both modes reserve consistent desktop space for the summary, and mobile layouts keep matrices horizontally scrollable without widening the page. Scope visually hidden labels to their positioned control containers.

## Bulk pricing workflow

- Bulk Send to CRM reuses the shared Navbar action and existing CRM push/PDF-upload/status endpoints. Require a CRM deal, use the shared deal picker with isolated Bulk bindings, save first, validate selected tiers with existing customer PDF validation, send one selected tier per SKU, and attach only customer Bulk PDF output. Totals must reconcile with bulkSummary; alternatives never accumulate. Persist CRM identity immediately before PDF follow-up, retain it in the browser draft on follow-up failure, and reuse the same CRM Quote on retry or later sends. Pending/invalid selected tiers block external sends without inventing costs or approvals. Show CRM customer status/number when linked; retain manual customer approval on unlinked worksheets. Bulk navbar Save saves locally and then syncs to the linked CRM deal, updating the same CRM Quote on subsequent saves. Unlinked Save, Save New and the unsaved-navigation Save Changes action remain local. Preserve a successful local save when CRM validation, push or PDF upload fails and show Saved locally / CRM sync failed; do not silently bypass pending costs or invalid tier quantities. Reuse the same sync pipeline as Send to CRM, with a shared in-flight lock to prevent duplicate sends. CRM edit links detect kind bulk before loading Customer context and reopen the saved Bulk worksheet. Save New clears the previous CRM Quote identity while retaining the associated deal. Customer project behavior remains unchanged. Test using mocked CRM APIs, never live CRM writes.

- Bulk quote options include Auto rename with a generated-name preview and explicit Apply name. Use product names/SKUs, selected-tier quantities and their UOMs, customer, local date and version; keep names safe and bounded. Automatic names refresh only on Save, keeping the original date/version; custom names and legacy saved names stay manual unless explicitly opted in. New saves/copies suggest versioned generated names with cached duplicate checks. Auto rename persists only the saved baseline title/naming metadata, preserving unsaved cost edits, approval, CRM associations and the quote ID. No writes during typing or preview; Customer project naming is unchanged.

- Bulk Economics and Summary shows every quantity tier grouped by SKU. Gross margin and Sell PPU are editable side by side there, with per-tier selling-rate UOM conversion and the existing price/margin hold behavior. An explicit SKU gross-margin edit updates all existing tiers of that SKU; mixed tier margins show a blank Mixed / unset field. Only the selected tier per SKU contributes to project totals. Quantity Tiers retains quantity/base cost inputs and calculated readouts; it no longer owns pricing inputs. Apply to all SKUs lives in each Packaging Structure, Quantity Tiers and Production & Other Charges header and copies only that section after source selection and overwrite confirmation. Preserve existing worksheet schema, tier pricing and selected totals on load; no automatic saves or CRM writes.

- Bulk and Customer project use the same Navbar and PDF preview component. Bulk Save/Save New writes only the Bulk worksheet, Next opens SKU/tier export selection, Preview PDF opens the shared preview window, and Download saves the previewed document. Back preserves export selections; previewing and downloading do not save or send to CRM. Bulk has six collapsible main sections: Project Inputs, Purchasing and Materials, Packaging Structure, Quantity Tiers and Pricing, Production & Other Charges, and Economics and Summary. Full cost breakdowns and calculation details live inside each expandable SKU in Project Cost Summary, with their quantity and rate UOM controls and all alternative tiers; they are not a separate main section. The live right-hand Project Cost Summary expands each selected SKU into landed product cost and included charges, with the same project-economics card styling. On smaller screens it follows the worksheet. Layout/collapse controls do not change saved pricing inputs or sum alternative tiers.

- Bulk remains a simple, general-purpose pricing tool. There is no RFP mode or allocation-scenario workflow. Internal and manually recorded customer approval statuses use the shared approval bar, with the signed-in reviewer and date saved independently from pricing. They do not confirm pending cost inputs, bypass export validation, or send requests or CRM messages. Older worksheets remain without approval metadata until a user records a status; archived pricingApproval data stays passive. Older extended snapshots are converted to ordinary landed cost and additional charges on load, with their original inputs archived inside the worksheet; selected cadence and already-applied yield factors are preserved as effective rates rather than editable workflows.
- Use Order minimum only for the actual purchase requirement. Calculation rows are Quantity tiers, which are alternative quantities; one selected tier per SKU contributes to totals. Internal storage names such as moq remain for compatibility.
- Bulk uses independent UOM dropdowns wherever users enter or view quantities, landed costs, selling rates, net fill weights, order minimums, and weight-based additional costs. Switching a dropdown converts only that field's displayed value and preserves costs, revenue, margin, and the held pricing method. Keep pound-normalized storage and old worksheet displayUom metadata as passive defaults; there is no master picker. Save per-field preferences with worksheets. New SKUs start with editable lb-based landed cost and order minimum, even within legacy worksheets. Units map to the smallest filled container; named order containers map to the outermost level. Preserve exact product quantities while rounding container counts up; never infer a missing weight. A numeric edit buffer must preserve decimal points and leading decimals during typing, including 2.40 and .05. Exports identify each quantity and rate UOM independently. Summary and calculation-detail controls change only their own views.
- Bulk packaging uses the main-mode matrix style: neutral gray numbered component columns, sticky field labels, pale red editable rows with input help, and synchronized horizontal scrolling. Formats remain alternatives. Each format may contain an optional inner-to-outer chain; the first level records net fill in its locally selected UOM, including units with an explicit weight per fill unit, and outer levels record whole units from the previous level. Preserve prior fill-UOM metadata until the physical fill weight is edited; net pounds remain the calculation basis. The final level determines order-package pounds. Show required containers for the selected quantity tier as whole counts rounded up, naming the actual final selected component (for example 9x5x5 shipper) in counts and per-container economics. A partially filled final container does not add net product or revenue; identify it explicitly. Per-container cost and selling price divide unchanged totals by the whole container count. Preserve actual product quantity and order minimums. Packaging increments are advisory warnings, never CRM/customer-PDF blockers; whole-container counts and per-container charges still round up without adding product or revenue. Do not add material or labor costs automatically. Preserve single-weight legacy formats and persist optional structures in worksheets, catalog snapshots, and exports.
- Bulk and the main pricing mode share the same Packaging Cost Database picker with search and category/subcategory filters. Bulk selections snapshot ID, name, vendor, supplier MOQ, landed cost and source date; they never infer product weight or pack counts. Refreshing the database must not reprice saved snapshots. An explicit Include cost checkbox creates one calculated additional cost per selected-format level using that level's current required container count; leave it off for amounts already included in landed cost or manual charges. Other formats' component costs must not affect the current tier.
- Landed cost and each additional charge have Estimated or Confirmed status and an optional source/note. Missing statuses on older records display as Estimated without changing amounts. Blank amounts remain pending, distinct from entered zero. Pending costs produce clearly labeled known-cost subtotals; do not fabricate a margin or a margin-driven selling price from partial costs. A held manual selling price can remain visible while margin is unresolved.
- Bulk Production & Other Charges uses one aligned column per charge, with numbered gray headers, include/exclude controls, sticky input labels, and synchronized horizontal scrolling. Keep tier calculations in a collapsed supporting section, and use narrower label/charge columns on small screens. This presentation does not change charge bases, values, UOMs, or saved data.
- Fixed cost for this quantity applies once to each alternative tier. Variable bases are per lb, selected package, individual unit from the first packaging level, or custom-weight item. Additional-charge rate and multiplier labels are generic; labeling is optional. Existing custom-weight charges retain their basis and values. Show charged counts and costs. Additional charges must exclude costs already included in landed cost.
- Keep the main screen compact. Cost provenance, charge detail and full per-tier breakdown belong in expandable sections. Internal CSV and PDF include base cost, each enabled charge, counts, statuses/notes, known-cost or total cost, effective cost, package economics, selling total and gross margin. Internal PDFs use the saved Quantity UOM and Cost rate UOM from Cost breakdown and calculation details for each SKU, independent of tier input UOMs. Include conversions, rate-times-count calculations, per-item multipliers/rounding, configured excluded charges clearly marked Excluded, source/status details, cost subtotals, selling total, margin dollars, and the held-price or gross-margin formula. Missing amounts remain Pending, distinct from confirmed zero. Customer PDFs continue to omit internal costs and notes. Normalize spreadsheet tabs and horizontal whitespace before measuring/wrapping internal table text; left-align note cells with safe padding. Preserve saved note text and all pricing inputs unchanged. Internal exports allow pending inputs; customer PDFs require complete calculations; approval tracking does not bypass that validation. Estimated inputs remain labeled in exports.

- Start pricing by choosing Bulk or Customer project. Customer project retains the existing operational workflow; Bulk opens an independent multi-SKU worksheet.
- Bulk omits manufacturing, recipes, filling, and the customer packaging journey. Each SKU starts with SKU, product name, landed cost per pound, and a quantity tier with pounds and gross margin. Add quantity tier adds independent quantity/margin levels per SKU. Customer details, product description, packaging constraints, and charges are optional collapsed controls. By-weight pricing requires no packaging setup. Configured formats determine whole-container counts; off-increment customer quantities remain valid with a packaging planning warning.
- Bulk has no reusable product catalog. Enter SKUs and save the entire worksheet through the quote mechanism. Legacy catalog records remain isolated from quote listings and are not deleted, loaded, updated, or offered as templates. Saved product, cost, packaging and UOM snapshots remain compatible.
- Each Bulk quantity tier can be priced from margin or from an explicit Sell / lb. The last edited field is authoritative: price-driven rows hold Sell / lb and recalculate gross margin after cost/quantity changes; margin-driven rows hold margin and recalculate Sell / lb. Older tiers remain margin-driven. Negative realized margins are displayed with a Below cost indicator rather than hidden.
- Each quantity tier supports an optional landed cost/lb beside quantity. Blank or absent uses the SKU default; an explicit zero is a valid override. Use the effective tier rate in costs, package economics, margins, summaries and internal exports. Clearing the override restores the current SKU default. Cost edits do not change which pricing field is held, and older worksheets without overrides retain their calculations.
- Show calculated margin dollars when quantity, costs, and pricing are complete, even if a draft has missing SKU metadata or order-minimum/increment warnings. Label those figures Draft calculation and their aggregate Draft total. Keep customer export validation unchanged. Missing/invalid numerical pricing or pending costs must withhold margin, including aggregate margin; confirmed zero and genuine below-cost losses remain visible. Internal CSV includes a separate Margin dollars column.
- Display Margin ($) beside margin percentage for every Bulk quantity tier, selected SKU summary row, and worksheet total. Use selling total minus total cost, including enabled additional costs. Show negative values as losses, incomplete quantity-tier values as a dash, and total only the selected quantity tier per SKU.
- Each Bulk SKU can optionally link to Recipe Book using the same searchable recipe field as Customer project. Save the recipe ID and name on the worksheet line and open the selected recipe in a new tab. Recipe selection never imports ingredients, manufacturing assumptions, or costs, and does not change the Customer project recipe.
- Bulk visible pricing labels use Base Cost PPU for landed product-only rates, Cost PPU for rates including enabled additional charges, Sell PPU for selling rates, and Margin (%) for gross margin. Keep each selected UOM explicit. Pending-cost notices use the shared count/status presentation and retain known-cost subtotal labels and existing customer-export validation. PDF and Internal CSV actions belong to Production & Other Charges; Next remains a shortcut to the shared export/preview workflow.
- Bulk costs support fixed amounts for each quantity, per-pound rates, per-selected-package rates, and per-item rates based on a custom pounds-per-item weight. Package/item counts round up; labels/units per package/item multiply the charge quantity. Every charge can be included/excluded without deleting settings. Show counts and cost breakdowns for each quantity tier; avoid counting alternative quantity tiers together.
- Margin-driven Sell / lb = total cost per lb / (1 - margin / 100). Price-driven margin = (selling total - total cost) / selling total. Apply charges once per SKU at each quantity tier. Summary, saved-quote metrics, CSV and PDF must use these same results. These controls apply only to Bulk.
- Quantity tiers (stored as quantity tiers for compatibility) are alternatives, not cumulative orders. Exactly one tier per SKU contributes to the pricing summary. Do not silently round an order up: show the next valid tier/package quantity and offer to apply it.
- Bulk worksheets support browser draft retention, Save, update, Save new copy, reopening from Saved quotes, and CSV export. CSV identifies the selected tier; complete all tiers before customer export. Bulk saves have kind bulk. The navbar Save action also syncs to a linked CRM deal, while unlinked saves, Save New and navigation-guard saves remain local.
- Bulk PDF export supports all SKUs/quantity tiers, the worksheet-selected quantity tiers, or arbitrary per-SKU quantity-tier selections. Validate only included rows, keep export selection separate from worksheet state, and show quantities/prices as alternatives rather than summing quantity options. Customer PDFs omit landed costs, margins, and internal worksheet notes; repeat table headers and page numbers across long exports.
- Bulk worksheets save a selected brand (JDI Distribution, Brew Glitter, Bakell, or Pro Foods Group). Older worksheets default to JDI. Product names are visible beside SKU/cost and in the summary. PDFs use that brand's logo, accent, company address, phone, and sales email from the same shared brand definitions as customer-project quotes.

## Target navigation and section order

The primary sidebar and page flow must use these top-level sections in this order:

1. Project Inputs and Schedule
2. Purchasing and Materials
3. Production
4. Post-Production
5. Distribution
6. Production & Other Charges
7. Economics and Summary

Approval and CRM actions remain part of the quote workflow but do not need a separate calculator section. Quote approval should remain compact and near the top of the page.

## 1 Project Inputs and Schedule

This section replaces the former Project Info section and contains these subsections in order:

1. Sales Representative
2. Customer Details
3. Product Details
4. Lead Time
5. Project Setup
6. Project Overview

### Sales Representative

- Use a two-column, one-row subsection layout: Brand and Sales Representative.
- Brand uses a two-column, two-row single-select radio layout for JDI Distribution, Brew Glitter, Bakell, and Pro Foods Group.
- Sales Representative uses a full-field dropdown, not a text box.
- Initial choices are Justin Jordan, Greg Portnoy, and Candice Graham.
- The dropdown opens when any part of the control is clicked, not only the chevron.
- Include an Add Rep action for future hires.
- Default to Justin Jordan when no representative is stored.
- The selected representative is manually assigned in the tool. Saving a CRM-linked quote must update the CRM Deal Owner using the Zoho `Owner` API field and the selected representative's CRM user ID.
- Do not silently replace the selected representative with CRM launch data after the user has assigned one.

### Customer Details

- Rename Customer Information to Customer Details.
- Preserve the current two-column layout.
- The section is populated from the CRM Deal when the tool is launched from CRM.
- Remove Autofilled badges in this subsection.
- Remove account and deal search icons and search behavior.
- Rename Deal Search to Deal Name.
- Keep Account Name, Deal Name, Customer ID, Contact Name, Phone, and Email editable so launch-data exceptions can be corrected.

### Product Details

- Rename Product to Product Details.
- Use a two-column, two-row grid.
- Column 1: Product Name, then Category.
- Column 2: SKU, then Unit Fill Weight.
- SKU is manually entered.
- Unit Fill Weight replaces Unit Size / ea from the former Customer Project Overview and retains UOM conversion behavior.
- Quote auto-naming places SKU directly after Product Name.

### Lead Time

- Do not show a subtitle or explanatory description.
- Use a three-column, two-row layout.
- Column 1 contains Start Date and End Date pickers.
- Column 2 shows Requested Lead Time, calculated as the business-day difference between End Date and Start Date.
- Column 3 contains the Buffer input and New Lead Time, where New Lead Time equals Requested Lead Time plus Buffer.
- Include a segmented control that switches the displayed values and editable buffer between days and five-day workweeks.
- The date pickers remain date overrides, not buffer controls.
- The calculated schedule baseline must remain available to the calculation engine and audit trail even when the user selects an authorized rush or other schedule override.
- PDF generation uses the date on which the PDF is generated as the default start date unless the user has explicitly selected another start date for that output.

### Project Setup

- Move Project Setup from the former Customer Project Overview into Project Inputs and Schedule.
- Show Setup + QA Cost here, editing the actual setup cost. Selling-only setup and project-management fees must not independently add revenue or be converted into costs; set the full selling price through Price Adjustment.
- Expose the system-generated Quote Number in this subsection or immediately adjacent quote identity area.
- Support an optional quote-level Recipe URL or recipe record link.
- Quote Number is the preferred key for quote-to-recipe association because one CRM Deal can contain multiple quotes and recipes.
- Recipe linkage is optional because some projects do not require formulation and R&D may precede quoting.

### Project Overview

- Keep the generated editable project overview after Project Setup.
- Generated wording must reflect the current finished-unit quantity, product, packaging journey, schedule, and freight inclusion status.
- Do not claim carrier freight is included when only shipment-preparation costs are present.

## 2 Purchasing and Materials

This section owns sourcing requirements and purchased inputs. It contains:

1. Packaging Materials
2. Raw Material
3. Inventory Handling
4. Testing

### Packaging Materials

- Move packaging structure and purchased packaging/component selection into this subsection.
- Preserve the chronological packaging journey from finished unit through carton, inner shipper or SRD, master shipper, and pallet where applicable.
- Keep category and subcategory filtering available before and inside the component picker.
- Keep component quantity, pack configuration, required quantity, component weight, label/tab selection, and packaging costing auditable here.
- Packaging component purchasing cost belongs to Purchasing and Materials even when the related application labor belongs to Production or Post-Production.
- Do not count component cost again in another section when it has already been included here.
- Preserve departmental purchasing reports and procurement quantities independently from finished-unit summary normalization.

### Raw Material

- Preserve customer-provided versus JDI-sourced material behavior.
- Keep raw-material quantity, overage, sample requirements, density conversion, and purchase costing auditable.
- Customer-provided raw material must not create a raw-material purchase cost.
- Process and packaging overages remain sequential and compound in the calculation engine.
- Labels must distinguish a summed displayed rate from a compounded material uplift if both are shown.

### Inventory Handling

- Keep receiving, storage, intake pallet, and handling inputs here.
- Clearly identify whether a charge is inbound material handling, shipment preparation, or carrier freight.
- Do not label inbound handling as raw-material purchase cost.

### Testing

- Keep test type, ingredient/test count, and test cost detail here.
- Testing costs must appear as their own departmental line items in the Project Cost Summary rather than being hidden inside a generic Material Total.

## 3 Production

- Production owns manufacturing actions such as blending, batching, filling, and other product-conversion steps.
- Use the Packaging Materials matrix design for Processes: neutral gray numbered column headers, a sticky field-label column, pale red labels for editable rows, white controls, aligned calculated rows, and synchronized top/bottom horizontal scrolling. Keep labor and calculation details in expandable row groups.
- Keep process quantity, UOM, overage, batch size, process speed, operators, machines, labor, machine time, efficiency, and elapsed-time detail auditable.
- Normalize mixed process UOMs before calculating running totals.
- Process quantities are stored in grams. Automatic quantities start from the finished-unit requirement and fill weight, plus recorded samples and material overage, then follow preceding process overages. Editing any process quantity creates a saved manual override, including zero; only Use automatic restores automatic calculation. Preserve quantity and batch-display UOM choices, fractional entry precision, and large production weights without the rate-field input ceiling.
- Labor cost is based on the standard cost of one operator and one machine unless a separately approved costing rule says otherwise.
- Operator and machine counts affect elapsed time and capacity. They must not multiply standard labor cost merely because work is parallelized.
- Process descriptions must state the physical action being performed.
- Production may output a product already ready to pack. A zero completion speed in a downstream step must not suppress waste/discard calculations.
- Recipe composition is not available in this tool. Keep only the Recipe Book search/link section in both modes. Blending/batching remains a labor process; never expose ingredient percentages, composition editing, or recipe exports.

## 4 Post-Production

- Post-Production owns packaging application and packout labor after production.
- Filling actual product into the individual unit container belongs to Production. Post-Production starts with filled units; generated physical action names must describe finishing and packout rather than product filling.
- Each step must describe the physical journey, for example `10 oz pouch -> packaged into 9x5x5 shipper`.
- Keep steps in chronological packaging order and retain department ownership selectors so work can move between Packout and Fulfillment without losing the activity or cost.
- Waste/discard is applied sequentially to the final units from the preceding process or packaging step.
- Process Completion Speed controls labor and elapsed time for the step.
- A speed of zero means no action labor is performed for that step; waste/discard must still affect required quantity.
- Label and tab component costs are defined in Packaging Materials component details, not duplicated in Post-Production.
- Show label and tab application inputs only when the selected packaging component requires them. Label application is the first process when an applied label is selected, followed by tabs and any subsequent assembly. Do not invent a generic unit preparation process; preserve existing extra handling rates under Labor and schedule.
- Department choices are Production, Retail Packaging, Warehouse/Palletization, and Custom. Map legacy Primary Packaging and Secondary Packout assignments to Retail Packaging.
- Applied-label pickers must filter to label items.
- Packaging quantities, labor, and elapsed time remain auditable in this section while summary PPU uses finished deliverable units.

## 5 Distribution

Distribution replaces the isolated Palletization section and separates shipment preparation from carrier freight.

### Shipment Preparation

- Capture pallet count and pallet cost.
- Capture build, stack, wrap, pallet-jack, staging, case/shipper label, and label-application labor when applicable.
- Include other attributable preparation costs without calling them carrier freight.
- Keep weight and allocation detail available where the necessary inputs exist.

### Directional Carrier Freight

- Provide a separate directional freight input.
- Support average freight per shipper/case or another approved input unit supplied by Purchasing/Logistics.
- Always display the selected freight input unit so cases, shippers, pallets, and finished units cannot be confused.
- Calculate total directional freight and normalize it to finished project units in the summary.
- Do not require final destination addresses, TI/HI, or a destination allocation table before a quote can be completed.
- Mark directional freight as an estimate subject to destinations, allocation, timing, and current carrier rates.
- The historical `$595 per pallet` value is an assumption under review, not an approved universal freight rate.

## 6 Production & Other Charges

- Rename Additional Fees to Production & Other Charges.
- Keep project-specific dollar and percentage charges here.
- Percentage costs use the project cost before additional costs as their base. Dollar entries are costs per finished unit. Display these bases next to the inputs; Sell PPU must not change these costs.
- Ensure fees are included exactly once and respond correctly when Sell PPU changes.
- Keep internal-only controls visually distinct without hiding their effect on project cost.

## 7 Economics and Summary

This section replaces the disconnected Price Adjustment and Total Project Costs presentation.

### Project Cost Summary

- Provide one continuously updating summary organized by department and line item.
- Required columns are: Line Item, Project Units, Unit, Total Cost, and Cost PPU.
- Project Units in the executive summary means finished deliverable quantity.
- Cost PPU equals each applicable line's total cost divided by finished deliverable quantity.
- Setup and pallet/distribution costs are included in normalized Cost PPU even if their operational calculators use quantity 1, pallet count, case count, or shipper count.
- Preserve operational quantities and units in the detailed source calculators, not as the denominator of the executive summary.
- Separate receiving, testing, purchased packaging, production, post-production, shipment preparation, carrier freight, and additional fees into understandable lines or departmental groups.
- Avoid generic Material Total rows that obscure unrelated receiving or testing costs.

### Project Economics

Place Project Economics directly below the Project Cost Summary and keep all commercial metrics together:

1. Total Project Price
2. Total Project Cost
3. Sell PPU
4. Cost PPU
5. Margin Percent
6. Margin Dollars
7. Margin Dollars per Unit

Sell PPU is the primary editable pricing input and may be entered early or late in the workflow.

Required formulas:

```text
Total Project Price = Finished Units * Sell PPU
Cost PPU = Total Project Cost / Finished Units
Margin Dollars = Total Project Price - Total Project Cost
Margin Percent = Margin Dollars / Total Project Price
Margin Dollars per Unit = Sell PPU - Cost PPU
```

Changing Sell PPU must update revenue and margin only. It must not alter Total Project Cost or Cost PPU.

Invalid pricing allocations must be clearly flagged and explained. Line-level customer pricing allocations must not become negative or zero. Reallocation between raw material and first-level packaging may be used to preserve the entered total revenue when both lines remain positive.

## Quote approval CRM and identity

- Keep Quote Approval in a compact single-row presentation near the top.
- Internal approval status is edited directly in its displayed status field: Draft, Final Review, Approved or Rejected. Both modes read current CRM decisions on load/focus and sync explicit internal decisions through the approval-only endpoint. Failed decisions remain pending locally for retry on Save. Reading CRM must not dirty an otherwise saved quote.
- Customer Approval Status uses CRM Quote_Stage: Quoting in progress, Ready to send, In review by customer, Approved, Rejected or Expired. Sending/saving a Draft quote sets Quoting in progress; a transition to internal Approved sets Ready to send. Ordinary saves preserve existing CRM internal decisions and later sales-owned customer states. Internal rejection never implies customer rejection. The CRM workflow Quote internal approval - customer status handles direct CRM internal edits (Draft/Approved branches).
- Deals use only the native Quotes related list, including the Link URL field (API Link, field ID 2612569000206429038), alongside Quote Name and both approval statuses. Keep native record actions and Quote Name pointing to CRM. The Link URL opens the production pricing-tool CRM edit launch in a new tab for either mode. The CRM workflow Quote pricing tool link (2612569000206429061) runs on Create or Edit when Link is empty, with quoteId mapped to Quotes - Quote Id, and calls SetPricingToolLink. Link-only writes disable other workflow/approval/blueprint triggers. Existing quotes were backfilled without changing pricing or approvals. The duplicate custom Quotes with tool links list is hidden; do not re-add it. Deluge sources are in crm/approval-workflow; PricingToolQuotes.deluge is retained only as an archive of the hidden list.
- Show customer approval, decision maker, and decision date without a redundant title row.
- Expose a unique system-generated Quote Number.
- Saving an existing CRM-linked quote updates the same CRM Quote record, including its current auto-generated or manually renamed Subject.
- Saving must not create a duplicate CRM Quote.
- Saving a CRM-linked quote automatically syncs it to CRM without navigating to another application page.
- Save New creates a separate quote and prompts with the prior quote name in an editable field.
- CRM Deal launch supports starting from scratch or cloning an existing quote.
- Edit Quote lists all quotes for the Deal; with one quote it opens directly, and with multiple quotes it opens a selection page.
- The CRM related list should show Last Modified Time and Last Modified By instead of PDF Download URL where CRM configuration allows.

## Environment and release rules

- Development URL: `https://jdi-pricing-tool-914416811.development.catalystserverless.com`
- Production URL: `https://jdi-pricing-tool-914416811.catalystserverless.com`
- Implement and test this overhaul only in development until explicit promotion approval.
- Do not point production CRM buttons or production users at a development-only build.
- Preserve Quotes, Packaging Cost Database, audit data, and CRM IDs during promotion.
- Before promotion, validate known quotes, exports, CRM update behavior, data-store availability, and quote naming in production-like conditions.

## Open investigations

These items require business confirmation. Preserve current behavior or expose the ambiguity; do not silently invent a new formula.

1. Packaging quantities: distinguish total counts from pack ratios and identify migrated invalid configurations.
2. Samples: determine whether production samples increase required input or reduce deliverables, and reconcile them with separate sample fields.
3. Overage terminology: distinguish summed stage rates from compounded uplift.
4. Staff and stations: confirm whether the field represents parallel stations or a multi-person crew and how that affects cost versus elapsed time.
5. Component cost composition: trace labels, tabs, and other costs before classifying differences as defects.
6. Outbound weight: confirm whether waste quantities or only shipped deliverables belong in physical shipment weight.
7. Fractional procurement: define rounding policy, calculation precision, and display precision for cases, shippers, pallets, and very small PPUs.
8. Schedule logic: confirm concurrency, shift length, working calendar, capacity, and date rounding.
9. Shipment terminology: define the exact contents of legacy outbound fees and avoid implying carrier freight is included.
10. Percentage fees: define each percentage base and verify that it responds to Sell PPU without double counting.
11. Manufacturing: validate a populated production quote before revising recipe, machine, operator, loss, or labor formulas beyond approved rules.

## Implementation sequence

1. Capture regression baselines for representative saved quotes and resolve or explicitly document economic-definition blockers.
2. Reorganize navigation and field ownership into the seven target sections without changing totals.
3. Build the continuously updating departmental Project Cost Summary and remove redundant standard-view outputs.
4. Build the Project Economics strip and make Sell PPU the primary commercial control.
5. Complete Purchasing and Materials attribution and eliminate duplicate packaging/component costs.
6. Complete Production and Post-Production ownership, physical step descriptions, and schedule integration.
7. Build Distribution with separate shipment preparation and directional carrier freight.
8. Expose Quote Number and optional quote-level recipe linkage.
9. Validate CRM create, edit, save, Save New, rename, owner update, and duplicate-prevention workflows.
10. Run regression tests and review the development build before production promotion.

## Focused QA coverage

- Bartesian 6,600-unit quote as an arithmetic reference, subject to its unresolved quantity assumptions.
- A quote using purchased/landed materials and directional freight.
- A large-volume quote using averaged freight without a destination plan.
- A populated manufacturing quote covering process rate, operators, machines, loss, labor, and elapsed time.
- Edge cases: missing or zero quantity, missing Sell PPU, nonzero samples, partial-case rounding, percentage fees, zero-speed waste-only post-production steps, and schedule overrides.

## Definition of done for each implementation batch

- Existing project totals remain reconciled unless an explicitly approved formula change requires a difference.
- The changed workflow is usable at supported laptop and external-monitor viewports without overlapping controls or mandatory horizontal page scrolling.
- Sidebar navigation lands below the fixed navbar and reflects the new section labels.
- Data persists through Save and reload.
- CRM-linked saves update rather than duplicate the Quote.
- PDF and spreadsheet exports use the same finished-unit economics and section terminology as the application.
- Automated tests cover changed calculations and compatibility behavior.
- The development build is visually checked before creating the deployment ZIP.

## Bulk production charges and column layouts

- Quantity tiers use numbered columns with sticky field labels and synchronized horizontal scrollbars. Each column remains an alternative quantity; only the selected tier contributes to totals. Charge calculations by quantity tier uses the same column orientation.
- Production & Other Charges supports optional Add labor entries. The collapsible Labor subsection exposes throughput per minute per machine, efficiency buffer, total operators, and machines; the cost/labor rate is dollars per operator-hour. Rates and throughput start blank, not estimated from other costs. Operators/machines default to 1 and buffer to 0, all editable. Legacy charges have no labor configuration and retain their original calculations.
- Labor elapsed hours = output / (throughput per minute x 60 x machines x (1 - efficiency buffer / 100)); operator-hours = elapsed hours x total crew; labor cost = operator-hours x hourly rate. Buffer is applied once. Whole-package/item output uses the existing count rounding; weight throughput retains precision and its own UOM conversion. Output-basis changes clear throughput to prevent reinterpreting unlike dimensions. Missing labor inputs remain pending, distinct from an explicit zero hourly rate. Included labor enters the existing charge calculation once per tier and appears in summary and internal CSV/PDF details; do not add costs already included in landed cost.

- Bulk labor columns mirror the Customer process matrix: throughput/operators/machines and selected-tier Required quantity, Standard labor, Labor cost, and Elapsed hours precede a collapsible Labor and schedule group. The group contains hourly labor rate, efficiency buffer, hours per shift, working days per week, and minimum total operator-hours. Calculation details is a separate collapse group. Shift settings are optional schedule inputs and never change cost; missing/invalid settings show Schedule pending. Legacy labor without a minimum retains its exact calculation. An explicit minimum floors total operator-hours before multiplying by the hourly rate; elapsed hours use the total crew.
- Bulk label material prices belong to each Packaging Structure column (Include labels, label cost/ea, labels/container, extended label cost, status and note). Enabled costs use that level's whole container count and contribute once through the shared charge engine. Label application labor stays in Production & Other Charges. Do not enable label material costs already included in product/component costs or existing saved charges. Older named label material charges retain their original basis/inclusion and remain editable under Saved label charges within Packaging Structure; moving their presentation must not rebase or duplicate them. No automatic conversion of ambiguous historical label costs is allowed.

## Database read budget

- Saved Quotes loads saved snapshots in keyset pages of 50 through /quotes?includeData=1&limit=50. Do not reintroduce one detail GET per listed quote. Reserved catalog rows remain excluded; cursors use raw table row IDs, and a damaged snapshot does not block the other rows. Keep the legacy names-only array endpoint for older clients. New save dialogs use paged names-only requests.
- Reference reads use a tab-private, memory-only cache with in-flight deduplication: packaging components and Bulk catalog 5 minutes; quote lists/names and audit history 1 minute. Successful quote/catalog/component mutations invalidate their related cached reads. Sign-out clears caches. Never cache failed authentication as an empty list. Explicit Refresh bypasses age checks, and saved pricing/component snapshots must never be repriced by a catalog refresh.
- Load audit history when the database modal opens; do not read it during ordinary Customer pricing. Load Bulk catalog when opened and packaging components when a format is present. A normal Saved Quotes list entry is read-only and shows saved status; its explicit Refresh action checks CRM with at most four concurrent calls, without rewriting saved quote snapshots.
- Recognize exhausted Data Store Fetch allowance as DATASTORE_QUOTA_EXCEEDED (503 with Retry-After), with a clear user message. Back off automatic cached reads for five minutes; an explicit refresh may check recovery. Do not add automatic retries that consume a depleted quota.
- Provider billing is not inferred from HTTP request counts. Log bounded quote page reads (route, elapsed time, rows returned) without quote contents, customer names, or tokens. Use Catalyst Billing reports for account-level attribution; Development and Production and multiple projects can share allowances.

## Bulk quote saving (November 19, 2026)

- The Bulk product catalog and its API routes have been removed. Keep the separate Packaging Cost Database pickers and saved component snapshots. Legacy catalogUom and product metadata remain passive for saved worksheet compatibility, and reserved historical catalog rows remain hidden from Saved Quotes.
- Bulk quote naming lives in the navbar, not Project Inputs. First Save opens a Quote Name dialog; Save updates the current quote ID; Save New opens a naming dialog and creates a separate complete worksheet. Quote options > Rename Quote changes the saved name in place. The navbar shows the current saved quote name and an unsaved-changes dot, with the same Customer project styling and desktop/mobile controls.
- Read the current record metadata before an existing quote update, retain authorship and history, and append a save audit entry. New copies get their own authorship/history. A name-only rename must not save or discard unsaved cost edits, and must not mark those edits as saved. Use the backend's latest quote_name when saving an existing record. Block duplicate names, retain the naming dialog on server failure, and prevent duplicate submits. No CRM send occurs from Bulk save actions.
- Whole worksheets, rather than a separate catalog, retain all SKUs, quantity tiers, charges, recipes, packaging and UOMs. Preserve old local drafts and saved quotes. Opening customer details or product options must not fetch a catalog. Keep the existing memory-cache invalidation and read-budget protections for quote saves.














- Both pricing modes share an unsaved-changes guard. In-app navigation, starting a new worksheet, loading another quote/revision and signing out offer Save Changes, Discard Changes and Keep Editing. Saving must succeed before continuing; failed or duplicate-name saves preserve the draft. Discard restores the last saved baseline (or clears a new unsaved worksheet); persist baselines with browser drafts. Safe Customer project/quote previews preserve the live draft. Refresh, tab close and browser close use the browser-controlled beforeunload confirmation, whose text/buttons cannot be customized; keep recovered unsaved drafts instead of overwriting them with the same saved server record. Do not save or send to CRM merely for displaying or dismissing this warning.

- Customer quote PDFs omit the internal Packaging Journey block. Present the material total as "Product Filling, Handling & Intake (receiving, inspection, staging) - [Product name]" and show finished delivered units, never the material intake/overage quantity. Retain original costing and price-adjustment allocation; unit/case PPU views must not change delivered counts. Internal worksheets retain operational quantities and cost detail.

- Legacy saved composition fields remain passive for backwards compatibility. Preserve them on load/save, but do not create ingredient rows when adding/changing processes or render composition details in internal/customer exports. Removing composition must not alter raw-product, labor, packaging or quote totals.

- Main Navbar stays one row in Customer and Bulk. The full navigation starts at 1680 CSS pixels, with fixed action widths and a flexible, ellipsized quote identity. Save, Save New and the unsaved caution remain on the same desktop row. The compact menu overlays the page rather than increasing navbar height. Inline renaming must keep the same title footprint.

- Cost status selectors belong beside manually entered cost rates/amounts only. Calculated production/post-production labor totals and fetched packaging component prices have no selector. Review labor at the manual labor/wage rate; a shared post-production wage status updates its handling/label/tab review entries together. Labels/tabs selected from the cost database have no flag until the user manually overrides the rate; selecting a database item again restores database provenance. Preserve existing rates, statuses, pending warnings and totals without automatic reclassification.

## Customer and project requirements tracker

- Tools > Requirements tracker opens the same quote-linked tracker in Customer project and Bulk. Open full screen with an unnumbered, selectable input checklist from the current workbook-based generic input catalog, divided into collapsible operational categories. Use live quote validation for completion without adding extra categories. Preserve saved legacy requirement metadata. Search and selection filters run locally. Users select required inputs and assign owner emails, deadlines, notes, UOM, applicable product/configuration and sources. Completion is derived from entered tracker values or linked live source fields; no manual status selector. Retain resolved selections and their owners/notes. Existing status metadata is preserved for compatibility but is not the completion control. Opening the tracker never preselects inputs or writes defaults. Explicit cost zero is not missing, Estimated is not Pending, and Not Required sections do not create missing cost items.
- Requirements save through the existing quote Save / Save New, browser draft and unsaved-change protections. Customer project stores optional versioned `formData.projectRequirements`; Bulk stores optional versioned `bulkWorksheet.requirements`. Legacy quotes without requirements remain compatible; simply opening the tracker must not write defaults or change the quote.
- Changes to requirements never alter calculations, cost status, approval status or customer exports, and never auto-save or send anything to CRM. Save the quote to persist edits. Missing owners/deadlines are allowed while planning; overdue flags refer to unresolved requirements with past local-calendar due dates. Supporting links open only explicit HTTP(S) URLs in a new tab.

- Requirements are selected from the Requirement dropdown, grouped by source section/subsection and numbered to match the list. Section and status changes reset that selection. Titles are read-only source descriptions, including preserved legacy entries; no requirement-title text box or manual entry is needed. Selecting a requirement filters the displayed tracking details and never moves owners or notes to another source input.

- In the Requirements tracker, authenticated pricing users whose Catalyst role is Admin/Administrator (including App/Super variants) can toggle View current source values. `/auth/me` derives `isAdmin` on the server from Catalyst `role_details`, never from a quote, email naming convention or browser draft. Missing/unknown roles and packaging-only users do not qualify. The toggle and value cells are absent for non-admins.
- Current requirement values are read-only live input details, with explicit UOM and cost status where available. Blank/null displays Not entered; numeric zero remains zero even when the review status is Pending. These transient values are not copied into saved requirement metadata, cost calculations, approvals, customer exports or CRM. Legacy manually entered requirements without a source show that no source value was recorded.

- Selecting a pricing workflow must preserve merged outer/hash URL parameters (hash values take priority). Route Customer project to `/customer-project` with intact CRM create/edit/revise intent, deal/contact IDs and prefill details. New Customer CRM launches retain Start from Scratch / Clone Existing Quote; existing CRM edit/revise launches retain their original load behavior rather than triggering the new-quote prompt. Bulk selection also retains URL context for its own saved worksheet and CRM integration.

- New CRM create launches at the root always ask Bulk / Customer project first, overriding remembered Customer mode. Selecting Customer project then shows Start from Scratch / Clone Existing Quote with CRM details intact. CRM edit/revise and saved-quote links bypass the pricing picker. Per user direction (2026-12-03), this is a desktop-only employee tool; use desktop UI verification rather than mobile checks for future changes.

- Desktop navbar: show the full navigation, Tools, Saved Quotes, quote identity and save actions from 1200 CSS pixels upward. The former 1680px breakpoint hid the navbar on ordinary laptop viewports/browser zoom. Keep one row with compact logo/spacing, CRM label and unsaved-warning text at intermediate desktop widths; retain accessible labels and full warning tooltip. Long quote names truncate and keep their inline rename control stable. Verify both modes at 1200, 1280, 1366, 1440, 1536, 1680 and 1920 without page overflow.

- Bulk includes section-local Apply to all SKUs actions beside Packaging Structure, Quantity Tiers and Production & Other Charges. With at least two SKUs, choose a source SKU and explicitly confirm replacement of that section only on every other existing SKU. Cancel does nothing; copying never auto-saves or sends to CRM.
- Copy all packaging formats, selected format, structure, database snapshots, label costs, fill/UOM settings and increments; copy quantity/pricing tiers and selected tier; copy charges with bases, labor details, pending/zero amounts, statuses and include flags. Use independent deep copies and new local format/level/tier/charge IDs while retaining external database item IDs. The source remains unchanged. New SKUs added later are not automatically linked.
- Preserve each target SKU ID, product identity, base landed cost/status/note, order minimum, recipe link and project metadata/approval. Never copy source SKU landed rates into target quantity tiers. Retain a target tier override only for matching net pounds (using the existing conversion helpers); newly introduced net quantities use the target default cost. Ambiguous duplicate quantity overrides use the target default rather than choosing a rate arbitrarily. Selected empty source formats or charges explicitly clear those target sections, with a warning before confirmation. Existing calculation, draft, unsaved-change, Save/Save New and export mechanisms remain authoritative.

- Bulk Project Inputs mirrors the Customer project Sales Representative and Customer Details sections: four Brand radios, the same Justin Jordan / Greg Portnoy / Candice Graham picker with Add Rep, and the same two-column Account Name, Deal Name, Customer ID, Contact Name, Phone and Email fields. These are visible sections rather than the old collapsed Customer/contact form. Customer project UI/state is unchanged; Bulk uses controlled isolated fields. Project notes remain optional below them.
- Keep Bulk legacy account/contact fields canonical and store optional new `bulkWorksheet.customerDetails` metadata (including CRM deal/account/contact IDs). Save/update/new-copy and browser drafts preserve all metadata; mirror customer identity details into the saved quote customer record. Older worksheets show their existing account/contact; optional legacy saved customer metadata can populate the new fields without modifying pricing.
- Fresh CRM creates choosing Bulk resolve the deal and its linked contact with at most two bounded read-only lookups. Prefill account, deal, customer ID, contact, phone, email and sales rep. Deal Owner takes precedence; Contact Owner and URL values provide fallbacks. The CRM deal-contact response now adds salesRep/Owner without changing Customer-project handling. Failure retains available URL details, shows a warning and allows manual editing; no automatic server save or CRM send occurs.
- A fresh CRM Bulk launch creates a new worksheet rather than overwriting the previous saved quote. Protect an existing dirty Bulk draft with the normal Save / Discard / Keep Editing guard before replacement. Keep Editing cancels autofill and retains that draft. Consume launch parameters with history replacement, without triggering a spurious navigation guard; store resolved IDs in Bulk metadata and never overwrite Customer project context. Explicit saved quote links do not trigger autofill.

- Bulk CRM and customer PDF exports accept off-increment ordered quantities. Never increase customer order quantities to permit syncing. Keep package increments as nonblocking planning/costing warnings in the quantity status, internal CSV and internal PDF. Preserve all cost/price/UOM validation, pending-cost handling and actual order minimum checks.

### Selected-input owner notifications

- Owner assignments accept internal JDI emails suggested from a shared, user-maintained mailing list; never enumerate app users for the owner picker. Save through the normal quote workflow before using Notify owners. Notifications group only selected outstanding inputs by owner and include numbered inputs, project/customer, category, due date, applicable product/configuration, UOM, source/notes and the quote link. Notification sending does not save or change quotes, costs, approvals or CRM. Reject unsaved requirement metadata and invalid/external owners. Surface per-owner sending failures and avoid repeated successful sends during a short retry window.
- Email setup is explicitly deferred at the user's request (December 11, 2026). Do not configure Mail or send real notifications during implementation. The action stays disabled without a verified `JDI_REQUIREMENTS_FROM_EMAIL` sender configured on quotes-api. When later enabled, send through Catalyst Mail and use the logged-in user as Reply-To. Tests mock delivery.

- Tracker checklist input labels have no numbering. Exclude Compliance and recurring costs, Labor and account support, Project Inputs and Schedule / Project Setup, and Additional Costs / Costs from categories, selections, counts, bulk assignment and notification requests in both modes. Keep any historical saved metadata for those categories intact without resurfacing it in the tracker.

- Requirements tracker tables use the same fixed column layout in both modes: Need, Input, Completion, Owner email, Input value, Due date. Place completion badges in their own column, never above the input value; owner/value/date fields align at the top of each row.

### Shared requirements mailing list

- Both tracker modes use Manage mailing list to search, add, edit and remove named contacts. Seed the 13 user-provided contacts once in Development, then preserve edits and removals; opening or refreshing never reseeds contacts. Contacts need no app account. Store them separately in Requirement_Mailing_List with a unique lowercase email. All authenticated pricing-tool users can maintain this shared list through the guarded API; packaging-only and unauthenticated accounts cannot access it. Do not grant browser roles direct table access.
- Contact updates are explicit API saves independent of quote Save and never change quote assignments, pricing, CRM or email settings. Existing assignments remain stored email addresses after a contact is edited or removed. Keep email delivery deferred and unconfigured.

### Workbook-based tracker inputs (December 14, 2026)

- Replace the earlier checklist with all 71 inputs in the supplied cost-input workbook, Input List rows 5-75, grouped into its 14 categories. Keep source codes as stable internal identifiers, without showing numbered labels. Generalize categories, labels, units and scope: no customer/distributor names, product names, actual SKUs, dates, sample-order numbers, fixed assortment counts or assumed packaging formats/counts. Retail displays are optional and count-neutral; customer program costs are generic. Include all workbook categories, including Labor and One-time development and setup costs.
- Carry generic suggested UOM and applicability guidance on each selected input. Do not copy workbook costs, owners, received/validated statuses, dates or product-reference records into project defaults. Do not add recipe-composition editing or alter calculations, prices, approvals, CRM or mail setup.
- Preserve existing IDs, owners, values, units and notes for clearly equivalent older selections, showing their current generic labels/categories. Retain unmatched earlier metadata outside the active checklist without deleting or automatically saving it. Never merge multiple saved assignments or equate a partial old input with a new composite requirement.

### Input collection and owner entry (December 14, 2026)

- Requirement owners use a replaceable/clearable mailing-list dropdown with a manual email option. Pin the edited owner row while its owner is being changed under a text filter, so it cannot disappear mid-entry. Assignment changes take effect for recipients after the normal quote Save.
- The tracker has Select inputs and Enter values views and a shared received/missing progress meter. Count only selected current inputs; recorded zero is received, blanks are missing, and percentages reconcile to 100 for a non-empty selection. Ignore submissions belonging to a previous owner. A received response does not confirm source costs or change quote pricing.
- Prepare owner entry links is independent of email configuration and requires saved selection/assignment metadata. It creates one private 14-day entry link per owner for their needed inputs. Each form exposes only that owner's still-assigned inputs, supports partial saves and later edits, and never exposes quote pricing or writes quote snapshots, approvals or CRM. Preparing new links replaces the old links for those owners. Keep only token hashes in the private Requirement_Requests table.
- Public recipient read/save endpoints accept tokens in POST bodies, with no-store/no-referrer/noindex headers. Keep every other pricing API behind normal authentication. Recipients need no app account; entry links are capabilities scoped to their assigned inputs, not pricing-tool invitations. Store responses separately from quote data, and reject stale revisions and attempts to edit other inputs.
- Group every owner's needed inputs into one email with one entry link, never one email per item. Duplicate-send suppression must not rotate a link that was already emailed. Email remains unconfigured and disabled until explicitly requested; do not send real test emails. Refresh received values on explicit request or when returning to the open tracker, without background polling or per-input fetches.

- Requirement_Requests stores authenticated encrypted response payloads. Preserve the server-only JDI_REQUIREMENTS_ENCRYPTION_KEY across deployments; never rotate it implicitly or place it in client/local deployment config. Omit deployment.env_variables rather than sending an empty object, so server-managed secrets remain intact. The Development table has unique request_key/token_hash, quote_id, owner_email, request_data (text), and expires_at columns.

### Requirement notification sender (December 15, 2026)
- Add IT Support (itsupport@jdidistribution.com) to the shared mailing list without reseeding or replacing existing contacts. The initial contact set now contains 14 addresses.
- Notification from_email and reply_to use the authenticated req.jdiUser.email; never take a sender from request JSON or a fixed environment variable. Keep duplicate suppression scoped by sender. Catalyst Mail still requires the logged-in sender to be verified; show a per-owner error on rejection and never report failed messages as sent. Preparing links remains independent of mail setup. No real notification is sent as part of deployment verification.
