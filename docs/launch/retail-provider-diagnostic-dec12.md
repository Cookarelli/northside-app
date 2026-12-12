# Retail provider diagnostic

Status: prepared and locally verified; no diagnostic deployment was created by this change.

## Purpose

Verify that the customer application's existing production Shopify credentials,
rather than the separate ChatGPT connector, can read the Retail order projection
fields and have the expected Northside Cash scopes. It performs no data writes,
issues no credit, and submits no redemption or checkout.

The build must finish with status ERROR. `verify-retail-provider.cjs` exits 1 on
success, failure, unhandled error, and the 55-second watchdog. It creates no public
output. The original HTTP handler is never invoked.

## Deployment inputs for root review

Use the existing `northside-customer-pilot` project and production environment.
The diagnostic explicitly pins project `prj_ew70zOV4frVoFmU5nfljsNDoxHbZ`.

| Deployment file | Input |
|---|---|
| `apps/customer/api/handler.mjs` | Existing original source SHA-1 `1e5cc8536b70c161f9b75cd670e9c90371a7182c` |
| `apps/customer/package.json` | Existing full-dependency package SHA-1 `f2c494fa3a89b65a0d0da06f2feaefee9b22750e` |
| `apps/customer/verify-retail-provider.cjs` | `scripts/recovery/verify-retail-provider.cjs` |
| `apps/customer/retail-loyalty/policy.mjs` | Reviewed `scripts/recovery/retail-loyalty/policy.mjs` |
| `apps/customer/retail-loyalty/shopify-orders.mjs` | Reviewed `scripts/recovery/retail-loyalty/shopify-orders.mjs` |
| `apps/customer/vercel.json` | Diagnostic configuration below |

Use project root `apps/customer`, Node 24, framework `null`, build command
`node verify-retail-provider.cjs`, install command `npm install --ignore-scripts`,
and output directory `public`. Do not wrap the build command with a command that
swallows its exit status. Do not supply an HTTP route or rewrite for this script.

The script verifies the package and both pure-module hashes, copies the original
handler to a private mode-0600 temporary file beside it, appends only
`export { adminQuery };`, and imports that copy. It deletes the copy before exit.
It does not overwrite the source handler or any environment variable.

## Read boundary

The actual adapter is called with API version `2026-10`. A fetch guard permits
only the pinned shop's normal client-credentials token exchange and the exact
allowlisted read-only GraphQL documents. Mutations, different destinations,
different API versions, unexpected documents, and more than 32 GraphQL calls
are blocked.

The scope check compares the actual authenticated app with Northside app
`436021788673`. It reports booleans for order/product/customer read scopes and
the three store-credit account/transaction scopes. It does not print tokens,
scope-response bodies, app IDs, or shop URLs.

Order discovery selects at most two most-recent non-test orders. IDs remain in
process memory. `fetchRetailOrder` reads the complete bounded snapshot with a
final provider-version check. Monetary field shapes and line metadata are
validated in memory; only aggregate counts and fixed status/reason codes leave
the process.

The policy receives the original snapshot dates. No membership enrollment date
is invented and no member database is read. Consequently,
`member_enrollment_required` can be the correct policy outcome. The diagnostic
reports `enrollmentContextVerified: false` and is not evidence of an actual
award. A zero-order result reports `orderFieldProbeComplete: false`.

All dependency console output, stdout, and stderr are suppressed while the CLI
runs. Only the bounded `NS_RETAIL_PROVIDER` aggregate records are emitted. Error
messages, stack traces, titles, customer/order IDs, and monetary amounts are
never used as diagnostic output.

## Validation evidence

- `node --test scripts/recovery/verify-retail-provider.test.mjs`: 10 tests passed.
- Both context/scope and recent-order queries validated against Shopify Admin
  API `2026-10` using the Shopify validator.
- Query shapes were also checked against the connector's official Admin schema:
  `currentAppInstallation`, `Shop.myshopifyDomain`, and `orders` with
  `CREATED_AT`, `reverse`, and the `test:false` filter.

Interpret a successful aggregate probe as credential/schema evidence only.
Native POS redemption, device settings, real customer enrollment, and physical
register behavior still require their separate verification.
