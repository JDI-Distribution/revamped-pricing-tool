# Desktop navbar Production fix ? December 3, 2026

Completed and source-verified. Catalyst deployment 56569000000616003, Restore desktop navbar 2026-12-03, reports 1/1 successfully deployed and 0 failed.

The 1680 CSS-pixel desktop breakpoint hid full navigation behind the hamburger on laptop widths and browser zoom. Full navigation, Tools, Saved Quotes, quote identity and save actions now show from 1200 CSS pixels. Compact spacing, logo, warning text and CRM label keep a single row; accessible labels and the unsaved-warning tooltip remain.

Verified Customer project and Bulk at 1200, 1280, 1366, 1440, 1536, 1680 and 1920 CSS pixels, including unsaved status, long title truncation, inline editing, visible navigation/actions and no page overflow. Desktop smoke checks use live Production JS/CSS with an isolated page shell and mocked app APIs to avoid writes.

Only Web Client Hosting 0.0.48 updated. The API, Data Store, authentication, project configuration and all other components had no changes. Production assets and API hashes match audited Development. Prior client/API backups and checksum evidence are retained in this folder.
