# Retail-only wallet policy copy

Status: prepared and verified locally; this record does not claim deployment or live earning/redemption activation.

## Approved policy

- One loyalty point per dollar of eligible Retail merchandise after discounts.
- Sports Lounge food and beverages do not earn points.
- Northside Cash is redeemable for eligible Retail merchandise only; Sports Lounge food and beverages are excluded.
- Shopify remains the authoritative store-credit balance. The existing manual customer-profile/native-store-credit flow is described.

## Exact input and output

| Item | Value |
| --- | --- |
| Source deployment | `dpl_5yChh4WrLTb1291RgsPYhBqosYsi` |
| Reviewed source manifest | `scripts/recovery/pwa-google-combined-manifest.json` |
| Source manifest SHA1 | `3a8d9374bc8756b359ec88a9424e81829e417b9e` |
| Current live common bundle | `__common-6c57522bc421c8fcc28316f887382bdd.js` |
| Current live bundle SHA1 | `2c3452b06ff11ebcf7cb2e82c176239357085434` |
| New common bundle | `__common-c362db5e391979e74085cb3f7c94fb6f.js` |
| New bundle SHA1 | `a0cd38b507803da4a9142da53540b4a4cca7fff6` |
| New bundle size | 1,457,229 bytes |
| New manifest | `scripts/recovery/pwa-retail-only-combined-manifest.json` |

The new manifest extends the existing 24-edit build chain with three text-only edits. It retains all older bundles and the exact current live bundle, and rewrites exact loader references to the new content-hashed asset. Gateway code and its pinned hash remain unchanged.

## Scope and limits

Changed text appears in the Wallet earning explanation, Wallet Northside Cash instructions, and online-cart Northside Cash note. Restoring those three original strings reconstructs the entire source bundle byte-for-byte, including Google challenge refresh, email sign-in, session handling, annual tiers, and invitation-only GOAT behavior.

The source wallet has no account-counter QR button or `counter` account action. Its existing barcode UI is an unpaid shopping-basket handoff. This patch does not describe that basket code as payment authorization and does not claim an installed POS tile.

Product eligibility enforcement, point awarding, register configuration, live checkout verification, and any new account QR/POS integration require their corresponding implementation work. This patch does not issue or debit money, change balances, send messages, activate rewards, or alter historical customer data.

## Reproduce

Run `scripts/recovery/patch-pwa-retail-only.mjs` with three arguments: the verified current live common bundle, the reviewed Google combined manifest, and an output directory. The patch refuses a different bundle or manifest by SHA1.

Run the tests with `NORTHSIDE_RETAIL_SOURCE_JS` pointing to the current live common bundle and `NORTHSIDE_RETAIL_BASE_SOURCE_JS` pointing to the original `__common-0264123c96438ca479bc9c7c8e0c45ec.js` asset:

```sh
node --test scripts/recovery/patch-pwa-retail-only.test.mjs
```

Verification completed: five tests passed. They cover wrong-revision rejection, the displayed Retail-only rules, complete behavior preservation outside the three text strings, retained Google/gateway contracts, and an actual deployment-asset build. The build regenerated seven retained bundles, rewrote four representative loader formats, validated syntax and hashes, and confirmed that server/build helpers are excluded from public assets. No browser/deployment or physical POS result is claimed by these tests.
