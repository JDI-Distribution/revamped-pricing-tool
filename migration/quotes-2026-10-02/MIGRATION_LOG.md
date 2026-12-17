# Quotes Data Store Migration

Date: 2026-10-02
Project: `jdi-pricing-tool` (`56569000000131004`)
Direction: Development to Production

## Result

- Development rows exported: 55
- Production rows before import: 0
- Production rows inserted: 55
- Import failures: 0
- Production rows after import: 55
- Missing records: 0
- Extra records: 0
- Duplicate quote names: 0
- `quote_data` payload mismatches: 0

## Catalyst Jobs

- Development export: `56569000000454054`
- Production pre-migration export: `114570000000019001`
- Production import: `114570000000022001`
- Production post-migration export: `114570000000023001`
- Stratus-only Production deployment: `56569000000464116`

## Import Preparation

The import file contains only the application columns `quote_name` and
`quote_data`. Catalyst-generated columns such as `ROWID`, `CREATORID`,
`CREATEDTIME`, and `MODIFIEDTIME` were intentionally excluded so Production
could generate environment-specific values.

Two records use the application's supported `jdi:gzip:v1` encoding. All 53
plain JSON payloads and both compressed payloads were decoded and validated
before import.

Import CSV SHA-256:

`F624AB7A44D6ED9A93951284A3F596D7A2ADD3E0F58001251AEED74150B0976E`

Post-import Production export SHA-256:

`70AEFFD8691C2F8CBFF2B8764EE5A72ACCD4277C2CFE52861BB8458CD689E57B`

The full CSV hashes differ because the Production export contains newly
generated Catalyst system fields. Application fields were compared by
`quote_name`; every `quote_data` value matched byte-for-byte.

## Infrastructure Note

The project initially had no Stratus bucket, which Catalyst bulk import needs
as staging storage. The authenticated, encrypted `jdi-pricing-migration`
bucket was created in Development and deployed to Production. The deployment
diff contained only that one added Stratus bucket and no updates or deletions.

## Files

- `Quotes-production-import.csv`: validated import source
- `development-row-map.csv`: Development ROWID-to-name reference
- `development-export/`: extracted Development export
- `production-before/`: extracted empty Production backup
- `production-after/`: extracted post-import Production export
- `import-report/`: Catalyst import report; error CSV contains zero rows
- `archives/`: original Catalyst export/import ZIP reports
