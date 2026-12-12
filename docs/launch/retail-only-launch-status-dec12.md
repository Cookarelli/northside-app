# Retail-only Northside loyalty — December 12, 2026

## Approved launch policy

- Earn one point per dollar of eligible Retail merchandise after discounts.
- All Lounge food and all beverages are excluded. Gift cards, services and unknown product categories are excluded from earning.
- Product metadata determines eligibility; a food item does not become eligible because it was rung up at Retail.
- Northside Cash is Shopify store credit. Apply the maximum available amount up to the Retail purchase total; any remaining credit stays in the account and any unpaid purchase balance uses another tender.
- Keep food/drink transactions separate. Retail Store credit ON and Lounge Store credit OFF are device settings Steve will complete at the store.
- Attach the customer's correct Shopify profile before payment. An anonymous sale cannot earn points for a member.

## Live release and evidence

The first customer-facing release is `dpl_4StBj4LncZWchtCtk2mDfXTEmTBj`, at the unchanged public Wallet URL:

https://northside-guest-pwa-preview.vercel.app/wallet

Its current common bundle SHA1 is `a0cd38b507803da4a9142da53540b4a4cca7fff6`. Independent public HTTP, asset hashing and browser checks verified all three new policy strings and preservation of the prior Google sign-in/idle-refresh code.

The final backend artifact is SHA1 `b4b4d5c573a4030f2d83ea4728cae97d4ab8107c`. The production request preserves 15 original source hashes, replaces only the build script, and adds eight Retail policy/integration/test/preflight files. Its build removes test and release helpers; the Retail runtime contains only policy, provider-read and reconciliation modules.

Final Production backend: `dpl_97PyExnmfZZT9tq9YQhqMzFKmckt`, READY. Its authenticated health check returned HTTP 200, `retailLoyaltyRelease=2026-12-12-retail-v1`, `retailEarningConfigured=true`, `retailEarningSync=account-refresh`, and `googleSignInConfigured=true`.

Final Production PWA: `dpl_CzaL5zyr8jS2bEEU2r52rssWoioj`, READY and assigned to the unchanged public alias. It was rebuilt from the identical reviewed frontend request after advancing its plain API-origin setting to `https://northside-customer-pilot-j2wy03lhd-northside-collectibles.vercel.app`. Protected bridge credentials and all other settings were preserved.

Final authenticated Wallet verification PASSED at 02:44 CST on December 12. The existing session showed Rookie with zero points, the 1,000-point Vet target, profile/Cash/activity, and the Retail-only copy. Displayed Cash/activity matched the prior observations; no login or financial action was performed. The completed screen was observed 7,438 ms after reload began (observation elapsed time, not a network-only benchmark). A deployment-scoped runtime log search after that reload found no matching Retail pending diagnostics. See `retail-backend-wallet-live-verification-dec12.md` for the independent UI evidence and the retained initial-failure history.

## Earning implementation

Opening or refreshing an authenticated member's Account/Wallet reconciles that customer's Shopify orders. Current accepted terms and the existing verified customer mapping precede all earning work. The policy begins at `2026-12-12T08:00:00Z`; enrollment also gates earning. Existing customer records, sessions, Cash balances, transaction histories and the legacy loyalty ledger are preserved.

The calculation uses Shopify Admin 2026-10 `priceAfterAllDiscountsBeforeTaxesSet` as the current full-line subtotal, once per eligible line. Taxes and shipping earn no points. Cancelled, unpaid and fully refunded orders contribute zero. Normal partial line refunds reduce the current eligible amount; ambiguous or unallocated refunds produce pending/null instead of retaining an old positive amount as verified.

Order discovery includes refund and cancellation states. Provider pagination and versions are checked. Commerce and loyalty transactions retain separate restricted database roles, cumulative idempotent projections, ownership checks and monotonic provider timestamps. Failed half-writes are recoverable on a later read.

Cash/profile reads run first. Optional reconciliation receives at most six seconds, including lazy Shopify authentication, and is shortened or skipped when the existing account request is slow. Optional enrollment/tier SQL uses a one-second timeout in a read-only savepoint that is rolled back and released to restore the original timeout. Incomplete work produces a pending level while preserving the native Cash read path.

