# Catalyst Environment Workflow

This project uses Catalyst's built-in **Development** and **Production** environments inside the `jdi-pricing-tool` project.

## Environment Boundaries

| Environment | Purpose | Application URL |
|---|---|---|
| Development | Build, test, and validate changes | `https://jdi-pricing-tool-914416811.development.catalystserverless.com` |
| Production | Live employee workflow and CRM links | `https://jdi-pricing-tool-914416811.catalystserverless.com` |

The browser uses same-origin `/server/quotes-api` requests. A Development page therefore talks only to the Development function and Data Store, while a Production page talks only to Production.

## Local Development

From `app/`:

```powershell
npm run dev
```

Vite proxies `/server/*` to the Catalyst Development URL. To use a different Development project locally, set `CATALYST_DEVELOPMENT_ORIGIN` before starting Vite:

```powershell
$env:CATALYST_DEVELOPMENT_ORIGIN = "https://another-project.development.catalystserverless.com"
npm run dev
```

Never point this proxy at Production.

## Deploy To Development

1. Confirm the active project before every deploy:

   ```powershell
   catalyst project:use jdi-pricing-tool
   catalyst project:list
   ```

2. Build the web client:

   ```powershell
   cd app
   npm run build:development
   ```

3. Upload `app/dist/out-development.zip` to Web Client Hosting in the **Development** environment.

4. Deploy the function from the repository root:

   ```powershell
   catalyst deploy --only functions:quotes-api
   ```

5. Test the Development URL. The navbar must display the red **Development** badge.

## Promote To Production

Catalyst CLI and direct Web Client Hosting uploads target Development. Production releases are deliberate console promotions:

1. Open the `jdi-pricing-tool` project in Catalyst.
2. Go to **Settings > Environments > Deployments**.
3. Create a **Development to Production** deployment.
4. Select the web client, `quotes-api`, and required schema/configuration changes.
5. Review the generated diff before beginning deployment. Do not include Development test records in later deployments.
6. Verify the Production URL. It must not display the Development badge.
7. Configure Zoho CRM buttons and public links to use only the Production URL.

The first Production deployment migrates all available features, components, and Development data. Clean Development test data before that first promotion. Later deployments allow feature and data selection.

## Function Variables

In **Functions > quotes-api > Configuration > Environment Variables**, define separate Development and Production values for secrets and integrations:

- `JDI_PUBLIC_APP_ORIGIN`
- `JDI_PRICING_APP_USERS`
- `JDI_PACKAGING_DB_USERS`
- `ZOHO_CRM_ORG_ID`
- `SHOPIFY_SHOP_DOMAIN`
- `SHOPIFY_ADMIN_ACCESS_TOKEN`
- `SHOPIFY_CLIENT_ID`
- `SHOPIFY_CLIENT_SECRET`
- `SHOPIFY_API_VERSION`

Recommended `JDI_PUBLIC_APP_ORIGIN` values:

```text
Development: https://jdi-pricing-tool-914416811.development.catalystserverless.com
Production:  https://jdi-pricing-tool-914416811.catalystserverless.com
```

The function can infer the current origin, but pinning this value prevents CRM PDF links from depending on forwarded request headers.

## Release Checklist

- Development badge is visible in Development and absent in Production.
- Saving and loading a Development quote does not affect Production quotes.
- CRM test records created from Development contain Development links only.
- Production CRM records contain Production PDF and edit links only.
- Production function variables contain production credentials.
- Catalyst deployment diff contains only intended code, schema, and data changes.
