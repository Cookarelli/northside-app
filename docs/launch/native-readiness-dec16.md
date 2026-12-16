# Northside Collectibles · native release audit · December 16, 2026

**HOLD both store builds.** Native sign-in, Retail Wallet, camera lookup and unpaid basket handoff are required together. Do not substitute the customer website, the TestFlight counter QA backend, an internal APK or an Expo Go session. No EAS builds, store submissions, backend deployments, payment, inventory or credit changes were performed in this audit.

## Release source

- The release branch starts from `65b47df` (December 14), including the December 12 retail loyalty and December 14 retail handoff contrast changes. It carries forward the relevant mobile, shared shopping contract and validation fixes from the separate December 11 audit. The web-only signup branch and historical backend snapshots were not merged. The signed-in native customer path uses Shopify and its return to the app.
- The live native API alias points to the December 8 deployment `dpl_G79wQJ4dqybNKsVgTGvLbdy57xsb`. Its response differs from the later GitHub code. The live browser app points to the December 15 deployment `dpl_9FcJ4vt6GVEW5oFZpDQmxpwdqHoJ`. It includes newer Wallet and basket changes missing from this GitHub checkout. Neither deployment provided an authoritative source commit. Preserve both deployments and compare any Mac mini changes before further integration.
- Native candidate `29a5ff2`, app version **1.0.0** with provisional iOS build **29** and Android version code **29**. Confirm the highest uploaded numbers in EAS and both consoles before paying for builds. The owner selected `com.northsidecollectibles.customer` for the first Play upload. It also matches the registered iOS bundle, Apple record `6835580583`. Play availability, signing, account status and unpushed local files remain unverified.
- SDK 58, React Native 0.88.2, Node 24.x, pnpm 11.25.0. Both platforms build the pinned Expo camera extension from source. The app blocks microphone, overlay, contacts, location and broad media permissions in the Android production manifest. iOS camera copy names product barcodes and slab QR codes. Inspect the signed artifacts for final merged permissions, iOS privacy manifests and removal of Expo development-only entries.

## Mac mini search

Paste the following into Codex on the Mac mini. Keep the original working folders intact.

```text
Find unpublished Cookarelli/northside-app work on this Mac. Read only.
Check development folders, Desktop, Documents, Downloads and ~/.codex/worktrees
for matching clones, linked worktrees, detached checkouts and loose source copies.
Skip Northside HQ, dependencies, generated builds and secrets.

Set GIT_OPTIONAL_LOCKS=0. Inspect staged, unstaged and untracked source changes,
all local branches, stashes and recent reflog entries. Compare to GitHub with
git ls-remote if available. Never fetch. Use 65b47df on fix/handoff-barcode-contrast-dec14
as the baseline. Check older divergent work too. Label uncertain push status.
The release/northside-readiness-dec16 branch is a later audit candidate.

Prioritize the December 15 customer site, Wallet, Retail loyalty, basket/POS
handoff, scanner, native Shopify sign-in and API routes. Look for deployment
evidence for the Vercel IDs in the release audit if available. Return a short
ranked summary with folder, worktree, branch, commit, dates, changed source
paths, unique features and confidence. Identify the best source to preserve.

No edits, checkout, stash creation or restoration, pull, reset, commit, push,
install, build, deploy or deletion. Never open secrets or include credentials,
customer information, environment values or raw diffs in the report.
```

## Stop conditions and repairs

