# Bulk packaging increments - advisory only

Customer ordered quantity remains exact. Off-increment packaging amounts no longer invalidate a quantity tier, customer PDF or CRM send. Whole containers and per-container charges still round up; net product, weight-based costs and selling revenue are not increased. Quantity tiers display a planning warning. Internal CSV/PDF include the warning; customer PDF keeps exact ordered quantity and whole-container count. Actual order minimum, missing costs, invalid pricing, malformed packaging and UOM checks remain unchanged.

Validated 43 focused tests, TypeScript/Vite build, desktop Save with a partial package and pending-cost regression, and an isolated reproduction using quote 114570000000103017's saved worksheet. The latter sends exactly 36,650 lb at $8.49/lb, successfully generates the customer PDF, and repeated Save uses the same mocked CRM identity. No live quote quantities, pricing or CRM records were changed during tests.

Frontend-only release. Production promotion should select CloudScale only; uncheck Serverless, DevOps and Settings. Generate Diff must show Web Client Hosting as the only update.

User initiated promotion. Production JS/CSS and API sources verified against the tested Development release. Production desktop reproduction of quote 114570000000103017 passed with CRM calls mocked: exact 36,650-lb quantity, customer PDF, repeated Save to the same CRM Quote. No live CRM writes performed.
