# Local UI redesign

1. Economics follow the entire ledger, making pricing impact hard to scan. Put economics before departmental detail; keep existing calculations and pricing drivers.
2. Navigation and action controls compete with long quote names. Use a compact action bar and a persistent three-destination strip; independently collapse the rails.
3. Oversized fields, repeated borders and status boxes weaken hierarchy. Use a flat worksheet, 34px white controls and a restrained ledger with quiet rules.

Palette: Canvas #f4f5f7; Paper #ffffff; Ink #24262b; Muted #6b7079; Rule #e2e4e8; JDI red #bd3535.
Typography: system sans for labels, tabular numerals for all financial data. Body 13px, section title 14px, primary economics 22px. No display font.
Layout: 210px sections | flexible worksheet | 340px economics. Collapse the section rail first below 1280px; sheets below 1024px. 4px spacing scale.
Critique: avoid dashboard metric tiles, decorative icons and excessive red. Only primary actions and active navigation use red. Ledger row rhythm rather than card stacks.

All data in screenshots are local fixtures. All API calls intercepted; no live writes or deployment.
