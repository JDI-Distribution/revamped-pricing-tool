# Text wrapping, economics size and Open Sans

Deployed to Catalyst Development on December 17, 2026. [Release verification](development-layout-release.json) confirms identical tested/deployed JS, CSS and Open Sans font bytes. Client-only deployment; no quote, API or Production changes.

- Root cause: the shared native select always has an internal w-full class, so a :has(>select.w-full) wrapper rule incorrectly stretched every inline dropdown to the entire row. Combined with overflow-wrap:anywhere, this compressed labels to individual characters. Removed that redundant wrapper rule; explicit wrapper width still works for intentionally full-width fields.
- Material costing keeps a nonshrinking label and appropriately sized dropdown. Assortment tables have stable column widths, word-boundary heading wrapping, unbroken numeric values and synchronized horizontal scrollbars. Other dropdown consumers retain native event/ref contracts.
- Economics rail now scales from 390 to 480 CSS pixels in both modes, with larger headings/financial values and more metric spacing. Narrow-screen sheets are also larger within the viewport.
- Open Sans is self-hosted through Fontsource and inherited throughout the app, including portaled dialogs and menus. Font license is included in public/fonts. No external font service is required.

Validation: TypeScript and isolated Vite build passed; both existing UI workflow scripts passed; assortment entry/conversion/save regression passed. Added a permanent assortment UI regression checking actual Open Sans loading, single-line Material costing label, readable table header widths and expanded economics width. Layout screenshots inspected at desktop and laptop sizes; the existing four-viewport tests continue to pass.

[Corrected assortment and expanded economics](assortment/customer-assortment.png)