This is account-refresh reconciliation, not an autonomous webhook or scheduled worker. A busy account may need another refresh when the bounded work allowance is reached. No credit issuance, redemption, checkout or inventory mutation was performed by the verification scripts.

## Configuration correction

Production was missing `COMMERCE_DATABASE_URL`. The existing sensitive connection was restricted to Preview branch `integration/supervised-store`. Ordinary Vercel retrieval did not reveal its value, and no attempt was made to recover it through logs or weaken its type.

Steve explicitly approved moving that existing setting to Production, accepting that future builds of the old preview branch will need their commerce connection configured again. The same variable ID, protected value and sensitive type were preserved; only target and branch metadata changed. Original metadata is `id=5HxHhUkDmT3Oyzv8`, `target=[preview]`, `gitBranch=integration/supervised-store`; final metadata is `target=[production]`, `gitBranch=null`.

Read-only inspections before and after the move confirmed the pinned Supabase project, actual `northside_commerce` role, non-superuser/non-bypass-RLS status, TLS verification, tenant RLS and the required order-mirror privileges. No database grants, passwords, roles or security policies changed. Diagnostics deliberately exited with build failure so they could not replace the live app.

Live verification initially preserved Cash/profile but returned a pending level. A private probe through the exact original runtime identified `unsafe_database_transport`: the protected loyalty connection contained surrounding whitespace. The corrected runtime normalizes only that whitespace for the verified production loyalty project/role, then invokes the unchanged strict parser. Encoded credential bytes, TLS, all other roles, runtime role checks, grants and RLS remain unchanged. The protected secret was not read out, rewritten or logged. Independent operator review approved this bounded formatting fix. The final build successfully executed both scoped production reads through the exact patched runtime before it became deployable.

The PWA's Production `NORTHSIDE_PWA_API_ORIGIN` is a plain deployment URL, not the stable backend alias. It must be advanced to the new verified backend and the PWA redeployed for the existing public app link to use the new earning code. The project protection bypass and all authentication secrets remain unchanged.

## Verification completed before deployment

- 69 existing loyalty/authorization/tier/SQL checks.
- 28 existing Google authentication tests.
- 49 new account integration, failure/deadline and connection-format checks.
- 46 Retail policy/provider/reconciliation tests, including real local PGlite SQL with restricted roles and the relevant foreign key. The 29 pure policy/provider cases are included in that total and are also rerun during deployment builds.
- 8 frontend copy, reconstruction and release-preservation tests.
- 10 read-only provider diagnostic boundary/privacy tests.
- Independent review of financial calculations, identity boundaries, recovery, deadlines, source preservation and build cleanup.

The production app's actual Shopify credentials were tested by a private, read-only diagnostic. Expected shop/app identity, order/product/customer permissions and all three store-credit permissions were verified. Two recent real Retail orders were fetched with the required line and transaction fields. Both lacked an attached customer and correctly received no member award. No customer IDs, order IDs, amounts or credentials were emitted into diagnostic evidence.

## Register and longer-term limits

Native Shopify Store credit is the launch redemption path. A separately branded Northside Cash Smart Grid tile and a custom scan-to-attach Wallet QR extension are not installed by this release. Customer lookup plus Shopify's Store credit payment option is the usable register process.

Native store credit has no verified automatic per-product restriction in this setup. Separate Retail/Lounge carts and per-device tender settings enforce the launch operating rule. Do not use Store credit on a mixed Retail/food/drink cart. The current 87 active classified Lounge products are absent from Online Store, Northside Headless and Shop publications. Retained Microsoft Copilot publication records exist; actual external availability was not verified. No product publication was changed.

The app currently lacks `read_all_orders`. New launch purchases are covered by the current order-access window. The integration returns pending rather than claiming a complete annual history when its required discovery range exceeds Shopify's 60-day order-access window. Older-created orders first paid recently can also fall outside that access. Broader historical-order permission remains necessary before claiming complete long-term annual history.

A real Retail redemption, the resulting live Cash debit, and the two physical POS settings remain an on-site acceptance check. No successful register purchase/redemption is claimed from unit tests, API read probes or a browser page view.