| Required feature | Live evidence | Required server work before builds |
| --- | --- | --- |
| Sign-in and deletion | A production PKCE intent returned `service_unavailable`. No email or customer sign-in was attempted. | Restore the production Shopify customer integration and approved callback. Verify the intent, exchange, renew, logout, account terms, order history, and deletion endpoints with a disposable member. Preserve the tenant and verified Shopify customer mapping. |
| Scanner | The live catalog, Singles and product detail lookups passed. Direct Code 128, EAN-13, UPC-A and slab QR lookups passed. Unknown codes returned not found. The public info response says `scanLookupConfigured: false`, so the guest screen correctly withholds camera access. | Reconcile the deployed info handler with the approved production scanner configuration. Confirm camera lookup is authorized, online and correctly reported. Do not force the flag in the client. |
| Retail Wallet | The website uses first-party browser cookies. The current native host does not advertise the Wallet and the checked-in production ingress excludes the route. | Implement and verify authenticated `GET /api/mobile/v1/me/wallet` using the retail member and Shopify credit providers. See the response contract below. |
| Unpaid basket | The production native host does not advertise basket support. The checked-in production ingress excludes shopping. The browser scanner resolved the helmet on phone and tablet viewports, which does not establish native handoff. | Implement and verify authenticated `POST /api/mobile/v1/shopping` on the approved retail service. Keep online checkout disabled. Confirm cashier import and stale or already imported basket handling at both registers. |

### Backend interface for the release branch

These are **new client requirements**. The deployed backend does not implement the full contract. Client changes and configuration flags alone cannot complete this release.

1. The production client sends `X-Northside-Native-Retail: 1` on `GET /api/mobile/v1/info`. Return the extended `mobileInfoSchema` only to supporting clients. Keep the old strict shape for previous versions, vary caches by that header or use no-store, and never rely on this header for authorization. `nativeWalletEnabled` and `nativeBasketEnabled` must reflect real end-to-end availability. Missing values disable the feature. Only enable them after the routes are implemented and approved.
2. Follow [the retail Wallet schema](../../packages/customer-contracts/src/mvp.ts) for the new authenticated response. Return the contract version, kind `retail-wallet`, customer UUID from the verified session, UTC observation time with milliseconds, and separate `cash` and `level` projections. Cash is USD cents and up to 30 sanitized activity entries. A pending level stays null and must never zero out valid credit. Display annual points, verified tier, floor, next tier if applicable and optional reset or limited-history details. Never convert points into money. Verify accepted terms and ownership on the server, keep credentials server-side, and use no-store. The client rejects mismatched members and stale data.
3. Use [the shopping actions and response](../../packages/customer-contracts/src/shopping.ts) with the member bearer session and an opaque shopping handle. Support start, read, add, set, ready and cancel. Validate the approved variant, current price, quantity, customer, store and version server-side. Return a non-sample unpaid cart and expiring one-time handoff. Preserve durable cashier claims, distinguish an imported basket from a paid order, and never process payment from a scan. Only the retail register completes the sale. Avoid sending a customer URL, a Shopify secret or a customer identity in the barcode.
4. The backend owner must review production routing in [native-api-ingress.ts](../../apps/customer/lib/native-api-ingress.ts) and the mobile HTTP and shopping handlers together. In the current repository even a fully configured production account denies both member routes. Do not widen the allowlist alone or turn on internal QA services. The client uses the canonical HTTPS API with the app return `northside-collectibles://auth/return`. No live gate, provider configuration or production deployment was changed.
5. The events endpoint returned 401 and releases returned 503. The Home screen now avoids displaying an unavailable release feed and offers the verified public events calendar when the feed fails. Fix those feeds before advertising live events or release notifications.

## Reproduce the low-cost checks

Run from an isolated checkout with the latest reviewed source. Do not overwrite an active Mac workspace.

```sh
cd apps/mobile
pnpm install --frozen-lockfile --ignore-scripts
pnpm run release:check
```

This checks SDK dependencies, Expo Doctor, TypeScript, the camera extension, the test suite, both store profiles and the live service contract. It stops on failure. The last step performs public reads and starts a short-lived anonymous sign-in intent. It never completes authentication, writes a basket or launches an EAS job. For a backend-only correction, repeat just `pnpm run check:store:live` first. The older `check:catalog:live` and `check:scan:live` commands target a fixed preview Shopify selection and failed in this environment. They do not measure the deployed mobile API.

## Validation record

- Mobile tests passed 540/540 across 35 suites. Tests include configuration isolation, native login routing, owner and terms checks, balance expiry, pending points, exact variant lookup, logout and authenticated basket handling. Simulated services cannot certify production.
- Expo Doctor passed 20/20. Dependency compatibility, mobile type checking and both platform config checks passed. Camera tests passed 10 with one Swift syntax check skipped on Linux. Both isolated Expo prebuilds and both production-profile JavaScript exports completed. No signed binary was created.
- Mobile production dependency audit went from two critical and four high findings to zero critical or high. Eight moderate advisories remain in glob, minimatch and css-what. Assess SDK-compatible upgrades and runtime exposure before signing. No major-version overrides were forced for these packages.
- Independent loyalty and gateway checks passed 61/61. Root type checking and application builds passed. Lint completed with three warnings after limiting the CommonJS import exception to recovery scripts. The root Vitest suite passed 312/315 with three macOS-only worker failures. The separate customer run passed 21 script checks and 527/528 second-stage tests on Linux. One suite assumes `/private/tmp`. All 27 cases in that suite passed in an isolated copy with only the temporary directory made portable. Run the unchanged full root suite on macOS for a clean result.
- No private console, signing identity, live customer account, physical camera, POS transaction, account deletion or production credit redemption was verified. The web installation and public policy pages loaded. The web deletion screen only linked to instructions in the signed-out state.

## Before spending build credits

1. Compare unpushed source and address the service requirements above. Preserve copies of known working code and reconcile changes on this branch. Obtain a passing live check and authenticated service evidence. Confirm Play production access, developer verification, app registration, Android upload key ownership, current EAS profiles and the Apple team. Confirm any required closed test in Play Console.
2. On the Mac run the full repository suite, `pnpm run release:check` in the independent mobile directory and the Swift syntax test there. Inspect `npx eas-cli@27.4.1 build:list --limit 10` and the store histories. Increment numbers if necessary. Confirm the release uses the production identity and no QA host. Stop if any required service is missing.
3. Once ready, generate **one** signed store candidate per platform. Test those same artifacts via TestFlight and Play internal testing. Retest on physical iPhone and Android before promotion. Do not pay for duplicate builds for metadata-only changes.
4. Test the following on both phones. Use a disposable member and an authorized test transaction only. Verify no second account sees the first member's data or basket, including after app restart. Test fresh and returning login, cancelled login, background resume, logout, terms update, in-app deletion, denied camera permission, manual entry, duplicate codes, glare, competing shelf hardware barcodes, offline recovery and price changes. Test expiration and duplicate POS imports. Compare prices with Shopify. Confirm one point per eligible discounted retail dollar, returns, exclusions, separate Retail and Lounge carts, Retail-only credit and accurate post-purchase balances.
5. Prepare reusable restricted reviewer access without requiring staff to forward a code. Provide a barcode and a sample slab QR and a register demonstration. Verified public examples on December 16 were helmet `793397728021` at $399.95, UPC `746134151026` at $219.95 and `https://northsidecollectibles.com/pages/slab-scan#69301056700785`. Check current product availability again. Do not disclose real member information or give reviewers spendable credit.
6. Reconcile Apple App Privacy and Play Data Safety with identifiers, purchases, loyalty, submitted codes, device diagnostics, Google ML Kit and every SDK in the signed archive. Verify the [privacy policy](https://northsidecollectibles.com/policies/privacy-policy), [deletion page](https://northsidecollectibles.com/pages/delete-account) and actual in-app deletion agree. Check age ratings, export compliance, Apple account-login rules, Android 16 KB native library support and target API 36. Review any paid chance-based breaks separately. Use physical merchandise payment rules only for real physical goods or services.
7. Submit only the exact tested candidates with accurate screenshots. Hold public release until both listings and customer downloads are verified. Keep the existing printed QR destination unchanged.

[Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/) · [Apple upload requirements](https://developer.apple.com/news/upcoming-requirements/) · [Google target SDK](https://support.google.com/googleplay/android-developer/answer/11926878) · [Google testing eligibility](https://support.google.com/googleplay/android-developer/answer/14151465) · [Google deletion policy](https://support.google.com/googleplay/android-developer/answer/13327111)
