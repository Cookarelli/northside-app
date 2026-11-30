## November 30, 2026 — Hosted counter QA and iPhone Build 23

Preview `dpl_JE3En3nEnhcYzq55CcYPwc7Y6YMp` at `ee12f79` serves the existing
native QA alias and protected web QA alias. The approved window ends December 1
at 3:05 p.m. Central. The deployment uses the existing branch-scoped QA database
credentials and restricted roles. Both fixture barcode formats, the Shopify
sign-in redirect and callback configuration, protected staff page, and guest
cart and Wallet denials passed over hosted HTTPS. Live earning remains off.

Internal iOS 0.1.0 (23) is available via the verified Expo build. The hosted
cashier records isolated QA fixture sales. Signed-in on-device cart and Wallet
checks and the physical Shopify POS sale and refund remain pending. The previous
native and web Preview deployments are `dpl_9xwGQx3rDNwexLnZzCrkHd2Z4itx` and
`dpl_55gSjak86eqwsJBva5AVgBsvYhyJ`, respectively.
[Expo Build 23](https://expo.dev/accounts/northside-collectibles/projects/northside-customer/builds/0611bb44-e6a1-40ad-9818-daf8e7dbf36f)

## November 24, 2026 — Local staff account-deletion queue

The isolated candidate based on mobile API source `9cb2583` adds an owner/admin
queue for customer deletion requests and staff evidence for starting review and
recording completion. Tenant and permission checks are enforced in the route,
service and database. Staff actor and timestamp are database-assigned, and
completed evidence cannot be modified through the queue. The queue requires
private fulfillment and customer-confirmation references and sends no mail.
See [staff account deletion](STAFF-ACCOUNT-DELETION.md) for operator verification
and release dependencies. The migration was tested locally and was not applied
to a hosted database.

## November 11, 2026 — Native Scan/Shopify Cart staging verified

The user authorized the reviewed API-only staging setup. READY Preview
`dpl_4bCXDmiAqkGQtUnspuu5WebX3vNp` serves the dedicated native API alias. Only that
alias is exempted from Vercel protection; project SSO remains all-deployments and
production `dpl_GeU8U7LfUy5t8jx2SynG5WkgjyZQ` is unchanged. Host routing blocks
website/checkout/staff/auth/assets. Protected and anonymous live six-scan and
Shopify Cart add/change/read/remove checks pass; test carts were left empty.
Server-only Retail Floor authorization and hosted strict Postgres persistence
accepted the live flow. No new credentials, scope/role grants, order, reservation,
inventory deduction, charge, theme, product or production change was made.

Native Scan/Cart retains the five bottom tabs and branding. It uses exact indexed
barcode/SKU/product QR matches, encrypted server cart keys, opaque SecureStore
handles, canonical totals and durable uncertain-write fencing. Checkout/POS is
disabled. Native/shared checkpoint `ef946a735cc8f022279a410d3b050494d91017d7`
preserves unrelated backend work. Internal iOS 0.1.0(3), build
`f5d9757d-2d7c-4a62-a24c-e40ae5fec0cf`, FINISHED with existing signing. Downloaded
IPA confirms team/bundle/build/API configuration and registered iPhone eligibility.
Actual native API/controller live restoration also passes with an in-memory handle
adapter. Physical camera/SecureStore acceptance remains unverified.

Checks: native257/shared152 pass; focused server121 pass with the pre-existing
obsolete checkout expectation failure; ingress4 pass; all TypeScript and affected
lint, isolated customer build/HTTP guard and iOS export pass. See root
`docs/qa/NORTHSIDE-SCAN-CART-2026-11-11.md` for full evidence and phone checklist.

## November 10, 2026 — Six verified basketball products and protected web purchasing

The user's seven-product live-sales exception was applied to six exact existing
Shopify variants. Optic UPC 746134157646 remains held: neither existing Optic
candidate has that barcode. No duplicate, unrelated catalog change, baseball
change, theme publication or native release was made. Keep the six matched
products live and preserve legitimate sales; do not rerun the absolute quantity
corrections. Shopify readback, product links and the seven-row readiness/ESL
manifest are in the active task's outputs/BASKETBALL_2026-11-10 deliverables.

Customer web purchasing uses a frozen six-variant allowlist, approved server
prices and fresh whole-cart checks. General public purchase/reward/store gates
remain disabled. Existing ownership, buyer identity and server-only provider
credentials are preserved. The user explicitly approved the branch-specific
Preview selector SHOPIFY_TRUSTED_BUYER_IP_HEADER=x-vercel-forwarded-for. Production,
all-deployment SSO and native settings remain unchanged. Final deployment and
source-hash evidence are recorded with the task output; no Git commit or push.

The six products were found through Shopify public search and the real web app
catalog. Both one-each carts have a $529.70 merchandise subtotal, support quantity
changes and reach unpaid Shopify checkout. No order, charge, physical scanner
test or refund was performed. Retail Floor can fulfill/ship online orders but
has no configured local pickup. The public custom domain remains Square Online;
its separate catalog is not established as synchronized with Shopify. Native
iPhone access and physical POS hardware/payment checks remain pending.

Independent focused checks: 43 tests, customer TypeScript, changed-file ESLint
and isolated production Webpack build pass. A narrow cart label fix keeps visible
Quantity/Remove labels short and product-specific accessible names intact.
The mobile web shop was checked at 390x844 with all six images loaded and no
horizontal overflow. This is browser acceptance, not native-device acceptance.

Shop/Fanatics parent publication was removed in normal Admin for the five affected
products. Automatic default-variant records remain unchanged. Two hidden parent
assignments remain unresolved: Microsoft Copilot on six and generic Headless on
five; neither was exposed by the supported Admin per-product controls inspected.
Required Online Store, POS and named Northside Headless publication remain intact.
Service terms and the proposed 105% total hammer-price offer remain pending.

## November 10, 2026 — Monday website and native presentation verification

Continued the November 9 baseline within the existing dirty checkout. Four native
presentation files now show the confirmed Forest Hills address while disconnected,
accurate Wallet/service-request unavailable states, and shared storefront text,
controls and input styling. The web safe-return allowlist adds only the existing
`/services/request` and `/my-cards/requests` routes; hostile host/query/fragment/
traversal variants remain rejected. No persistence/auth policy or provider setup
was broadened. App changes remain local; no Vercel deployment or signed build.

Independent checks pass: 28 native focused tests, 4 additional selected Home/Wallet
tests, 35 customer privacy/request/tracking tests, TypeScript and changed-file
ESLint. Customer isolated Webpack production build and native web export pass.
Phone 390x844 and tablet 1024x1366 app navigation/widths were inspected. These
are browser/native-component checks, not physical-device acceptance.

Shopify presentation changes were uploaded only to unpublished theme 209248715121
and inspected at desktop 1440x1000 and phone 390x844. White content and blue accents
preserve the existing hero/branding/dark footer. Services link to real Shopify
inquiries and the existing protected card-status portal; inactive request previews
and unconfirmed hours were removed. Native policy links replace an unreliable
popover. Theme Check: 0 errors, 6 existing warnings. Catalog readback remains
0 ACTIVE / 484 DRAFT / 2257 ARCHIVED; no catalog writes or publication.

Full evidence, exact changed files, limitations and Prompt 3 gaps are in the
current task's `outputs/MONDAY_2026-11-09/WEBSITE_AND_UI.txt`. Guest/native transport,
approved terms (including pending 105% TOTAL hammer excluding buyer premium),
receiving details and signed-device acceptance remain gated. No real message,
payment, service submission or notification was sent.

## November 6, 2026 — Staff workspace design lift (local verification)

The user requested clearer staff home and submission pages after confirming the
SAMPLE inquiry is Review with its owner assigned. Reused Northside navy/blue,
scoped CSS modules, visible focus and 48px primary controls. Staff home now leads
with Requests & follow-up, separate received-card desks and readable workspace
cards. Shared inquiry/service forms use numbered sections, explicit next steps,
stored references and the unchanged applicable terms/retry flow. Staff sign-in
uses the same design without changing authentication. Queue adds reference/name/
email search, friendly state/owner labels, clear filters and readable assignment
controls. Server-projected can_edit hides writer controls for read-only staff;
existing backend authorization is unchanged. Inactive owners remain explicit
until reassigned; confirmed saves refresh form defaults by request version.

Validation: customer TypeScript and ESLint pass; existing 393 TypeScript +19
script tests pass, plus the added queue role regression passes (8/8 affected
request tests). Isolated production Webpack build passes. Independent source
review completed two cycles; contrast/role/owner findings corrected. Browser
layout and functional QA are recorded in the task's Friday staff design report.
No schema, migrations, theme, products, checkout, rates, staff memberships,
credentials, notification delivery or production settings changed. Hosted design
availability and physical-device verification must be read from that report;
local checks alone do not establish deployment or iPhone results.

## November 6, 2026 — Friday Prompt 4 service requests

The shared v1 pre-receipt request layer now serves the customer web app, prepared Shopify transport, native iOS/Android client and staff request queue. Inquiries, submitted requests and received physical cards remain distinct. The implementation reuses existing intake, card photos, revision-bound grading quotes/approvals, provider batches, custody and My Cards. Guest claims require a hashed private capability, verified account and independent staff review. Staff may record inquiries; collectors must accept service terms through their own form. Assignment, dated follow-up/history, immutable one-time conversion and a retriable redacted test-only outbox are implemented.

Reviewed migration `20261106183817_service_requests_v1.sql` (SHA256 `73217d268b631bb157aa52576a120d18a027f017f57801fc40690eae9a5b8558`) was applied alone to the owner-designated nonproduction project `nrsuosydvjqovrevmych`, after all16 predecessor hashes matched. Hosted verification:17 ledger rows,12 new RLS tables,0 PUBLIC execution grants,0 service requests,0 approved terms,0 active offers, SGC unconfirmed, private bucket still private, previous2 grading intakes/1 consignment item preserved. The dashboard cannot SET ROLE northside_runtime (42501); no permissions were broadened. Authenticated hosted flow, public approved transport and physical device acceptance remain pending.

New request-origin consignment items have individual acceptance/decline/list/sale states and cannot fall back to historical net while their agreement is pending. Confirmed offers require explicit eligibility, verified hammer sale, immutable accepted terms/rate/hammer/payout snapshots and recorded payment evidence. The proposed105% TOTAL of hammer, excluding buyer premium, remains internal pending_confirmation; May102% inactive. Historical settlements retain their original basis. No Spring Special price, provider timeline, result, payout or mail-in ZIP/date was invented.

Verification:393 customer tests and19 script checks;194 prior native tests plus19 new actual-screen/API/controller regressions;263 root tests covered (one loopback sandbox failure resolved by its8-test worker-file rerun);6 pilot checks recorded separately. Independent request/contract17 checks and6 overlapping PostgreSQL18.4 transactions passed. Affected TypeScript, local production customer/control builds, iOS/Android/web exports and phone390x844/tablet1024x1366 customer privacy checks passed. See Friday service-flow deliverables for exact final deployment, validation limitations and evidence; local exports are not signed/installed device builds.

Public operation remains gated by approved full terms, provider/service details, approved reachable public API origin/transport and real account/device acceptance. Pre-receipt file attachments were not added; existing private card photographs remain available after staff intake. Theme209248715121 remains unpublished with checkout disabled and request API URL unset. All products remain DRAFT. No production deployment, catalog activation or real customer notification is authorized by this work.

## November 6, 2026 — Friday POS rehearsal; catalog remains DRAFT

Friday Prompt 2 reused the existing scanner, encrypted shopping list, explicit
Add, quantity edits and unpaid staff handoff. Existing dirty branch, index,
tracking/intake/My Cards work, theme and deployment were preserved. This run
made local fixes only; READY Preview `dpl_3DziMZ4synTPFAGbKtJnBr2V5NMW` has
not received them.

Fixed quantity drafts surviving a successful Reload after a rejected/unsaved
edit. A revision sync restores the canonical quantity without remounting the
input. Independent regressions reproduce two failures before and pass all
three after. Browser SAMPLE journeys verified explicit Add, quantity changes,
removal, rejected-stock recovery, unpaid/frozen handoff, authenticated staff
inspection and canceled-reference rejection at phone/tablet browser widths.
This does not establish physical iPhone/iPad/Victa or keyboard-focus retention.

Fixed shopping-mode web camera/saved-image UPC handling: pinned ZXing can
return a UPC-A as `EAN13` with a leading zero. Shared native candidate logic
checks checksum-valid aliases against every present registry/Storefront proof,
rejects conflicting identities or failed exact proofs, and returns the canonical
code for Add and subsequent revalidation. Manual/Code128 matching stays exact;
non-shopping scanner behavior is unchanged. Independent review accepted both
fixes. Seven real-PGlite/synthetic-Storefront regressions pass; focused existing
server tests 53/53 pass. Three actual-scanner component checks (mocked decoder/HTTP)
also pass: EAN13 canonical Add, exact manual text and exact Code128. The quantity
regressions 3/3, native shopping 22/22,
selected native scanner 19 (20 unrelated cases not selected), and mocked POS
bridge 3/3 passed. These are focused checks, not a rerun of the historical 868.
Current customer TypeScript, lint of nine edited source files, isolated Next
production build and 135-client-artifact secret/config scan pass. The build copy
contains no private env and blocks provider fetches. Three previously recorded
native/config lint errors remain outside this change.

Read-only Shopify verification: store `9i3hnb-jw.myshopify.com`, 0 ACTIVE /
2,707 DRAFT (EXACT). Candidate product `15993266209137`, variant
`64522036511089`, SKU/barcode `887521156221`, stored USD 5.95, taxable and
tracked, Retail Floor `121087263089`: available/on-hand 20, committed 0.
No product/channel/price/stock/payment writes occurred. No real catalog record
was copied into the public registry. Price approval, physical recount, actual
POS tax/profile/location and device versions remain unverified.

User reports two Verifone Victa Mobile QR/payment devices and 10.1-inch iPads.
Shopify documentation permits built-in scanning in mobile selling mode;
docked countertop payment mode disables the built-in scanner. Pairing and
actual hardware results remain NOT TESTED. Saved-image browser file selection
was blocked by the Chrome extension's file-URL access setting; offline pixels
and actual decoder/parser checks pass independently.

Current handoff `northside-handoff:v1:<opaque token>` supports authorized
unpaid-summary inspection only. Existing POS bridge is an uninstalled mock
prototype using an older URL protocol. Installed extension identity/config,
authenticated claim/ack/location binding and order correlation are missing;
automatic POS import and physical sale/receipt/stock/refund acceptance remain
BLOCKED. No production release, migration, app installation or real charge.

Report and physical checklist: Friday task `outputs/FRIDAY_POS_REPORT.txt`.
The report includes the exact unapplied one-product/POS-channel proposal;
Steve's DRAFT hold remains in force. Next Friday Prompt 3 starts from the
preserved unpublished theme `209248715121`, corrects the Forest Hills address,
and verifies mobile/desktop links and honest service-request states.

## November 5, 2026 — Hosted card tracking; acceptance remains HOLD

The existing customer application is now deployed to the verified nonproduction
Vercel project `northside-customer-pilot` (`prj_ew70zOV4frVoFmU5nfljsNDoxHbZ`,
team `team_iPL9ti94DMgRhfyzvbgjzZdG`). Deployment
`dpl_3DziMZ4synTPFAGbKtJnBr2V5NMW` is READY. The existing protected staging
alias now resolves to that deployment:
https://northside-customer-pilot-git-in-a7ee5f-steves-projects-e37a4ef4.vercel.app
The previous immutable Preview is preserved; no production promotion occurred.

The uploaded source is the preserved dirty `codex/card-tracking-20261105` work at
base `9f74e7c725fc9a0d85482afb91c73e6627979521`, not a claim that these changes
were committed. The reviewed 330-file upload aggregate is
`a6b5266bbd1fcbf7547f5e429e946b67a5d2c52cfb42aaface622800d2e07468`.
The Preview branch name `integration/supervised-store` selected existing
branch-scoped environment settings. All application, scanner, catalog, native
Expo/EAS and dependency source was retained. This entry is the only subsequent
repository edit. The hosted Next build compiled and passed TypeScript. The
prior 868 passing application tests were not rerun; 16 focused operator-helper
mock tests were run separately. Three existing native/config lint errors remain
(two Metro require imports and one auth-test any); they did not block this
customer staging build and a clean native lint gate is still not claimed.

The owner explicitly confirmed Supabase `nrsuosydvjqovrevmych` is nonproduction
and existing records are test data. Actual Preview checks verified its API/DB
mapping, TLS-authorized restricted runtime/auth SQL roles and private
`northside-private` Storage bucket. Only the reviewed additive
`20261105185734_customer_service_terms_tracking.sql` was applied through the
authenticated official owner SQL Editor; its SHA and all 15 prior ledger hashes
match, ledger count16, with 9/9 metadata/security checks passing. Existing
records were preserved. Public Supabase signup was disabled by a separately
reviewed operator action; UI reload and the actual Auth settings API confirm
signup disabled/email enabled. Existing staff memberships remain unchanged.
The local owner connection still returns28P01; no password was reset or owner
credential installed in runtime. Three other pending commerce/native/privacy
migrations were deliberately not applied. Dashboard backup was observed about
11–12h old; restoration was not tested.

Actual hosted verification: existing owner staff sign-in; verified approved
Shopify customer A login and exact My Cards return; one new explicit SAMPLE
grading card; front/back images confirmed in private Storage and loaded by its
customer; manual On hold update, entered SAMPLE drop-off date, distinct per-card reference,
customer-visible note and dated history persisted across reload and the direct
owner API. Private intake/update reasons were absent. Customer staff-directory
access, staff actor-query customer impersonation and post-logout card access
returned error-only denials. Seven anonymous HTTP API checks passed, including
actor/fixture/native boundaries and foreign-Origin rejection with private
no-store headers. Two staff HTTP200 client shells were not counted as auth
passes. Authenticated API status/headers were not captured by browser navigation.

A separate SAMPLE consignment A intake and private attachment were saved;
amounts remain NULL/unknown, shared reference is explicitly SAMPLE, no listing,
provider request, sale or settlement occurred. Staff image retrieval passed;
customer consignment visibility/isolation remains untested. Existing grading
approval/dispatch gates were preserved; no exam/quote was published to force a
shared batch. Existing in-app/audit infrastructure is retained; external
notification delivery remains disabled and NOT TESTED.

The user deferred Joey to tomorrow. His completed customer sign-in, distinct
A/B identities, cross-customer record/photo denial and two-customer shared-order
case are NOT TESTED. Do not count customer A success or old local/pilot results
as those checks. No approved service terms or acceptance receipts exist; Brody
and Nick must supply exact approved forms/text/service/version/approval evidence,
status responsibilities, identifier definitions, retention and notification
consent policy. Do not invent terms or seed sample text as business policy.

Signed connected iPhone builds remain HOLD. Reuse
`@northside-collectibles/northside-customer`, project
`ecfde92e-a01e-4158-b0ce-13908afa39ab`, and the approved iOS preview bundle/scheme.
Confirm active Apple company signing access, register both iPhones, review/apply
native session/privacy prerequisites and an approved native-reachable staging
API/callback configuration, then prepare the connected internal profile. The
current interface-only iOS preview rejects an API origin; protected Vercel SSO
cannot be replaced by a bypass secret embedded in the client. No EAS build,
registration, signing or physical-device test occurred in this task.

Theme209248715121, Shopify Draft products, the three inventory pools, disabled
live checkout, scanner/unpaid counter handoff and Northside HQ remain preserved.
No production activation, real payment/funds or commerce-provider write or Northside Cash
work occurred. Detailed hosted evidence and review links are in the task outputs
`HOSTED_CARD_TRACKING_REPORT_20261105.txt` and
`HOSTED_CARD_TRACKING_QA_20261105.json`.

---

# November 5, 2026 — Manual customer card tracking

Extended the existing grading/consignment intake, customer portal, Shopify/staff sessions, owner/claim projections, private photo storage and notification records. Staff select an exact existing customer, record actual drop-off dates/per-card provider references, and persist manual statuses with dated customer history. Native Account now opens service-specific My Cards. Mixed-customer provider orders remain staff-only; internal notes, exam drafts and private reasons never enter customer DTOs. Private photo content is authorized on every request. Generic attachments retain 5 MiB support; existing exam photos retain their 4 MiB limit.

Added configurable immutable service terms with customer/service/version/server-date acceptance and no repeat for an unchanged version; no real terms or status policy is seeded. Existing selected-card/exam/quote approvals and physical dispatch/custody guards remain required. Exact web account returns and protected native cold-start destinations reuse the existing identity integration. Independent review fixed conflicting legacy API selectors, implicit customer selection, session-renewal boundaries and stale terms/UI effects.

868 unique application tests pass with zero failures/skips; four type checks, customer changed-source lint, web/iOS exports and customer build pass. Selected native/config lint has no new diagnostics and retains three independently proven baseline errors. Actual isolated local browser intake/photos/status/history/public-note/terms/other-customer denial passes, including responsive desktop Chrome 390/820 widths. Hosted Shopify login, hosted Storage/migration/concurrency, native devices/touch and actual notification delivery remain NOT TESTED. No external messages were sent.

No hosted deployment or migration: existing Vercel Preview was identified, but usable credentials and separation of its database/private Storage from production cannot be verified. Dedicated Supabase access and migration-owner credentials are missing. The theme portal origin remains blank pending a verified HTTPS staging portal and callbacks. All scanner/catalog/inventory/Expo/EAS and theme work is preserved; theme 209248715121 remains UNPUBLISHED and production checkout disabled. No real customer/provider/payment/stock/product activation occurred. Read docs/CARD_TRACKING_WORKFLOW.txt for exact source, additive migration, acceptance limits, staging dependency and required Brody/Nick inputs. Northside Cash is outside this task.

# November 5, 2026 — Prompt 3 catalog and guarded singles arrivals

The existing customer app/backend now supports the opt-in Singles New Arrivals catalog feed through explicit server-side collection mappings and the existing verified-arrival tag. Published+approved catalog+Singles membership is required; no single classification or date window is inferred. Optional tag-read permission is isolated to the new feed, preserving ordinary catalog/product/release/scanner queries. Repeated provider cursors fail closed even on nonempty pages. Native and Next product-image error states now recover safely without fabricated artwork.

Independent verification passed 822 unique app tests plus 30 Liquid cases, four TypeScript checks, changed-source lint, native web/iOS exports, customer Webpack build and client secret-identifier scans. Native broad lint has the identical seven baseline errors and one warning; Theme Check has zero errors and the same six baseline warnings. Synthetic test identities/providers and isolated local purchase tests were used; no real payment or inventory mutation.

Actual Shopify theme source is separate from this repository: Northside Horizon Oct 27 Preview209248715121, still UNPUBLISHED. Prompt2 was real source uploaded to that theme; its local gallery contains actual remote desktop captures. Prompt3's guarded native-card singles section was also uploaded to that draft and rendered in an existing desktop session. Three collection pickers remain blank; a verified Singles collection is missing. Fresh Admin metadata confirms the existing New Arrivals tag rule, alphabetical collection order and three distinct active inventory pools. App/backend changes remain local.

Scanner/counter/auth/checkout gates and existing dirty work were preserved. Mobile static/simulated checks do not establish actual mobile browser, touch, screen-reader or physical-device acceptance. The private-status portal-origin/deployment/login/owner-data work is explicitly carried into the customer-account task, separate from missing website/business content. Read docs/NATIVE_CATALOG_ARRIVALS.txt for exact configuration, source, evidence and remaining blockers. No production publication or activation.

# November 2, 2026 — Phase 5 visual QA/regression audit

Audit-only on isolated `codex/visual-qa-20261102`; no application, API, auth, inventory, payment, policy, worker or production behavior changed. Reviewed all 28 customer/gated route patterns through source, existing tests and representative local fixture/disconnected-production browser states. Main Home/shop/secondary screens substantially align with the supplied Horizon navy/blue/white/photo reference. Account/orders/notifications/install/signed-out, PWA chrome/offline and separate in-store surfaces retain legacy treatment. Confirmed additional findings: show read failures collapse to a false confirmed-empty message; photo dialog lacks an authored accessible name. Development React script-tag/LCP diagnostics are retained for investigation, without an inferred exposure or measured performance failure.

445/445 unit/service tests, root/customer typecheck/lint (one pre-existing root warning), all three webpack builds and 130-artifact client scan pass. Production release smoke fails: GET /shop/sample-baseball returns streamed200 instead of expected404. Body is not-found/noindex/private-no-store; tested sample product/identity markers are absent, so this is a status-contract defect, not demonstrated fixture/auth/payment exposure. Original first script was8pass/1fail/5notrun; all other11 scripts passed, and the five remaining original assertions passed independently. Thus137/138 original smoke assertions observed pass,1fails; original wrapper remains failed. Anonymous read-only29 and supplemental shopping gates4 pass. All315 checked application files and169 protected files were unchanged before this required STATUS note.

Browser:47 measured states, planned CSS widths320/390/412/820/1024/1440 (plus initial520), no observed horizontal overflow or unlabeled visible form fields flagged. Captured filter/back, sample unavailable variant/cart, unknown/sold-out/valid barcode, unpaid ready/cancel, wallet owner switch, consignment unknown values, grading owner denial/quote reflow, event/gated/utility/pilot states. Actual local preview outage and browser history returned generic offline content with no private records. No physical iOS/Android/camera/install/hosted provider result claimed. Sample lists were canceled; no external message or worker was sent/run. Temporary servers stopped. Outputs contain full feature classifications, screens, defects, exact tests, change manifest and release recommendation.

Recommendation: NO-GO for public/transactional release. Resolve the failed status contract, error/a11y/theme defects and required hosted/device/provider acceptance. Public purchases/earning/redemption/scans/aisles/pickup remain hard false. Real Shopify identity/catalog/inventory/payment/stock/fulfillment, approved loyalty economics, Storage/partner coverage and physical-device behavior remain blocked or unverified. Ready to Pay is an unpaid frozen list, with no stock reservation or automatic POS import. Only this audit record was added; no deployment, migration, provider write, production data change or activation occurred.

# November 2, 2026 — Phase 4 secondary-screen parity

Applied the shared navy/white/blue customer theme to rewards and Points history, consignment, grading entry/list/card/exam, breaks/saved reminders, and Northside shows. Existing workspaces, native forms, private files, quote/exam decisions, status workflows and real-data projection remain intact. Rookie/Vet/HOF/GOAT and all balances/rules are unchanged. The new customer-only shell scope excludes staff, Mission Control, Hobby Key, Home and Shop. A small reusable lounge feature on public breaks/shows uses the actual supplied bar photo and links to existing Home #lounge; no menu, hours, schedule or booking functionality was invented. Six viewport layouts add safe areas/navy browser chrome. No backend/API/auth/data/policy/worker behavior changed.

Independent source review and verification pass: 445/445 tests, including 142 focused grading/exam/consignment/loyalty/break/engagement cases; root/customer typecheck and lint (one pre-existing root warning); all three webpack builds; final client scan 130 artifacts. All 169 checked protected backend/API/package/worker files are unchanged. Initial sandbox listener failures passed unchanged with normal approval; stale generated dev route types were regenerated/archived without source/tsconfig changes, and baseline next-env restored. Exact attempts are retained.

Browser sample checks passed at 320/390/820/1440px without measured horizontal overflow: wallet owner switching/zero state, unknown/partial consignment amounts, grading exact-card/incomplete-quote/confirmation controls, saved break reminders and disabled purchase/watch states, show unconfirmed date/location, keyboard skip, actual lounge photo/destination, and staff style isolation. Before/after screenshots, consistency report, patch and logs are in the design audit chat outputs. Only isolated sample enrollment/reminder records were written. Real identity/balances/private Storage, photo-modal/camera/PWA/device and hosted provider acceptance remain pending; fresh browser fixtures had no saved grading photos. No deployment or activation.

The earlier Phase 3 screenshot/listener blocker is now resolved in the same local verification pass: before/after collection/product/cart/scanner/lookup/unpaid-handoff/register screenshots are captured; search/filter empty state, exact barcode/variant/SKU lookup, explicit add, excess-stock rejection, unpaid freeze/cancel/new reference and staff sign-in denial were browser checked. The full 445-test suite is green. The existing ready action still does not reserve stock or import to POS; those capabilities require separate backend review.

# October 30, 2026 — Phase 3 shopping/scanner UI

Implemented the existing collection/search/filter/detail/cart/scanner/result/unpaid register handoff presentation on isolated branch `codex/shopping-scanner-design-20261030`. Shopping reuses the Phase 2 navy chrome and tokens, white content, accessible blue actions, existing image/price/variant data, rounded cards, native controls and status/error states. Main destinations and query/cart/QR contracts are preserved. Scanner SKU metadata comes from the exact selected registered variant; customer manual entry remains barcode/approved link, not raw SKU search. No API/server/auth/policy/payment/inventory/reservation/worker logic changed. The existing ready action still revalidates and freezes an UNPAID list, without reserving stock or importing to POS. Real stock reservation requires separate review.

Independent source review passes after scoping a shopping selector that initially collided with Home. Root/customer typecheck and lint pass (one pre-existing root warning); Customer/Control/Webhooks webpack builds pass; client scan passes 124 artifacts. Tests: 443 pass, 2 sandbox listener EPERM failures, so the full suite is not green. Customer tests pass 17 script + 295 application cases. All 169 checked protected backend/API/package/worker files remain unchanged. Source checks do not establish browser or live-provider acceptance.

Before/after screenshots and browser checks are blocked: automatic approval review failed at model capacity before local preview start; no command ran and no bypass occurred. Assistance to start isolated sample previews was requested. Physical camera/PWA, real Shopify data/mappings/stock and register acceptance remain pending. Public commerce/scanning and workers remain disabled; no publication or production data change. Phase 3 implementation report, incremental patch, source manifest and exact verification logs are in the design audit chat outputs.

# October 30, 2026 — customer Home design parity

Implemented the Phase 2 Home UI on isolated branch `codex/home-design-parity-20261030`, preserving the October 29 pending customer scan/cart source. Home now has scoped navy navigation/header/footer, search and notifications links, the requested HOBBY LIVES HERE hero and lounge anchors, white category/product sections, existing break/show data, and an existing-endpoint wallet preview. Other feature presentation and navigation destinations are retained. Server/auth/cart/QR/policy/worker services are unchanged; no publication or feature activation occurred.

Storefront browse is reused for product images, prices and availability. Featured/release collection discovery follows existing opaque collection pagination with an eight-page bound; incomplete discovery is unavailable, never falsely empty. New releases are not inferred from alphabetical product order. Fixture products/wallets remain explicitly labeled and impossible as a live-data fallback. The wallet uses the existing private API with no-store and an abortable client read.

The user subsequently supplied IMG_2941.JPG, IMG_2942.JPG and Northside Collectibles Blue Neon Homepage.png. The real LED wall now supplies the hero and the real bar counter supplies the lounge. Mockup typography, blue HERE. emphasis, dark category/release cards and filled product actions are adapted for the existing app without copying sample prices or commerce-readiness claims. Two metadata-free 1920×1440 WebP photos total 209,630 bytes; category cutouts add 84,406 bytes. Hero preload, lounge lazy loading, mobile LED framing and protected text zones are implemented. No stock or generated scene was substituted.

Independent verification: 445 unique automated tests covered (full existing suite plus final five Home tests), root/customer typecheck and lint pass, Customer/Control/Webhooks webpack production builds pass, and the client configuration scan passes 122 artifacts. One pre-existing root lint warning remains. Initial sandbox listener failures and a render-clock lint failure were resolved and retained in logs. Final focused checks/builds followed pagination, safe-area, skip-link and supplied-photography refinements. Root/customer typecheck, customer lint and five Home tests passed after photo integration; the final mobile photo CSS also passed its own build/client scan.

Browser checks: no horizontal overflow at 320, 390, 768, 820, 1100 and 1440px; five mobile navigation targets measured 55px high; one H1. Search reaches the existing shop query, lounge anchor and scanner destination work, and keyboard skip focus lands on MAIN. Sample wallet values come from the existing sample API. Unconfigured live mode has no product cards/prices or sample wallet substitution and keeps scan links gated. Before/after screenshots and full evidence are saved in the Phase 2 audit chat outputs. These are desktop browser viewports, not physical-device/camera/PWA or live-provider acceptance.

# October 29, 2026 — safe commerce test preparation

Added separately configured, staff-authorized development-store checkout,
authenticated read-only inventory diagnostics, and a disabled private importer
with immutable delivery identity and canonical order reconciliation hardening.
Live purchases, pickup, POS, loyalty processing and the coding worker remain
disabled. The public webhook receiver remains metadata-only. No hosted migration
or provider write was performed.

Full local checks pass: 412 repository tests, lint/typecheck, three production
builds, twelve production rejection suites and client configuration scan;
dependency audits report zero advisories after compatible Next/Zod/Vite patches.
Current Headless access returns zero products. Actual development-store checkout,
live location/variant/barcode proof and hosted order processing require operator
configuration and acceptance. Read the [implementation report](../../../docs/launch-implementation-20261029.md)
before any physical commerce test or processor activation.

# October 20, 2026 — collector mobile design pass

My Cards now opens the existing owned grading gallery with a direct Consignment
link. The grading list/detail prioritize authenticated photographs, recorded
status and card identity; receipt, quote and revision history use keyboard-accessible
disclosures. Full descriptions and exact decision evidence remain available.
The product detail uses compact quantity controls and omits the single default
variant selector. Shopify price/availability, variant pagination, safe back links,
private image routes, logout protections and every operational gate are unchanged.
Northside artwork and color tokens are preserved. No real card/photo is embedded
in source or public assets; no schema, credentials or provider settings changed.

Independent review accepted the changes. All 397 existing tests, root/customer
typechecks, and lint passed (one pre-existing root warning). Customer, Control and
Webhooks production builds passed; the customer scan checked 28 browser artifacts
for server configuration names. No real credentials were supplied to local builds.
The customer build requires its own installed Next CLI, not the root peer instance.
Local browser inspection measured 390, 820 and 1280px without horizontal overflow
on the inspected gallery/detail states; Enter expanded the quote while preserving
unknown charges and the pending total. These are desktop browser measurements,
not physical-device acceptance. Protected hosted review and actual owner photo
inspection are recorded separately in the current root pilot report.

Purchases, collection, POS, commerce processors and real workers remain disabled.
Production publication and merging remain unauthorized.

# October 19, 2026 — bounded pilot acceptance

Added isolated webhook/order acceptance tests and a root Preview acceptance runner.
The initial live run against `2a93d57` passed ten application checks; unauthenticated
Shopify ingress was blocked by a 401 before the application verifier. No valid
event reached hosted persistence, no real worker ran and no purchase/collection/
POS gate changed. See [current acceptance evidence and exact limits](../../../docs/pilot-acceptance.md).

# Shopify pilot preparation — October 3, 2026

## October 17, 2026 — staff form Origin correction

The protected customer Preview completed real Shopify sign-in, persistent session
reload, customer denial from owner/admin tools, and sign-out with the other private
tab closed. The restricted Headless catalog/inventory query passed but returned no
products. Purchases, collection, POS and real workers remain disabled.

The real invited-staff sign-in form exposed `invalid_origin`: native POST navigation
under `no-referrer` sends `Origin: null`. Both staff forms now use a small client
component with fixed endpoints, CORS-mode fetch, same-origin credentials, no
referrer and rejected redirects. Their handlers opt into a minimal JSON success
only after all existing security checks. One-time confirmation URLs retain
`no-referrer`; no callback token is logged or sent to a redirect destination.
Pending submission blocks duplicate clicks, and errors remain generic without
automatic retries. Server Origin, membership and token validation are unchanged.

Independent review accepted the implementation. The actual browser test reproduced
the native null Origin, verified correct Origin plus absent Referer for both fixed
POSTs, and blocked a synthetic 307 without reaching its target. TypeScript, lint
(one existing warning), and 349 tests passed. Both builds and the client configuration scan passed. Hosted email confirmation and existing
private-object Storage authorization remain pending. See the current update in
root `docs/PILOT-REPORT.md`; historical configuration statements below are not
current deployment evidence.

The new production `/in-store` screen reports preparation status and links to the canonical shop; local rehearsal fixtures remain forbidden in production. The invited owner/admin-only `/staff/integrations/commerce-pilot` inspector reuses existing Shopify services for read-only app/scopes/plan, published variant/current-price/availability and sanitized webhook checks. It grants no new purchase, pickup or POS capability. The original live cart/session and durable order pipeline remain canonical.

Public Northside discovery was freshly verified (HTTP 200, expected issuer, RS256/S256; discovery now advertises2026-10). The implementation retains its tested2026-07 version. Credentialed provider checks remain pending. Typecheck, scoped lint and32 focused commerce/store/pilot tests pass. Full setup, proof limits, source references and exact activation blockers are in [the pilot guide](../../../docs/commerce-pilot.md). No provider write or live sale occurred.

# Northside status — September 17, 2026

## Pilot database TLS hardening — October 3, 2026

The five application SQL pools and owner bootstrap now share explicit PostgreSQL connection options. Remote connections verify certificates; unsafe or overriding URL query parameters fail closed without logging values. Plaintext requires exact loopback, an explicit development/test opt-in, and no Vercel marker. Owner setup validates transport before a provider request. No roles, grants, migrations, provider identity behavior, or activation flags changed.

On Node 24.19.0, eight focused driver/configuration and setup redaction tests pass, customer TypeScript checking passes, and changed-file ESLint passes. Tests exercise the installed pg driver's resolved options; they do not establish a hosted TLS connection. Full integrated release checks and independent review remain the coordinator's responsibility before pilot publication.

## Grading repository checkpoint — September 17, 2026

Steve authorized committing and pushing the completed grading work to `Cookarelli/northside-app` on `main`. This checkpoint includes private card photography, signed Northside Exam revisions/reports, the customer grading portal and approvals, staff custody/dispatch/returns/pickup, four additive migrations, recovery/concurrency tests and operating documentation. Earlier statements that these extensions were uncommitted describe their September 16 handoffs. Connected GitHub write access was verified again; no password reset is needed for this publication.

Before publication, type checking, lint and all **210 automated tests** passed again. The source credential scan found only a deliberately invalid credential-bearing URL in a rejection test; no live credential was found. Saved databases/photos, local evidence/logs, dependencies, build outputs and Supabase CLI temporary files remain excluded. The framework-generated development-only change to `next-env.d.ts` is not part of this checkpoint.

The fresh production build attempt was blocked by this session's local build-worker environment: the package runner could not bind its worker port, and direct Node retries failed to spawn the pooled worker. No application source or dependency was changed to bypass this. The most recent successful production build, 25 client artifact checks, twelve production HTTP suites, six real local PostgreSQL concurrency checks and browser/restart acceptance remain the September 16 evidence below; they are not claimed as fresh September 17 results. Publication logs are ignored under `work/grading-publication/`.

This is source publication, not a deployment or live integration activation. Hosted configuration/device acceptance and the dedicated design pass remain outstanding; the live Square website entry remains deferred.

## Digital grading final acceptance — September 16, 2026

**Implemented and verified locally; not deployed by this work and awaiting live configuration.** The consolidated [grading intake guide](grading-intake.md) now contains the staff procedure, customer flow, configuration, recovery steps and all fourteen requested acceptance checks with evidence and limits. The existing [staff operations preview](http://127.0.0.1:3000/staff/grading/operations) remains available. No live Supabase/Shopify identity or Storage, native device camera, external mail or public Square navigation result is implied.

**Defect fixed:** actual overlapping PostgreSQL transactions exposed a stale joined-row read. When dispatch changed a card's status while a quote operation waited on `FOR UPDATE`, PostgreSQL could reject the old joined status row and make an existing card appear missing. `gradingCard` now locks the scoped card identity first and loads its joined projection in a fresh statement. Approval/dispatch protection already rejected unsafe changes; the corrected read returns the accurate current state/conflict. No schema migration was needed and no applied migration was edited.

**Fresh automated evidence:** `pnpm typecheck`, `pnpm lint` (zero warnings), **210 tests** (10 policy/CLI/PWA + 200 application), `pnpm build`, and **25 client artifact checks** passed. The full run includes **88 focused grading/exam/portal/operations/privacy tests**. Added explicit same-copy identity/subtotal checks, email/intake-number claim denial, unchanged fees after photo recovery, and a notification failure/retry regression that preserves all operational and inbox counts. All **twelve production HTTP suites** passed on a temporary loopback production server; additional browser requests confirmed signed-out/malformed-cookie/forged-actor denial for private records/reports/manifests. Fixture development deliberately rejects live-auth paths with 503; production signed-out checks return 401. The combined `pnpm release:check` command was not invoked; its constituent checks passed individually, including the normal `pnpm build` with approved local worker-port access.

**Six actual concurrency checks passed** on a temporary PostgreSQL 18.4 server, using separate connections, seeded test sessions and real row/advisory lock waits: quote-before-dispatch, return-before-dispatch, exam-before-dispatch, dispatch-before-quote, dispatch-before-return, and duplicate dispatch. Changed/withdrawn evidence blocks a waiting dispatch; a completed dispatch rejects later pre-dispatch changes; identical concurrent dispatch retries preserve one manifest. `scripts/grading-concurrency.ts` retains this reproducible test and refuses non-loopback/incorrect database names or an existing app schema. Temporary pinned test tooling did not change application dependencies or the project lockfile. The test cluster stopped afterward. This improves local concurrency evidence; it does not verify hosted Supabase roles, pooling, Auth or Storage.

**Fresh browser evidence:** an isolated touch-enabled Chrome context created **SAMPLE — Final grading acceptance, identical copies**, with three distinct records and a **$15** receipt. It checked initially blank scores/blocked publication, HEIC guidance, the rear-camera HTML control and upload fallback, an interrupted front upload followed by refresh/reselection, and a back upload whose stored-success response was deliberately lost then retried. Exactly two confirmed photographs retained their original IDs, with three cards and unchanged fees. The saved draft was absent from the customer response; explicit keyboard signoff published one complete revision. Keyboard checks covered score-field order, zoom-modal focus/slider/Escape/focus return and signoff/publication. 390px, 820px and 1280px layouts were inspected without overflow. These are browser/device-emulation checks, not native iOS/Android capture.

The prepared `/grading` entry and app My Cards navigation showed identical customer portal links and records. Mixed-collector checks denied the other owner's record/photo/report/receipt/approval URLs and excluded pooled identifiers. A clean restart retained **all 19 earlier cards plus the three new acceptance cards**, exact photo/revision identities and the $15 receipt. It also preserved the earlier three-card mixed manifest and one completed pickup while the other two cards remained with the grader. Post-restart browser inspection found no page errors or framework overlay. Focused tests freshly exercised partial graded/no-grade returns/pickups, immutable external outcomes versus Northside estimates, import replay/stale reviews, role/tenant/count isolation, storage failure and notification retries. No real test messages were sent.

Review [the saved acceptance exam](http://127.0.0.1:3000/staff/grading/exam/89e54c65-3d7f-47ff-914f-e86410db9c3a) or [its owned customer card](http://127.0.0.1:3000/my-cards/grading/card/89e54c65-3d7f-47ff-914f-e86410db9c3a?actor=a). Only the first of the three identical copies has its two photos and exam published; the other two remain separate received cards with Photos missing. All photographs/notes/fees/results are labeled SAMPLE. Evidence is ignored under `work/grading-acceptance/`; operational fixtures remain ignored in their existing database/image directories. Earlier working-tree changes were preserved. No new commit, push, deployment, hosted migration, Shopify product edit or future retail activation was performed.

**Specific blockers before live use:** verified HTTPS deployment/origin; Supabase project configuration, migrations/restricted roles, hosted concurrency and coordinated private-object restore; real Shopify/customer/staff sign-in, session refresh/logout and receipt-claim verification; actual phone/tablet capture/picker/HEIC/orientation/weak-network and hardware scanner checks; and in-person pickup procedure acceptance. Live Square navigation is still deferred by the user. Email delivery remains disabled/unverified; retain the Google Workspace setup preference. The dedicated design pass remains due.

The temporary production test server was stopped; the saved local preview remains on port 3000. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

## Staff grading operations — September 16, 2026

**The requested staff grading extension is implemented and validated locally.** The [staff operations guide](STAFF-GRADING-OPERATIONS.md) documents the complete workflow and remaining external checks. Open [Staff grading operations](http://127.0.0.1:3000/staff/grading/operations). This extends the existing received-card, private photo, signed exam, exact customer approval and payment-reference records.

- Staff scan individual approved cards into mixed-collector batches with provider/service, current approval, physical custody and duplicate outbound checks. Phone/tablet camera, label-image, scanner and separately identified manual-ID paths reuse local pinned barcode assets. A label grants no release authority. Dispatch revalidates the exact entire scanned list transactionally and preserves immutable owner/card/approval/exam/quote and reference/carrier/tracking evidence. Tracking corrections never rewrite the manifest.
- Per-card milestones follow the requested received-through-completed sequence, with evidenced skips when intermediate grader events were unavailable. Holds/exceptions preserve physical custody. Pre-dispatch cancellation or return removes the draft outbound assignment; post-dispatch withdrawal is a customer request for staff review, never an automatic cancellation/return. No live grader feed or time-based advancement exists.
- Partial returns record the actual external grade or no-grade outcome, available certificate and immutable correction history. Separate private returned front/back photos must be confirmed before pickup readiness and release, including stored-byte readback. Northside's signed estimate remains unchanged. Other batch cards stay with the grader.
- Partial pickup requires scanning every released card, same verified owner/approved claimant, independent recipient identity and representative authority when applicable, recipient acknowledgment, authenticated staff and time. Stable exact-request retries and a unique release per card block duplicate handoff. QR/email/name alone cannot release a card. Future retail order pickup remains disabled.
- Reviewed CSV updates preserve server-parsed mapping, row validation, exact card versions, source IDs, fingerprints and commit audit. Stale/conflicting reviews fail atomically; repeated applied rows skip rather than overwrite later history. CSV cannot approve, dispatch or release. Browser testing caught and fixed blank result columns being treated as new outcome values; a dedicated regression test now covers it.
- Examination payments retain verified Shopify linkage or explicitly staff-recorded references. Generic in-app decision/review/pickup updates and durable jobs save transactionally and deduplicate on retry. Staff can inspect failures/UNSENT jobs. The existing email adapter/preferences are reused; Google Workspace remains the preference if configuration is resumed. No real test messages were sent.
- Added CLI-generated migration `20260916195007_grading_staff_custody_and_dispatch.sql`, applied only to local preview/isolated tests. Legacy sent batches are marked historical without fabricated manifests, signatures or audit sources. New staff records enforce tenant/role RLS; customer requests/photos/reports/exports remain explicitly owner scoped. No dependency or environment variable was added. The deployment trace includes the pinned QR writer.

**Final verification:** typecheck and lint passed without warnings; **209 automated tests passed** (10 policy/CLI/PWA plus 199 application tests, including 26 staff operations tests). The final direct Node production build passed with approved local worker-port access, followed by **25 client artifact checks**. All **twelve production HTTP suites passed**, including eleven new staff operations rejection checks for sessions, manifests, labels, imports, origin checks and production fixture denial. Individual checks were run successfully; a combined `pnpm release:check` invocation is not claimed. `git diff --check` is clean.

**Browser and persistence:** isolated Chrome scanned the actual generated label image, staged three cards from two collectors, deliberately lost the successful dispatch acknowledgment and retried without duplication, reviewed a post-dispatch withdrawal, physically returned/photographed one card, and completed only that card's representative pickup. It checked customer returned-photo zoom, owner denial and decision/pickup inbox updates. The saved CSV review then updated just one remaining card to Grader received. Final 390px/1280px screenshots were inspected without horizontal overflow or page errors; cramped tabs and form controls were corrected. A clean preview restart retained **all 16 earlier cards plus 3 new SAMPLE cards**, their private photos, immutable three-card manifest, partial pickup and committed import. Existing fixtures were backed up with their paired images before migration. Tests also cover graded/no-grade partial returns, stale approvals/reviews, held/cancelled cards, release prerequisites, storage mismatches, privacy and database/image restart persistence.

The new **SAMPLE mixed collectors — operations review** batch contains:

- Collector A: [one completed card](http://127.0.0.1:3000/my-cards/grading/card/10284074-f08c-48ce-8429-6b616345e6f2?actor=a), with SAMPLE external result/certificate, returned images and preserved representative acknowledgment.
- Collector A: a second card at Grader received, evidenced by the reviewed SAMPLE spreadsheet.
- Collector B: one card still Sent to grader, with staff-reviewed withdrawal requested for return when received.

Every service, quote, carrier/tracking value, outcome, recipient and photograph in this walkthrough is fictional and labeled SAMPLE. These saved records and evidence under `work/staff-grading-verification/` are ignored by Git; they are not seeded into new installations. The temporary production server was stopped; the preview remains on port 3000. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

**Remaining external acceptance:** real Shopify/customer/staff identity and receipt verification, hosted PostgreSQL RLS/concurrency, Supabase private Storage/restore, and physical phone/tablet cameras/scanners require configured HTTPS staging. No hosted migration, deployment, grading-company connection, real shipment/payment/message, Shopify product edit or future retail feature activation was performed. The live Square website navigation remains deferred by the user (“later”). The implementation preserves one external submission cycle per intake-card record; it does not recycle historical manifests for re-submission. These extensions remain local working-tree changes, with no new commit/push in this handoff. The dedicated design pass remains due.

## Customer grading portal — September 16, 2026

**The customer grading extension is implemented and validated locally.** [CUSTOMER-GRADING.md](CUSTOMER-GRADING.md) records the workflow, approval rules, privacy boundaries and remaining hosted checks. The actual website was inspected before navigation work: it uses Square Online/Weebly, separate from this Next.js portal. The user explicitly deferred the live website connection with “later.” The app's responsive `/grading` entry and footer **Grading / Track My Cards** link are ready; [WEBSITE-GRADING-ENTRY.md](WEBSITE-GRADING-ENTRY.md) contains the concrete Square handoff. No live navigation or deployment was changed, and no public portal hostname is assumed.

- **My Cards → Grading** now shows owned dropped-off cards and confirmed photos, printable intake receipts, published Northside Exams/reports, itemized quotes, current status, dated history, last update and separately recorded external final results. Current received photos are visible before exam publication; draft assessments, paper exams, internal notes and shared manifests remain private.
- Collectors review and explicitly approve selected cards or request their return. Immutable evidence binds the authenticated actor, timestamp and exact card list to the card state, published exam revision, confirmed provider/service and quote revision. Partial decisions leave other cards untouched. Lost-response retry reuses the same request; saved decisions and photos survive refresh/restart. Return requests do not imply physical return or authorize unknown fees.
- External grading, shipping, insurance and other charges default to unset. The portal says **Not yet quoted / Total pending**, never free. Staff can deliberately configure a zero amount. No live fee schedule or service was seeded. PSA is confirmed; BGP remains internal/unconfirmed and is neither renamed nor advertised.
- Any new quote or published exam revision invalidates the previous submission approval. The server and database block dispatch unless every selected card has current approval and its batch provider/service matches the approved quote. Legacy decisions cannot bypass the new rules. Older saved batches can configure missing service before first dispatch; provider/service and membership freeze after dispatch history, including later On hold states.
- Existing verified Shopify identity and refreshed sessions remain the customer authority. Safe grading/card/exam return destinations survive the sign-in form and OAuth flow. Owner/tenant checks and explicit customer projections protect requests, photos, receipts, reports and CSV. Private responses are not cached.
- New migrations `20260916185139_customer_grading_quotes_and_approvals.sql` and `20260916192111_grading_batch_service_setup.sql` follow the photo/exam migration. Both were generated using Supabase CLI 2.117.0 and applied only to local preview/tests. Earlier migration files and saved records remain intact. No new dependency or environment variable was added.

**Fresh verification:** typecheck, lint and **183 automated tests passed** (10 policy/CLI/PWA plus 173 application tests, including 17 customer portal tests). The final production build passed using the direct Node builder with approved local worker-port access; 23 client artifact checks passed. All **eleven production HTTP suites** passed, including eleven focused portal checks covering unauthorized receipts/exports, production fixture denial, cross-origin decisions and exact login return destinations. As with the prior extension, individual checks passed; a successful combined `pnpm release:check` invocation is not claimed.

**Browser and persistence:** isolated Chrome exercised the staff quote form, public entry, two-of-three approval, a lost success acknowledgment followed by the same-request retry, a selected return request, a material quote change, rejected dispatch, renewed approval, approved SAMPLE dispatch and a separate final result. Other-owner card/photo/receipt requests and cross-origin writes were denied. Collector switching cleared the previous view. Mobile 390px and desktop 1280px layouts, zoom and receipt printing were inspected without overflow or page errors. The one-page Letter receipt PDF was rendered and visually checked. A clean preview restart preserved the same decisions, cards and confirmed images; all 13 previously saved cards were retained.

Open [the reviewed SAMPLE customer card](http://127.0.0.1:3000/my-cards/grading/card/653553d4-f23c-4afd-ba3d-7094ee64125a?actor=a) or [the grading list](http://127.0.0.1:3000/my-cards/grading). The new **SAMPLE — Customer grading approvals walkthrough** intake has three cards: one with renewed approval and a recorded SAMPLE final result; one requesting return; one awaiting a decision with an incomplete quote. Services, amounts and results in that walkthrough are fictional. This Mac-only saved fixture is ignored by Git and is not seeded into fresh installs. Evidence is ignored under `work/portal-verification/`.

The preview remains on port 3000. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

**Remaining external work:** actual Shopify login/refresh/callbacks and receipt identity verification, hosted PostgreSQL concurrency/RLS, private Supabase Storage, phone/tablet capture/logout and coordinated hosted restore require configured HTTPS staging. Local PGlite, browser fixtures and production rejection tests do not prove those integrations. Square navigation waits for the user to resume it and provide the verified portal origin/editor access. Shopify products and future in-store gates remain unchanged; custom loyalty has no paid plugin. The dedicated design pass remains due. These grading extensions are local working-tree changes; no new commit, push or deployment was performed in this handoff.

## Card photography and digital Northside Exam — September 16, 2026

**The user-authorized grading extension is implemented and validated in the local preview.** Full workflow, storage/recovery contract, migration and hosted acceptance steps: [NORTHSIDE-EXAM.md](NORTHSIDE-EXAM.md). This extends the completed ten-prompt app; it is not a live deployment or a verified hosted integration.

- Received-card records are saved before photography. Each saved card links to its exam; staff lists show **Photos missing** until front/back are confirmed. Camera/file controls offer preview, retake, transfer progress, private-storage confirmation and retry. Failed or uncertain uploads keep the received card and stable attempt identity; retries do not create another card. Confirmed photographs and saved assessments survive refresh and restart.
- Private tenant/card-scoped images accept bounded JPEG/PNG/WebP, with full decoding, EXIF orientation, metadata removal and clear unsupported-format help. Server authorization protects preparation, upload, download and reports; storage readback/hash verification precedes completion and is repeated for publication. Optional closeups and staff-only paper exam photographs are supported. Old published photo snapshots remain intact after retakes/removal.
- Digital fields match the requested paper exam: initially blank integer 1–10 Centering/Surface/Edges/Corners, public Notes, manual Projected grade or Unable to estimate, and authenticated examiner signoff/time. Internal notes are separate. No generated photo grade or averaged score exists, and Northside's estimate is separate from the external result.
- Explicit draft save and publication are distinct. Publication requires the current saved draft, required confirmed photos, four scores, estimate choice, signoff and reason. Corrections append signed revisions with private reasons and immutable photos/fields. Customers see only published evidence. Printable reports include photos, scores, public notes, estimate and signoff; internal notes/reasons and paper exam photographs are excluded.
- Added timestamped migration `20260916174953_grading_photos_and_northside_exam.sql`, generated with the Supabase CLI. It adds five RLS-protected tables and immutable revision/photo snapshot rules. Existing migrations/data remain intact. Applied only to local preview and isolated tests; no hosted migration was run. No new dependency or environment variable is required.

**Fresh validation:** typecheck, lint and all **166 automated tests** passed (10 policy/CLI/PWA plus 156 application tests, including 16 exam tests). The final production build passed with direct Node execution; 23 client artifact secret checks passed. All ten production HTTP suites passed on a temporary loopback production server, including the eight new exam rejection checks. Deliberate production fixture opt-in still returns 404; unauthenticated photo/report reads and cross-origin writes fail closed with no-store responses.

The standard package-runner build initially failed when the Codex sandbox denied a temporary Turbopack worker port. Running `node node_modules/next/dist/bin/next build` with approved local execution passed. The framework, bundler and package scripts were not changed to bypass the failure; a fully successful `pnpm release:check` command is not claimed for this extension. Its typecheck/lint/test checks, the direct production build and the secret check were completed individually.

**Browser and persistence evidence:** an isolated Chrome session verified receipt-first intake; front upload interrupted before storage and retried; back upload saved with its success acknowledgment lost and retried without duplication; saved draft/photo refresh; zoom; explicit signoff/publication; correction to Unable to estimate; original revision preservation; optional closeup/paper handling; customer revision selection; denied other-customer access and cross-origin writes. Desktop 1280px and mobile 390px views had no horizontal overflow or page errors, with labeled visible controls. The printable SAMPLE report was saved as a two-page Letter PDF, rendered and both pages visually inspected without clipped content or private notes. Automated tests additionally close/reopen the database and image directory to verify persistence, exercise storage mismatches and verify private Supabase adapter behavior with mocked responses.

The saved review fixture contains one new card, four confirmed photographs and two published revisions, visibly labeled **SAMPLE — Photography & digital Northside Exam review**. Open [the staff exam](http://127.0.0.1:3000/staff/grading/exam/1502c31a-0fa4-4872-94da-593ac6f77ba0). This machine-local fixture is not included in Git or a fresh checkout. The original saved operational data was preserved. Preview remains at http://127.0.0.1:3000; start from the app folder with `./scripts/preview.sh`. Evidence is ignored under `work/exam-verification/` (final build/test/production logs, browser checks, screenshots and test PDF). Database and private image bytes remain ignored under `work/grading-preview/` and `work/grading-photos/`; preserve both together for backup.

**Unverified:** actual phone/tablet camera capture, hosted Supabase Auth/Storage/PostgreSQL concurrency, real-session/device privacy, hosted backup/restore and deployment. These require the existing private configuration and a physical-device staging pass. The production adapter is implemented, but local fixture/provider-mock success does not prove those external paths. Shopify products, custom-loyalty economics and future in-store gates were not changed. The dedicated design pass remains due.

## GitHub repository handoff — September 16, 2026

Steve selected https://github.com/Cookarelli/northside-app and explicitly requested committing the app. The repository was empty and the connected account's push/admin permissions were verified. This destination supersedes the original NorthsideCollectibles/northside-app repository; earlier upload blockers below refer to that old destination.

**Published and verified:** all 270 project files are on `main` in [Cookarelli/northside-app](https://github.com/Cookarelli/northside-app). Import commit `8ad61a8fc00cf911b71ea58bbcab22a8954b8173` has the exact same Git tree (`472aac4faafad2b8d79ebf1d2b73c27a5f268935`) as local checkpoint `0476f7b1d5b1eef298a1feb9dde3b295a6f88172`, including binary icons/WASM and executable file modes. Steve explicitly confirmed public publication of the source and infrastructure references; credentials and saved customer fixtures were excluded. The connected GitHub API performed the upload because Terminal Git has no HTTPS credentials. Local `main` now tracks `origin/main`; the original stage-by-stage development history remains on `local-stage-history` and in an ignored local Git bundle. The previous remote is retained as `legacy-origin`. Publishing source did not deploy the app or activate integrations.

The source project is `outputs/northside-app` inside this Codex task, not the enclosing task folder. The handoff includes all ten implemented stages, tests, versioned migrations, supplied logo, setup/release docs, the presentation briefs and website asset review. Local secrets, dependencies, build outputs, logs and saved sample customer databases remain ignored. No app feature, Shopify product or hosted deployment is changed by the repository handoff. Fresh build/test evidence from today's presentation smoke test remains applicable because subsequent changes are documentation only.

## Website product and image review — September 16, 2026

The user requested a review of Northside's existing website for products and imagery suitable for the app. The supplied misspelling did not resolve; the existing Northside site at https://www.northsidecollectibles.com was inspected in the browser. Its storefront uses Square Online/Weebly, distinct from the app's planned Shopify commerce authority.

Added [visual asset review](WEBSITE-ASSET-REVIEW-2026-09-16.md) and [source inventory](WEBSITE-ASSETS-2026-09-16.json): nine selected product/image candidates, three service/brand graphics, source links, loaded dimensions and dated website prices. Recommended six starter product photographs across baseball, basketball, football, UFC, Pokémon and supplies. This is a selected reference inventory, not a complete product export or live stock verification; Shopify mappings remain unknown.

Recorded content differences for the design pass: website grading form lists PSA/SGC while the earlier BGP reference remains unconfirmed; website consignment terms describe full hammer-price payout whereas preview fee amounts are fictional; the homepage still shows a May 102% promotion, which should not be reused as current. The approved clean app SVG remains unchanged despite the website's partner-mark logo variant. No application code, local operational records, website, Shopify catalog, business rules, provider connections or public feature gates were changed. No source media was installed into the app. The six image references are visible in the review document.

## Presentation smoke test — September 16, 2026

The user requested a smoke test and executive brief for a presentation in 15 minutes, after covering the Marketing Hub yesterday. **The rehearsed local presentation path passes; no presentation-blocking defect was found.** This is a local preview result, not a live-launch approval. No application code, saved operational records, Shopify products or public feature flags were changed.

- Fresh `pnpm release:check` passed: type checking, lint, 150 automated tests (10 policy/PWA/CLI + 140 TypeScript), production build and 23 client artifact secret-configuration checks.
- All nine existing production HTTP smoke suites passed against a temporary local production server on port 3001, with deliberate fixture opt-in still rejected. The read-only staging script passed 29 checks against that same local server; no remote staging verification is implied.
- 31 read-only HTTP checks against the presentation preview passed: 19 page routes, saved sample grading/consignment/loyalty/break data, calendar output, denied cross-customer grading and consignment details, and disabled scan/aisles/pickup routes. Sample A retained 10 grading cards, sample B 2, with disjoint ownership; sample A retained 3 consignment items.
- Browser rehearsal covered Home, Account, My Cards overview, saved grading/detail/account switching, consignment detail, Rewards, Breaks/detail, staff intake form, Integration health, product search, unavailable variant and cart add/quantity/remove. Two $85 sample units produced $170; cart restored to empty. No operational form was submitted or reward exchanged.
- No warning/error entries were captured in the inspected in-app browser session. Home screenshot and DOM measurement showed no overflow/error overlay at the actual 300px viewport. Requested 390px sizing was not honored by the in-app panel; Chrome automation was blocked by an open extension UI. Fresh 390px/1280px and physical-phone verification were not claimed. Earlier September 12 layout evidence below remains historical.
- The preview server was already running. An initial sandboxed connection probe failed; the authorized loopback probe and browser confirmed HTTP 200. An attempted second start correctly exited with port-in-use; the original server/data were preserved. The temporary production test server was stopped after checks; the presentation preview remains on port 3000.

Deliverables: [one-page executive cue card](EXECUTIVE-CUE-CARD-2026-09-16.md) and [full speaking brief, Q&A and restart command](EXECUTIVE-DEMO-BRIEF-2026-09-16.md). The talk track focuses on collector value, operational clarity and custom loyalty, with only a brief bridge to yesterday’s Marketing Hub discussion. The dedicated design pass is still due.

Fresh local evidence is retained in ignored `work/presentation-release-check-2026-09-16.log`, `work/presentation-production-smoke-2026-09-16.log`, `work/presentation-staging-smoke-2026-09-16.log` and `work/presentation-preview-smoke-2026-09-16.log`.

## Release status carried forward

**Prompts 1–10 are implemented and locally validated. The local functional work and release handoff are complete. Customer launch remains blocked on external configuration and verification; no deployment, Shopify change, live payment/reward, message or store activation was performed.**

## Prompt 10 handoff — locally complete

The user authorized “prompt 10 please.” The complete project documentation and prompt pack were reviewed. Working architecture and saved data were preserved. No new migration or dependency was needed.

- Fixed setup CLI error handling to withhold arbitrary provider/driver details, with synthetic-secret regression coverage.
- Fixed the rewards error screen's touching account/retry controls; keyboard retry now visibly progresses and disables repeated requests until completion.
- Expanded staff Integration health with honest provider status and named setup actions.
- Added Node 24.x/Vercel configuration, complete environment inventory, migration/rollback and database/Storage backup-restore runbook, loopback production test runner and a remote-safe anonymous GET staging smoke script.
- Added the all-ten-prompts requirements matrix, staff quickstart, launch checklist with input owners, later native/Hobby Key account-linking/install boundaries, and concise release report. Earlier stage documents now link to the current handoff.

Final checks on the final build: **typecheck PASS; lint PASS; production build PASS; 150 automated tests PASS; 105 production HTTP checks PASS; 29 read-only staging smoke checks PASS locally; 23 client artifacts passed the server-secret configuration scan; git diff --check PASS.** New tests apply all SQL migrations in order without business/demo seeds and restore an isolated backup while preserving reserved points, table counts, customer scope and immutable history. Actual hosted Supabase/Auth/Storage restore remains pending.

Browser review measured 390px mobile and 1280px desktop without horizontal overflow for an unusually long saved sample card description. Visible grading/expanded engagement inputs were labeled; Enter and ArrowRight controls worked. A temporary read-only proxy delayed built-production reads by 3.5 seconds and simulated an interrupted connection; the UI retained an honest loading/error/sign-in state with no invented balance. Corrected retry spacing and progress were inspected. This is desktop browser evidence, not real phone or integration verification. The dedicated design pass was not performed.

One new clearly labeled SAMPLE long-description grading intake was saved for release review (one physical card; $5 examination subtotal). Existing grading/consignment/loyalty/break/store/engagement records remain in ignored work/grading-preview/. No reset or production sample import occurred. Original logo, migrations, lockfile and all three Shopify inventory pools are preserved; all six public feature flags remain false.

[RELEASE-REPORT.md](RELEASE-REPORT.md) records exact results/limits; [REQUIREMENTS-MATRIX.md](REQUIREMENTS-MATRIX.md) links each prompt to evidence; [DEPLOYMENT.md](DEPLOYMENT.md), [ENVIRONMENT.md](ENVIRONMENT.md), [BACKUP-RESTORE.md](BACKUP-RESTORE.md), [STAFF-QUICKSTART.md](STAFF-QUICKSTART.md) and [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md) are the handoff. [NATIVE-AND-HOBBY-KEY.md](NATIVE-AND-HOBBY-KEY.md) records deferred phases.

Local preview: **http://127.0.0.1:3000/**. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

## Next actions and design reminder

The requested design milestone has been met: **return for a dedicated design pass now**, covering hierarchy, typography, spacing, imagery, mobile navigation and brand consistency before launch. The existing northside-design-pass-reminder was paused after this handoff reminder so it does not repeat; no duplicate reminder was created.

The next external priority is Steve restoring Supabase/Vercel access and choosing a stable protected HTTPS staging origin, then verifying real customer/staff identity and private files. The September 16 GitHub handoff above supersedes the earlier repository access blocker. Actual checkout, webhook/scheduler/parallel-worker/restore tests, Joey's economics, Fanatics coverage, real streams and physical-phone/store checks remain waiting. Only earlier public Shopify discovery reads are externally verified; no credentialed provider connection is claimed. Account recovery can proceed separately from reviewing the local design.

Historical stage handoffs below preserve what was tested at each earlier checkpoint. Their counts and stage-specific limitations are historical; the current matrix/report above supersede old next-stage references.

## Prompt 9 historical handoff

The user explicitly authorized “begin prompt 9 please.” Installation/offline support, service notifications, reusable show/interest pages and consent-aware measurement are implemented locally. No email or push was sent, Shopify product changed, hosted migration/deployment performed, Marketing Hub modified, or GitHub upload attempted. Provider login can still wait for local review. Public purchase, loyalty earning/redemption, barcode, aisle and pickup flags remain false. At that checkpoint Prompt 10 had not started; see the completed release handoff above.

Implemented:

- Approved Northside logo rendered intact into 180/192/512 PNG icons, standalone manifest, public offline fallback and explicit update/reload control. A six-file public allowlist is the only service-worker cache. Private pages, APIs/RSC, customer images, account/cart secrets and checkout are never cached. Sign-out uses a prepaint screen lock, cross-tab signals, server revocation and history-restore reloads.
- Migration 009 adds customer-specific preferences, encrypted verified-email/push contacts, generic in-app notifications, transactional status/reminder triggers and durable leased jobs. Changed break times replace pending reminders; opt-out/cancellation invalidates queued work. Bounded workers support retries, deduplication, failed/manual review and explicit UNSENT logs. Resend and standards-based web-push adapters are implemented but remain unconfigured and disabled. Provider acceptance is never described as confirmed device delivery.
- Northside show landings and separately gated HobbyKey interest capture, with event/placement IDs, separate follow-up consent and unset unknown dates/locations. Staff can edit show details and remap stable printed QR URLs. Approved lowercase source/medium/campaign/content fields remain attached to their original placement; sample SVG labels are visibly marked.
- Optional browser-specific analytics stores first/latest eligible observed touches, timestamps and consent. Verified new signup, useful authenticated activation, saved reminder, owned grading view, product view, checkout initiation, install-prompt acceptance and purchase remain distinct. A signed-in browser cannot inherit analytics consent from another browser. Order-ledger changes queue an independent Shopify read/reconciliation worker; order ID deduplication and stale-snapshot protection preserve refund adjustments and unmatched orders.
- Staff metrics and CSV provide UTC dates, authorized tenant, source/campaign filters, definitions, last sync, unmatched attribution and refunds. Shopify web/POS/unknown channels remain separate from recorded legacy break-payment evidence; unknown legacy refunds are not invented. Consignment payouts are excluded from retail/marketing revenue. The Marketing Hub export contract has no private customer/service payloads and does not assume a live connection or automatic pixel coverage.

Validation on September 12, 2026:

| Check | Result |
| --- | --- |
| Type checking, lint, production build, whitespace/diff check | PASS |
| Full automated suite | PASS: 146 tests (8 policy/PWA + 138 TypeScript), zero failures |
| Existing production regression + Prompt 9 smoke checks | PASS: 105 checks, including 18 new PWA/engagement checks. Used port 3001 with fixtures disabled and the suite’s non-secret `APP_ORIGIN=https://local-test.invalid`; this test origin is not a deployment. |
| Actual local HTTP checks | PASS: stable QR retained 127.0.0.1 and approved UTMs, labeled SVG download, sample A/B inbox isolation, denied cross-account notification read, CSV labels/refunds/unmatched fields with no private identifiers |
| Browser workflows | PASS: A’s generic notice and B’s empty inbox, unsupported/unconfigured push fallback, explicit update/reload, sample worker UNSENT results, show redirect, consented `.invalid` HobbyKey interest submission, staff filters and labeled forms |
| Layout | PASS: inspected 390px mobile and desktop; no page overflow, tables scroll within their own containers, visible labels for form controls |
| Real browser offline recovery | PASS in the Codex in-app browser: stopped the local server, reloaded `/account/notifications`, saw only the public “You’re offline” page with no customer records, restarted, and recovered the account view |
| Real phones / live services | PENDING: Safari/iPhone and Android Chrome installation, physical shared-device logout/history behavior, push permissions and delivery, real email acceptance/delivery, Supabase role/migration verification, Shopify verified checkout/order evidence and hosted scheduler |

Concrete issues fixed during review: a Next route URL normalized the sample QR redirect to localhost instead of the required 127.0.0.1 host; loading initially resembled a sign-in error; consent display could stay stale on sample account change; account activity initially looked up another browser’s consent; the update worker could reload on first activation or interrupt its caller’s logout; job display initially confused retry availability with the original scheduled time. Regression coverage and browser checks now cover the relevant boundaries.

Local sample state is retained across restarts. Sample report money is fictional, two seeded paid Shopify examples include one unattributed order and a refund adjustment; legacy records are read separately from their evidence source. Local notification attempts are UNSENT and the test interest submission sent no message. Previously saved grading, consignment, loyalty, break and store fixtures remain intact.

Setup: [SETUP-PROMPT-9.md](SETUP-PROMPT-9.md). Export contract: [MARKETING-HUB-ENGAGEMENT-CONTRACT.md](MARKETING-HUB-ENGAGEMENT-CONTRACT.md). The preview is http://127.0.0.1:3000; start exactly with:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

## Prompt 8 handoff — locally complete

The user’s “next prompt please” authorized future store preparation after Prompt 7. The local stage is complete: editable eight-aisle schematic, product locators, stable server QR registry and SVG/PNG labels, staff camera/manual scanner and an audited pickup rehearsal. No login, hosted migration, deployment, real Shopify change, location transfer, notification, real payment/collection or GitHub push was performed. The account password reset can still wait for local review.

Implemented:

- Migration 008 models aisles 1–8, configurable sides/categories and locator zones, editable path/entrance/counter positions and connections. The actual floor plan remains unknown; the staff drawing is labeled schematic and not to scale, with no invented distances or walking directions.
- Northside Retail Floor, Northside Breaker Storage and Northside Excess Storage remain separate. Product family, provider product/variant, SKU/barcode and physical assignment are separate records. Provider identity, assigned variant, pool identity and printed QR token cannot be rewritten by a move. Customer-safe projections expose only approved active retail locations and never internal QR placement or storage positions.
- Staff QR mappings retain a random opaque token while product, optional variant, placement, campaign and constrained destination can be edited. Live URLs require the eventual verified app domain; no arbitrary redirect field or scanned URL fetch exists. SVG/PNG labels use pinned zxing-wasm 3.1.4 with same-origin, hash-checked WASM; Sharp 0.35.4 preserves the symbol/quiet zone and adds a visible **SAMPLE — NOT FOR STORE USE** caption. No credentials, intake details, prices or stock counts are encoded.
- Staff scanner has opt-in camera permission/error handling, local image decoding, manual entry and product/family/SKU search, duplicate suppression, variant choice and refreshed availability. Actual Shopify publication, SKU/barcode, USD prices and online sellable stock are read-only provider checks when live configuration exists; samples remain fictional. Unknown/unpublished/missing/changed mappings fail safely. The future add control uses the existing gated Shopify cart action and never mutates inventory by scanning. Opaque Shopify Shopcodes remain an optional Shopify link mechanism, not decoded cart items.
- Staff assignments and SAMPLE paid → preparing → ready → collected/canceled rehearsals use authorization, record versions and append-only reasons. Live pickup recording is rejected. Customer scanner/directions/pickup/QR pages and APIs stay disabled. A future public implementation review and physical/checkout verification are required before activation; a flag or environment variable alone does not expose the staff tools.

Validation:

| Check | Evidence |
| --- | --- |
| Build / types / lint | Final production build, TypeScript and ESLint passed. Local writer WASM is included in the production route trace. |
| Automated tests | **125 passed**: 3 policy tests + 122 TypeScript tests, including 14 new store tests. Actual PGlite migration/runtime RLS, wrong roles/tenants, customer isolation, immutable identities, optimistic edits, moved locator/printed-token persistence, malformed/foreign/duplicate/missing-variant scans, stale provider mapping, live-price mocks, pickup transitions/audit and restart persistence. |
| QR generation | Actual captioned PNG and rendered SVG decode back to the exact stable SAMPLE URL using the pinned decoder. Downloaded PNG visually inspected; the original unlabeled-image issue was fixed. No private placement or amount is in either code. |
| Production HTTP | **87 passed** across the existing suites and 18 store checks: public pages/API flags reject; GET/POST fixture routes reject even with opt-in; staff/label APIs require a session; cross-origin writes reject; production shell contains no sample records; local reader WASM is served. Store checks repeated on the final build. |
| Browser / persistence | Saved an aisle label and reloaded; moved the base sample variant to the second retail display; scanned the original QR and saw Aisle 6 with no private storage details. Manual barcode, product search, variant selection, sold-out state and safe foreign-domain explanation inspected. SAMPLE pickup created and advanced to preparing with audit. |
| Desktop / phone | Inspected at measured **1280px and 390px** viewport widths; document width matched viewport. No error overlay in inspected flows. Production showed invited-staff sign-in with no sample data; corrected its link to `/staff/login`. These checks are not physical camera tests. |
| Safety / continuity | All six public flags remain false. Shopify products (Draft), inventory and fulfillment settings unchanged; custom loyalty has no paid plugin. Existing saved grading/consignment/rewards/breaks were preserved. Only placeholder `.env.example` changed; no secret file was created. |

Saved browser samples: Aisle 1 is labeled **SAMPLE sports cards**; the base box variant’s retail assignment moved to **SAMPLE second display**, Aisle 6, while private breaker/excess assignments remain staff-only. The original QR token remains unchanged. **SAMPLE browser pickup** for collector A is at **preparing**. These are fictional preparation records, never a reservation, payment, real floor plan or handoff.

Preview: **http://127.0.0.1:3000/staff/store**. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

[SETUP-PROMPT-8.md](SETUP-PROMPT-8.md) records architecture, exact dependencies/contracts, bounds and demonstration. [STORE-ACTIVATION-CHECKLIST.md](STORE-ACTIVATION-CHECKLIST.md) records the real floor plan, domain, hosted database, barcode/publication, physical iPhone/Android cameras, printed labels, store readiness and Shopify pickup/fulfillment evidence still missing. No current opening date, shelf counts, distances or real pickup readiness is claimed.

GitHub upload still awaits write-capable authentication; no login or push was retried without changed access. The design milestone reminder remains set and was not duplicated. **At that checkpoint Prompt 9 had not started; its completed historical handoff is above.**

## Prompt 7 historical handoff

The user’s “next prompt please” authorized break operations after Prompt 6. The local stage is complete: saved schedules, calendar downloads, in-app reminders, purchased spots, exact Shopify mappings, finite allocation, source-separated legacy evidence and staff exception review. No login, hosted migration, deployment, real checkout/refund, Shopify product/stock/location/fulfillment change or notification was performed. Password reset can still wait for local review.

Implemented:

- Migration 007, persistent staff schedule editor with UTC storage/Chicago display and explicit draft/scheduled/delayed/live/complete/canceled states. Products, host, image, description, named/identical format, capacity, terms and configurable stream/replay URLs are saved with reasoned immutable audit. Version checks prevent lost edits; changing a schedule reschedules owned reminders and closes sale reconciliation. The clock never marks live.
- Home next-break module, schedule/detail screens, external watch links, valid UTF-8/CRLF calendar downloads with stable UID/version, owned saved reminders and purchased spots. Calendar downloads are not subscriptions. Participant display requires a chosen alias and opt-in; withdrawal remains possible after unpublication. No buyer email or private payment evidence enters the public projection. Email/push delivery remains Prompt 9 and no notification is claimed sent.
- Immutable Shopify variant/product/SKU mapping, one-capacity named or finite pooled slots, physical shipping/finite tracked DENY inventory proof and a per-event before-sale checklist. Dedicated and general cart routes share server break checks; neither a cart nor a checkout return establishes ownership. Real purchase gates remain false until the separately authorized Shopify concurrency test and release process.
- Current paid-line reconciliation, verified Shopify customer ownership, duplicate/stale/conflicting snapshot handling, tenant/source/order/line uniqueness and constrained active slot allocation. Unknown/missing/changed lines, conflicting owners, partial/ambiguous refunds and unsupported states enter review. A second exclusive buyer never silently receives the occupied slot. Refunded/canceled capacity stays held; reviewed before-start release is capped and cannot be replayed into a new hold. Started events cannot reopen spots through this app.
- External paid purchases require independent evidence and an exact verified customer/mapping. They occupy capacity, preserve immutable original evidence and remain outside Shopify/loyalty revenue. No refund, transfer or inventory adjustment is initiated. Staff exception resolutions/retries remain separate from provider verification and capacity release.
- Durable break jobs queued transactionally by the existing Shopify order worker, commerce-role processing, per-order/event locks, expiring leases, bounded retry/backoff and failed/review state. The shared normalized current-order reader performs no ledger mixing. The new `breaks:work` command requires configured live credentials; no scheduler or connection was installed.
- Clearly labeled loopback/same-origin local sample persistence in the existing ignored database, preserving prior grading/consignment/rewards. Hosted migration seeds no breaks or allocations. Custom Northside loyalty remains selected with no paid plugin; all six public gates stay off.

Local validation:

| Check | Result |
| --- | --- |
| Build, typecheck, lint | PASS with existing pinned dependencies; no dependency added. Next’s sandbox worker-port restriction was resolved by running the authorized local build with the required process permissions. |
| `pnpm test` | PASS: **111 total** (3 policy + 108 TypeScript), including 17 new break tests and all 94 previous-stage tests. |
| Actual SQL / service tests | Explicit Chicago DST validation, calendar escaping/folding/UID, changed schedule/reminders and optimistic writes; customer/staff/content-editor/other-tenant boundaries; exclusive/pooled capacity, duplicate/competing buyers, refund holds/caps, cancellation-before-paid, missing/unknown lines, anonymous ownership review, legacy evidence/deduplication/revenue separation, immutable identity/slot limits, worker lease/retry/crash recovery and database close/reopen persistence. |
| Production HTTP checks | PASS: **69 total** (58 previous + 11 breaks). New shells are no-store without sample records; fixture GET/POST return 404; private reads require a session; cross-origin writes fail; disconnected public schedule never substitutes samples; real spot purchases remain disabled. |
| Browser workflows | Saved reminder/alias, reloaded, created and reopened an unpublished draft, edited the original event/date/status, simulated A/B competing paid orders and refund A. A retains a refunded hold; B is in review with zero capacity. A→B switching removes A’s reminders/private records. No error overlay in inspected flows. |
| Calendar HTTP | Actual saved download has stable event UID, SAMPLE label, tentative delayed status and September 20 00:00 UTC start for September 19 7 PM Chicago. |
| Desktop / phone | Inspected schedule/staff at 1280px and staff/customer at 390px. Measured document width matches viewport; no horizontal overflow. Fixed wrapped tab spacing, saved-draft selection and reviewed-purchase wording. Production view shows a disconnected schedule without fixtures. |
| Safety / files | Shopify products and inventory pools unchanged; only placeholder `.env.example`, no server credential names in client JS, and clean whitespace check. Saved sample data remains ignored under `work/`. |

Browser samples left available: published delayed **SAMPLE Northside card break**, September 19, 2026 at 7 PM Chicago; A’s 6:45 PM saved in-app reminder and refunded-but-held North spot; B’s competing North spot purchase in review; one unpublished **SAMPLE draft — browser validation**. These are fictional records, not promises or real commerce.

Preview: **http://127.0.0.1:3000/breaks**. Staff: **http://127.0.0.1:3000/staff/breaks**. My breaks: **http://127.0.0.1:3000/account/breaks**. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

[SETUP-PROMPT-7.md](SETUP-PROMPT-7.md) records implementation, supported bounds, worker/rollout order and provider contracts. [BREAK-SALE-CHECKLIST.md](BREAK-SALE-CHECKLIST.md) records required per-event reconciliation and the real last-spot checkout matrix. PGlite serializes local transactions: local competing promises and uniqueness tests are **not proof of actual Shopify/Postgres concurrency**. Real stream URLs, inventory pools/physical fulfillment, hosted migration/RLS/workers/restore, actual calendar clients and Shopify payment/refund/concurrency tests remain unverified. Purchasing stays disabled.

GitHub upload still awaits write-capable authentication; no login or push was retried without changed access. All future in-store features remain disabled. The design reminder is set for the functional-completion milestone described above. **At that handoff, Prompt 8 had not started; see the completed Prompt 8 section above.**

## Prompt 6 historical handoff

The user’s “next prompt” authorized custom Northside loyalty after Prompt 5. The three passes are locally complete: ledger and earning; Shopify issuance/recovery; wallet, tiers and reporting. No login, hosted migration, deployment, real Shopify discount/payment/refund, inventory/product edit, message or paid loyalty plugin was performed. Account password reset is not needed for this preview.

Implemented:

- Migration 006, a separate least-privileged loyalty worker role, verified account enrollment, immutable rule/approval versions and original line eligibility allocations, signed append-only ledger with reconciled cache, cumulative line refund/edit/cancellation reversals and rolling eligible-spend tiers. Unknown ownership/monetary allocation stays in review; original launch/enrollment dates prevent automatic backfill. Debt remains negative and blocks new redemptions.
- Server-priced, owner-bound transactional reservations and durable leased jobs. Stable high-entropy codes, lookup-before-create, exact supported Admin response validation and atomic confirmed voucher/debit completion handle uncertain timeout, crash and duplicate workers. Definite initial failure can release a hold; uncertainty cannot. Actual paid usage is recorded independently from issuance.
- Fixed USD customer-eligible rewards with explicit product/collection scope, minimum eligible spend covering the full reward, one use, approved expiry and restrictive combinations. Owned cart application uses supported Storefront calls and authoritative applicability. A future configured-shop POS link helper is prepared internally; public QR/scanning stays disabled. The real cart route remains gated.
- Audited manual corrections, disputes, reward suspension, failed-job review/retry and capped reward restoration. Unused cancellation requires confirmed deactivation plus independent pending/paid checkout clearance; abandoned carts, expiry or zero asynchronous usage count do not return points. Used-reward refund restoration stays separate from earning reversal; no automatic restoration is enabled.
- Persistent customer wallet and staff rewards desk, configurable Rookie/Vet/HOF/GOAT tiers, source/period-defined analytics, separate issued/used/discount metrics, explicit assumed exposure, reconciliation and a small-cohort-suppressed aggregate Marketing Hub CSV contract. No live marketing connection or personal-record export is claimed.
- Loopback-only clearly labeled saved sample wallets and a local discount simulator in the existing ignored database. Sample A/B ownership is isolated. Fictional approval never counts as Joey’s actual approval; hosted migration seeds no economic rules or reward balances. All six public gates remain false.

Final local evidence:

| Check | Result |
| --- | --- |
| Build, typecheck, lint | PASS with existing pinned dependencies; no dependency added. Final build includes the corrected zero-point wallet label. |
| `pnpm test` | PASS: **94 total** (3 policy + 91 TypeScript; 70 prior-stage tests + 24 loyalty tests). |
| Ledger / real SQL service tests | Duplicate events, cumulative refund partitions, cancellation/stale reads, line removal/increased/malformed edits, exclusions, original snapshots, prelaunch/pre-enrollment/anonymous claims, signed zero/debt, cache mismatch, audit/immutability, actual other-tenant RLS and database restart. |
| Issuance / restoration tests | Concurrent requests through PGlite’s serialized transactions, timeout/code lookup, remote-success-before-commit crash, lease takeover/old-worker refusal, definite versus uncertain failure, wrong-owner/reused voucher, manual partial/refund restoration caps, confirmed cancellation and late paid usage review. Real multi-connection PostgreSQL concurrency is pending. |
| Shopify contract tests | Mocked 2026-07 Admin customer context/amount/minimum/scope/expiry/stack validation, deactivation expiry change, userErrors/uncertainty, paid line net/refund data and Storefront customer/applicability. These are not real checkout tests. |
| Production HTTP checks | PASS: **58 total** (previous 48 + 10 loyalty). No-store/no-sample shells, fixture GET/POST 404 despite fixture opt-in, private wallet/staff/export/reconciliation 401, cross-origin exchange 403 and real reward-cart application 503. Local fixture cross-origin writes also returned 403. |
| Browser workflow | A: 1,250 → hold 500 with 750 spendable → simulated uncertain timeout preserving hold → one recovered SAMPLE voucher/-500 debit, ending 750 points and zero hold; reload persisted it. B: isolated not-enrolled view → enrolled zero wallet with exchange disabled. Staff saved version 3 at 11 points/dollar as an inactive SAMPLE draft, leaving active sample version 2 unchanged. |
| Desktop / phone | Wallet and staff reports inspected at 1280px; wallet at 390px measured document/viewport 390/390 with no horizontal overflow. Long code wrapped; label contrast and zero-point wording corrected. Production wallet showed Program not launched / sign in required and no samples. |
| Reconciliation | Saved [fictional JSON checkpoint](loyalty-local-checkpoint.json): 2 accounts, zero consistency issues, zero negative accounts, 750 outstanding points, zero holds, one issued voucher and zero recorded uses. [Detailed evidence/recovery report](LOYALTY-RECONCILIATION.md). |
| Worker / files | With both live gates off, worker returned program_not_launched and zero attempts without configured credentials/provider calls. Only `.env.example`; server credential configuration names absent from client JavaScript; `git diff --check` clean. Sample database stays ignored under `work/`. |

Concrete fixes during review: cache updates only after actual ledger inserts; repeated reconciliation cannot bypass enrollment date; unsupported/increased lines enter review before any partial award; uncertain worker attempts no longer claim successful issuance; shortened Shopify deactivation expiry is reconciled; account switching clears previous customer data; dark-card label contrast, zero-point wording and narrow voucher wrapping verified.

Wallet: **http://127.0.0.1:3000/rewards**. Staff: **http://127.0.0.1:3000/staff/rewards**. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

See [SETUP-PROMPT-6.md](SETUP-PROMPT-6.md) for demonstrations, economic approval, roles/jobs and hosted setup; [LOYALTY-RECONCILIATION.md](LOYALTY-RECONCILIATION.md) for invariants, recovery and real-checkout matrix; [MARKETING-HUB-LOYALTY-CONTRACT.md](MARKETING-HUB-LOYALTY-CONTRACT.md) for aggregate export definitions and limitations.

Remaining external work: hosted migrations/roles/RLS/parallel-worker/restart/restore; real Shopify customer/discount scopes and supported checkout behavior (other customer, eligible minimum, combinations, refunds and cancellation races); actual Joey approval and effective date; eventual POS verification. All real economic rules remain inactive. Supported policies currently mean rolling tiers, no point expiry, manual reward restoration and no product/order stacking; other policies require implementation before approval. Tax-inclusive, test, subscription, ambiguous-refund and unsupported payment states do not earn automatically. Bounded/truncated reads retry into review. Wallet/staff history lists have documented limits. No birthday, referral or social awards, physical scanner or live Marketing Hub delivery was added.

GitHub upload remains pending write-capable authentication: prior Git credentials were absent and connected Cookarelli lacked repository push permission. No login or push was retried without changed access. Shopify Draft products, retail/breaker/excess pools and all fulfillment/location settings are unchanged. Prompt 7 was subsequently authorized and implemented; see the current handoff above.

## Prompt 5 historical handoff

The user's “next please” authorized consignment after Prompt 4. Local work continued without a password reset or dashboard login. No hosted migration, deployment, partner request, email, money transfer, Shopify change or paid plugin was performed.

Implemented:

- Persistent staff consignment intake and customer-owned item/history screens, with permanent Northside intake/card/item IDs, received date, images, channel, provider/submission/listing references, customer notes and all requested operational states. Northside updates and reviewed source timestamps are labeled separately; history and private before/after audits are immutable.
- Explicit USD integer cents, unknown versus confirmed zero, evidence-required sale amounts and estimated net only when sale and total fees are known. Sold never implies paid. Individually verified settlement references support partial/full settlement, a confirmed zero-net case and immutable compensating reversals; duplicate references, excess settlement and financial edits over active settlements are rejected. These records cannot send money or write retail/loyalty revenue.
- Saved CSV column mapping, validation, incoming/current-value preview and staff review queue. Unmatched rows require independently verified exact customer/item approval; email/title are never ownership proof. Stable source/external IDs, fingerprints, source timestamps and row versions protect against duplicates, stale data and overwriting later manual corrections. Commit rechecks ownership/version and applies the reviewed batch atomically. Sanitized sample CSV and formula-safe customer-scoped exports are included.
- Migration 005 extends existing consignment records and adds events, private audits, settlements, approved external mappings and import rows. Explicit customer filters, actual RLS and composite ownership keys protect data; content editors cannot read it and read-only staff cannot mutate it. Private images reuse the existing validated upload and short-lived authorized download path.
- `FanaticsCollectAdapter` with explicit capabilities and a disconnected implementation. Every provider capability remains unavailable; manual records and reviewed imports work independently during disconnection/outage. Actual connector identity, contract version, authentication, scopes, limits, field coverage and live test evidence remain unknown. Proposed normalized types do not claim provider support. [FANATICS-DATA-REQUEST.md](FANATICS-DATA-REQUEST.md) is drafted and **not sent**.
- The explicitly fictional local consignment workspace shares the existing ignored grading database, preserving prior grading data. Sample writes require loopback/same-origin requests and non-production fixture opt-in; production denies the fixture route even with opt-in set. Live private routes never substitute samples.

Final local validation:

| Check | Result |
| --- | --- |
| Build, typecheck, lint | PASS with existing pinned dependencies; no dependency added |
| `pnpm test` | PASS: 70 total (3 policy, 24 Prompt 2, 18 Prompt 3, 13 grading, 12 consignment) |
| Actual SQL/service consignment tests | Stable intake IDs/idempotency, unknown/zero amounts, partial/full settlement and reversal, duplicate references, forbidden role/ownership changes, customer and different-tenant RLS, exact reviewed matching, duplicate/stale/conflicting imports, concurrent manual edit protection, preserved blank optional values, outages, file isolation, formula-safe export and database close/reopen persistence |
| Production HTTP smoke checks | PASS: 48 total (14 original, 9 auth, 10 commerce, 6 grading, 9 consignment). New shells have no-store/no samples; fixture GET/POST return 404; private item/import/file/export reads require a session; cross-origin settlement writes return 403 |
| Browser workflow | Created a SAMPLE intake; pasted CSV, mapped/read columns and saved an unmatched review; approved the exact sample B ownership with evidence and committed the import. The saved row shows applied and appears only in B's customer view |
| Desktop / phone inspection | Staff/customer screens inspected at desktop 1280px and customer 390px. Unknown fees/net and $100 sale / $20 fees / $80 estimated net / $30 partial settlement displayed correctly. Switching A→B removed A's cards. Document width measured 390px with no horizontal overflow; no error overlay in inspected flows. Production customer view showed sign-in required without samples |
| Files / secrets | Only `.env.example`; no real credentials. Server credential configuration names absent from client JavaScript. `git diff --check` clean. Local database remains ignored under `work/` |

Concrete fixes from review: kept the same intake request ID through an uncertain retry, rejected duplicate settlement references under a transaction lock, protected manual corrections with import snapshots/versions, preserved known values when optional CSV cells are blank, replaced the obsolete live consignment status presentation, and wrapped long record identifiers on narrow screens.

Staff preview: **http://127.0.0.1:3000/staff/consignment**. Customer preview: **http://127.0.0.1:3000/my-cards/consignment**. Browser validation added clearly labeled SAMPLE records; the initial unknown-fee and partial-settlement examples remain available. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

See [SETUP-PROMPT-5.md](SETUP-PROMPT-5.md) for the demonstration, CSV contract and hosted checklist. Migration 005 has run locally only. Real customer/staff authentication, hosted RLS/Storage delivery and expiry, staging restart/restore and real-phone cache behavior remain unverified. Browser CSV paste/review was exercised; the native file picker was not. Lists are bounded to 300 items, 500 customers and 50 import batches; larger historical pagination/reporting is not implemented. Imports can update existing financial records, so corrections are explicit audited item/settlement operations rather than a bulk rollback. There is no live Fanatics feed or payout integration.

GitHub upload remains pending write-capable authentication; no login or push was retried without changed access. All six public gates remain false, Shopify Draft products and the three inventory pools are unchanged, and custom Northside loyalty remains selected with no paid plugin. Prompt 6 was subsequently authorized and implemented locally; see the current handoff above.

## Prompt 4 historical handoff

The user's “next prompt please” authorized grading after Prompt 3. No password reset or dashboard login was required. No cloud migration, deployment, email, live provider grading call, Shopify mutation, payment or paid plugin was performed.

Implemented:

- Saved staff intake and customer grading screens with unique physical-card IDs; default 500-cent examination rate, per-intake version/rate snapshots, full-intake subtotal from SQL, metadata, findings, customer notes, images and per-card result/certificate references. Three physical cards show $15 examination subtotal, with external charges unquoted.
- Editable owner/admin rate and status configuration; canceled/on-hold/exception paths; immutable milestone and private audit history with actor/source/time/reason; optimistic version checks. Rate changes and intake/import creation serialize so an approved import cannot mix rates. All grading milestones are Northside recorded; no provider verification or turnaround promise is invented. PSA is configured and BGP remains internal/unconfirmed.
- Authenticated submit/return requests at Awaiting customer decision, persisted once without implying physical shipment/receipt/return or charge authorization. Receipt contacts can predate online activation. Hashed, expiring receipt codes grant no access until independent staff receipt/identity review approves a verified Shopify account for that case only.
- Shared staff-only batches with references, carrier/tracking, selected-card event propagation and partial returns/exceptions. Customer SQL/service scopes exclude other owners, batch details/totals and private reasons. Live claimed-case file downloads reauthorize ownership before short-lived Storage signing; uploads use existing validation and audit successful attachments.
- Mapped and bounded CSV intake, saved row preview, exact customer IDs, permanent source/external IDs, reviewer confirmation, atomic deduplication and safe reversal before later activity. Reversal preserves events and external IDs. Sanitized template supplied; exports neutralize spreadsheet formulas.
- Separate examination reference records: verified owned/claimed Shopify order links never invent a payment or copy order revenue; staff external payment references include source/date/amount and reject duplicate references. No order ledger write, points, voucher or grading charge is generated.
- Durable, explicitly fictional local grading workspace using the same services/RLS against ignored PGlite filesystem storage. Fixture route is loopback/non-production only and denies cross-origin writes. Production cannot enable it. Original in-memory shopping demos remain separate.

Validation on this Mac:

| Check | Result |
| --- | --- |
| Build, typecheck, lint | PASS with compatible existing pinned versions |
| `pnpm test` | PASS: 58 total (3 policy, 24 Prompt 2, 18 Prompt 3, 13 grading) |
| Actual SQL/service grading tests | Intake IDs/$15 snapshot, future-rate preservation, shared privacy/partial returns, decision eligibility/idempotency, denied customer/editor/read-only writes, receipt claim review, CSV validation/deduplication/reversal, payment separation/verified claimed-order ownership, formula-safe export, file ownership and close/reopen persistence |
| Production HTTP smoke checks | PASS: 39 total (14 original, 9 auth, 10 commerce, 6 grading). Production fixture API 404, private grading 401 without session, cross-origin mutation 403, no-store shells; all future/public gates remain off |
| Local HTTP / browser | Same-origin sample intake and image attachment saved; customer return request persisted as Return requested; switching to B displayed only B's cards. Sanitized CSV preview prepared through the API, then its saved row review and confirmation exercised in the browser. Sample cross-origin POST denied with 403 |
| Desktop / phone inspection | Desktop 1280px and customer phone 390px inspected; no horizontal overflow measured at 390px. Sample labels and examination-only subtotal visible. Fixed a wrapping import-table header. No error overlay in the final inspected flows |
| Files / secrets | Local database under ignored `work/`; only `.env.example`, no real credential file. Server credential configuration names absent from client JavaScript. No Shopify product, stock or fulfillment changes |

Concrete fixes: corrected local fixture request validation for Next's internally normalized hostname while keeping a strict loopback Host/origin check; removed stale “no persistent edits” copy; used SQL for complete intake totals; separated legacy consignment presentation from current grading status; allowed verified approved claimants' owned Shopify order links; serialized rate changes with import/intake creation; fixed test typing and a narrow table header.

Staff demonstration: **http://127.0.0.1:3000/staff/grading** → New intake → save three SAMPLE cards → Cards → findings/status/image → customer decision → shared batch/selected return → Imports preview/review/commit/reverse. Customer demonstration: **http://127.0.0.1:3000/my-cards/grading** → Sample collector A → a card awaiting decision → request submit/return → switch to B to verify isolation. The original initial sample may already show a decision from validation; staff can append an audited correction to Awaiting customer decision to repeat the demo. Details, receipt claims and exact hosted checklist: [SETUP-PROMPT-4.md](SETUP-PROMPT-4.md).

Exact local start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

Remaining external checks: apply migration 004 with earlier migrations to hosted Supabase; verify real staff/customer sessions, claims, private Storage uploads/download expiry, actual owned Shopify order linkage and hosted restart/backup/restore on a private staging environment. Actual phone authentication/Storage and native CSV file-picker interaction were not verified. Operational lists are bounded; larger-list pagination/reporting and provider status/payment imports are not implemented. Live grading APIs are optional and absent. Local filesystem storage is for samples only and requires one preview process per directory.

GitHub upload is still pending write-capable authentication: the previously connected account lacks push permission. No login was retried. All six gates remain false; Shopify Draft products and the three inventory pools are unchanged. Custom Northside loyalty remains selected with no paid loyalty plugin. Prompt 5 was subsequently authorized and implemented; see the current handoff above.


## Prompt 3 historical handoff

The user said “continue” after the Prompt 2 local handoff; Prompt 3 was announced and implemented next. Account password resets were not needed for this local work. No dashboard login, provider installation, cloud migration, deployment, Shopify product publication, stock change, fulfillment change, payment, staff email or paid loyalty plugin was performed.

Implemented:

- Server-only Shopify Storefront catalog, collection browsing, escaped search/category filters, cursor pagination, product/variant details and online availability. Public products come exclusively from Storefront; missing access and empty Draft catalogs have separate honest states. Fixtures never substitute for live data.
- Typed cart services for add/update/remove, authoritative Shopify amounts/discount applicability, aggregate quantity and stock rechecks, guest and verified-customer buyer identity, and fresh Shopify-hosted checkout URLs. Browser prices, raw cart IDs, buyer tokens and customer IDs are rejected. Cart and raw line identifiers stay off the client; encrypted durable cart handles enforce bound customer ownership. Public cart/checkout routes remain disabled by the purchase gate.
- Existing preview preserved and improved: URL-backed search/category/page survives product navigation, two sample pages, an explicit sold-out sample variant, sample order history behind sample sign-in, and a detailed fixture integration-health page. All merchandise, prices, customer records and order states remain labeled examples.
- Verified Customer Account profile/order history with pagination, customer-ID binding from the authenticated provider response, and local order reads protected by both server ownership filters and actual RLS. No email matching or cart-based order claims. Logout clears cart and campaign cookies too.
- Migration 003 introduces a separate least-privileged commerce role, cart storage, customer mappings, durable jobs, current order snapshots, immutable order ledger and consented opaque campaign references. Only Northside is a production tenant; the second tenant and all test orders are test-only.
- Raw-body webhook HMAC, exact shop/topic checks, bounded input, receipt/job transaction and delivery deduplication. Bounded worker CLI uses leased jobs, crash recovery, retries and per-order locking before reading current authorized Shopify state. Refund/cancellation state survives late paid notifications. A checkout return never produces a paid order.
- Redacted staff integration status; pinned 2026-07 config; same-organization Admin credentials require verified eligibility, and installed OAuth requires an unexpired grant from a supported external installation/token-management path. No legacy permanent-token assumption. Optional campaign consent records first/latest eligible opaque references for Shopify cart attributes without personal URL data.

Final local evidence:

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | PASS; production build includes all new routes |
| `pnpm test` | PASS: 45 total — 3 policy, 24 Prompt 2, 18 Prompt 3 |
| Storefront/customer/Admin contract tests | Mocked provider responses exercise unavailable/draft/zero/unknown stock, quantity aggregation, tampered prices/identity, expired cart, line ownership, guest/customer checkout, URL allowlist, version/config/IP checks, provider errors, order scope and Shopify financial totals |
| Actual SQL/service tests | Migrations 001+003 run on PGlite with duplicate receipts, refund-before-paid convergence, immutable ledger, stale-state refusal, retry/lease/crash recovery, old-worker rejection, customer/tenant isolation, role separation, encrypted cart ownership/expiry and consented first/latest references |
| Production HTTP smoke scripts | PASS: 33 checks — 14 original, 9 auth, 10 commerce; no fixtures, no-store, future routes absent, private records denied, all cart mutations gated and unconfigured webhooks not acknowledged |
| Browser inspection | Desktop 1280px and phone 390px; search/category→product→back retained values; sold-out sample button disabled; sample quantity 2 showed $170 example subtotal; signed-in sample order history and health screens inspected. Production catalog and order-history disconnected states inspected. No horizontal overflow on inspected screens and no error overlay during those flows |
| Client bundle / working tree | Server credential configuration names absent from `.next/static` JavaScript; only `.env.example` exists; `git diff --check` clean |
| Public Shopify discovery | Actual unauthenticated endpoint read confirmed `https://shopify.com/103967392113/account/customer/api/2026-07/graphql`; this does not prove a customer login or API grant |

Concrete fixes from review: removed raw cart and line identifiers from client projections, rejected browser price/identity fields, prevented checkout/update from creating an accidental replacement cart, bound authenticated checkout to its customer, retained refund state during stale deliveries, recovered expired worker leases, clamped invalid sample page numbers, removed inaccurate live staff/demo-cart labels, and clarified real versus sample order-history copy. Existing compatible dependency versions were preserved; no new dependency was needed.

External gaps are explicit in [SETUP-PROMPT-3.md](SETUP-PROMPT-3.md): hosted migrations/roles, real OAuth/profile/orders, actual channel access and a separately approved selected test catalog, installed Admin access/rotation, real guest/customer checkout and buyer IP, webhook delivery and scheduled worker, Shopify cart-to-order campaign preservation, and fulfillment routing across the three distinct pools. No scheduler is deployed. The installed-OAuth option intentionally relies on an external supported token-management path; that installation/rotation is not implemented or verified here. Browser emulation is not real-phone checkout evidence.

All six gates remain false: purchases, loyalty earning, loyalty redemption, scanning, aisle navigation and pickup. No points/vouchers were issued. The order ledger is financial state, not the future loyalty allocation engine. Retail, breaker and excess pools and all Draft products remain unchanged.

GitHub upload remains pending the previously identified access issue: Git lacks HTTPS credentials, and connected account Cookarelli has no push permission for NorthsideCollectibles/northside-app. No repeated login attempt or password request was made. Follow SETUP-PROMPT-2.md when account access returns. Local preview: **http://127.0.0.1:3000**. Exact start command:

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

Prompt 4 was subsequently authorized and implemented; see the current handoff above. External verification remains unfinished even though Prompt 3's local implementation is complete.

## Prompt 2 historical handoff

User authorized Prompt 2 and supplied Supabase project `zuqktfohxqzkzumtqibg` and Vercel project `northsidecollectibles/northside-app`. GitHub is connected as Cookarelli, which lacks write permission. User cannot sign in until a password reset; no reset is needed to keep using the local preview. Cloud upload/configuration are deliberately waiting. No password reset, migration, staff email, live customer login or deployment was performed.

Implemented:

- Versioned Supabase SQL migrations for all Prompt 2 entities, Northside-only production seed, compound tenant/customer/actor foreign keys, immutable ledger/rules/events/audit records, and role-based RLS.
- Separate least-privileged runtime and auth SQL roles; verified opaque sessions become transaction-local database context. Runtime cannot read provider tokens; auth role cannot read operational cards. No browser-chosen tenant/customer/role.
- Shopify confidential OIDC login/callback with openid-client, PKCE/state/nonce, issuer/audience/expiry/signature validation, one-time encrypted attempts, safe redirects and HTTPS-only real auth.
- Supabase invited staff email auth, verified getUser checks, active memberships/roles, owner bootstrap command and restricted invitation UI/API. No public staff signup or hardcoded production admin.
- AES-GCM server token encryption, Secure/HttpOnly session cookies, absolute expiry, locked token refresh, durable local logout, Origin checks and browser cache protections.
- Authenticated card/status/file/export services; audited staff status append; private Storage migration, restrictive browser-role policy, owned 60-second signed downloads, bounded staff uploads. No private notes or batch totals in customer projections.
- Existing fixture UI preserved; production account/cards/staff surfaces have honest disconnected states. All purchase/loyalty/in-store gates remain off. Form spacing fixed after browser inspection. Existing source formatting normalized for readability.

Final local validation:

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | PASS |
| `pnpm test` | PASS: 27 total (3 policy + 24 Prompt 2) |
| PostgreSQL/service privacy tests | Actual migration and server services run on PGlite; shared batch, cross-tenant/forged IDs, independent RLS, role separation, status audit, files, CSV, session expiry/refresh/logout and immutability pass |
| OIDC contract tests | Real openid-client verifies locally signed tokens; wrong issuer/audience/nonce/expiry/subject/signature/state rejected. HTTPS provider responses are mocked |
| Storage SQL test | Real restrictive policy applied to a local minimal Storage schema; anon/authenticated direct access denied despite a broad unrelated policy |
| Production smoke scripts | PASS: 14 original checks + 9 auth checks; no private data without session, cross-origin logout denied, callback without attempt denied, login requires POST, disconnected auth UI disabled |
| Browser | Staff sign-in desktop and disconnected Account at 390px inspected; no horizontal overflow; original fixture account → grading journey still works; no browser warning/error entries observed |
| Client bundle scan | No server encryption/database/Shopify client-secret/Supabase secret configuration names in `.next/static` JS |
| Shopify public discovery | Externally read successfully; issuer `https://shopify.com/authentication/103967392113`, RS256/S256 and confidential client support confirmed. This is not a customer login test |

Dependencies added and pinned: openid-client 6.8.8, Supabase JS 2.116.0, pg 8.23.0; local test engine PGlite 0.5.8, tsx 4.23.13, Prettier 3.9.6. Hosted schema/roles/TLS/pooling, real Supabase Auth/Storage delivery, actual Shopify OAuth/refresh/logout and real-device cache behavior remain **unverified**.

Remaining external work: after account access returns, follow [SETUP-PROMPT-2.md](SETUP-PROMPT-2.md) to upload GitHub, inspect/apply Supabase migrations, privately configure roles/secrets and HTTPS callbacks, bootstrap an invited owner, and run the listed external checks. Do not claim those checks passed. Prompt 3 was subsequently authorized by the user's “continue”; see the current handoff above. [AUTH-AND-PRIVACY.md](AUTH-AND-PRIVACY.md) records the exact security path and limits.

Changed/new areas: `supabase/migrations`, `lib/server`, `app/api/auth`, `app/api/private`, staff login/confirmation pages, live account/cards/staff components, privacy guard, invitation component, tests, migration/bootstrap/smoke scripts, environment example and documentation. All code is saved locally; GitHub upload remains blocked by authentication/permissions.

## Prompt 1 historical evidence

## Running preview

URL: http://127.0.0.1:3000

Exact command on this Mac (also works when Node is absent from the normal shell PATH):

```sh
cd /Users/northside/Documents/Codex/2026-09-12/read-northside-app-codex-prompts-md/outputs/northside-app && ./scripts/preview.sh
```

The supplied Desktop folder contained only the prompt document. A fresh isolated project was created in this task's outputs; no existing project was overwritten. The original prompt is copied in full. Supplied GitHub repository https://github.com/NorthsideCollectibles/northside-app returned no refs (empty) on inspection and is configured as origin. The user authorized pushing the completed Prompt 1 project to origin/main. Local implementation commit: 0e06cdb. Push attempted but blocked: Git has no HTTPS authentication on this Mac, and the connected GitHub account reports pull=true, push=false for this repository. No remote files or refs were changed. Sign Git into an account with repository write access, then run `git push -u origin main`.

## Implemented

- Responsive Home, Shop/search/category, product details/sample variant, local demo cart quantity/remove, Breaks and detail, My Cards grading/consignment tabs, Rewards, Account and server-isolated staff preview.
- Five mobile navigation items; Rewards on Home and Account. Guest and fictional signed-in Home, sample account switching, per-card timelines, scheduled break, configurable sample Rookie/Vet/HOF/GOAT thresholds and sample wallet.
- Typed commerce, identity, grading, consignment, breaks and first-party Northside loyalty boundaries; server-only fixture and disconnected implementations.
- Explicit non-production fixture opt-in, production denial, honest disconnected states, nonexistent live checkout/redemption operations and disabled public purchases/earning/redemption/scanning/aisles/pickup. Staff route is development fixture-only, not an authenticated operational portal.
- User-supplied clean blue Northside SVG used intact, at original proportions. Blue/near-black/white brand tokens and derived readable interface colors. Square app icon composes supplied artwork, not a replacement logo. All merchandise art is labeled sample illustration.
- Dynamic pages, no-store response headers, no service worker/storage of private data, responsive metadata and foundational manifest. Node deployment model; PWA install/offline/device verification deferred to Prompt 9.
- AGENTS.md, README, product specification, architecture, integration input inventory and this status. All ten stages and global requirements preserved.

## Validation evidence

Executed on this Mac with Node **24.19.0**, pnpm **11.19.0**. Pinned Next **16.3.5**, React/React DOM **19.3.0**, TypeScript **6.0.3**, Tailwind **4.3.3**, Radix tabs **1.1.21**, ESLint **9.39.5**. Exact transitive resolution: pnpm-lock.yaml.

| Check | Result |
| --- | --- |
| `pnpm build` | PASS, production build compiles/types all requested routes and manifest |
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS, no warnings |
| `pnpm test` | PASS, 3 policy tests: production fixture denial, explicit local opt-in, all six public gates false |
| `node scripts/production-smoke.mjs` against port 3001 | PASS, 14 checks: 7 customer pages with no fixture records and no-store; staff/sample details/scan/aisles/pickup 404; valid standalone manifest |
| Production with `NORTHSIDE_FIXTURES=1` | PASS, request did not enable fixtures |
| Desktop browser, 1440×1000 | Inspected Home, supplied logo, navigation and composition; sample Home/account flow and keyboard-operated card tabs verified |
| Mobile browser, 390×844 | Inspected Home, card timeline, rewards and controls. Measured 390px document width on Home/cart/shop/product/break detail/staff/rewards/account; no horizontal overflow |
| Shopping controls | Search narrowed to basketball; sample add-to-cart; quantity 2 produced example $170 subtotal; remove produced empty cart; checkout remained disabled |
| Account/cards | Sample sign-in → signed-in Home; grading/consignment tabs; ArrowRight selected Consignment; leaving sample account removed timeline access |
| Rewards / breaks / staff | Editing Vet draft to 1500 displayed example $1,500 threshold; redemption disabled; break detail showed example CDT date and disabled purchases; staff showed empty Draft catalog explanation and disabled flags |
| Browser console | No warning/error entries observed during tested flows |

Concrete issues fixed: TypeScript 7 rejected by TypeScript ESLint (pinned compatible 6); ESLint 10 rejected by current React plugin API (pinned compatible 9); pnpm script-time reinstall behavior fixed through project workspace setting; initial lint warning removed; Next development badge overlapping mobile Home removed; supplied logo replaced temporary slot and stale missing-logo text removed. Initial sandbox build could not bind its internal worker port; authorized local build outside that restriction passed. This is an environment limitation, not an app build failure.

## Honest limits / unchanged systems

No real customer authentication, database, persistent operational records, order history, Shopify catalog/cart/checkout, webhooks, discount issuance, Fanatics feed, grading feed, stream destination, notification delivery or marketing connection is verified. No Shopify products, inventory pools or fulfillment settings were changed. No domain/hosting deployment or paid loyalty plugin was added.

Fixture merchandise, prices, dates, customer records, balance and tier values are visibly examples. Cart/account/tier edits are in memory only. Points are not cash or consignment payout. No live earning/redemption until Joey approves rules and external checkout tests pass. Real store/show dates, break URLs, “BGP” identity, Fanatics data coverage, real photography and operational setup remain inputs. Logo was supplied and is no longer a blocker.

No blocker remains for the local Prompt 1 deliverable. The separately requested GitHub upload is blocked by missing write-capable authentication, as recorded above. Browser emulation does not establish real-phone installation, camera, push, checkout, OAuth or accessibility certification. Those integration/device checks belong to later stages.

## Stage ledger

1. **Complete locally** — project / preview / documentation.
2. **Implemented and locally tested; external verification pending** — Supabase persistence, Shopify identity, staff auth and privacy isolation.
3. **Implemented and locally tested; external verification pending** — published Shopify catalog, cart, accounts, paid-order webhooks/reconciliation; purchases remain disabled.
4. **Implemented and locally tested; external verification pending** — persistent grading intake, customer decisions, shared batches, reviewed imports and examination references.
5. **Implemented and locally tested; external verification pending** — persistent consignment operations, reviewed imports, owned settlement information, disconnected Fanatics adapter and unsent partner data request.
6. **Implemented and locally tested; real economics inactive and external verification pending** — custom loyalty ledger/earning, Shopify issuance and recovery, wallet/tiers, staff controls, analytics and reconciliation.
7. **Implemented and locally tested; live purchases disabled and external concurrency verification pending** — saved break schedule, calendars/reminders, exact paid spot allocation, legacy evidence and review.
8. **Implemented and locally tested** — future eight-aisle map, QR/scanner and sample pickup design; public activation deferred.
9. **Implemented and locally tested** — PWA/static-only offline, notifications and marketing exports; real device/delivery verification pending.
10. **Implemented and locally tested** — release checks, deployment/backup/rollback handoff, staff/launch docs and native roadmap; actual hosted release remains waiting for configuration.

## Changed-file inventory

All files are new: root package/config/lockfile, AGENTS.md, README.md, copied Northside-App-Codex-Prompts.md; app route files, layout, manifest, not-found and globals.css; components/preview.tsx; lib/contracts.ts, lib/services.ts, lib/policy.mjs and both adapters; public/northside-logo.svg and app-icon.svg; scripts/preview.sh, policy.test.mjs and production-smoke.mjs; docs/PRODUCT-SPEC.md, ARCHITECTURE.md, INTEGRATIONS.md and STATUS.md. Generated dependencies/build files are ignored. No secrets are present in .env.example.

## Prompt 6 changed areas

New loyalty shared types, server ledger/discount/order/worker/redemption/reporting/API/fixture modules, wallet/staff component and routes, migration 006, worker/smoke scripts, four test files and reusable test fixture, setup/reconciliation/Marketing Hub documents and labeled JSON checkpoint. Existing commerce reconciliation now queues loyalty jobs; Storefront can apply an owned voucher behind disabled gates. Staff links, integration health, environment inventory, responsive styles and project guidance were updated. No dependency or provider configuration was added.

## Prompt 7 changed areas

New break types, schedule/calendar/purchase/commerce/worker/API/fixture services, public/customer/staff routes, shared client workspace, sample illustration, migration 007, worker/smoke scripts and 17 SQL/service tests. Existing general cart guard, order-job fan-out, home/account/staff links, responsive forms, environment inventory and project documentation were updated. Setup and before-sale checklist added. The requested design milestone reminder was created in this task. No new dependency, paid plugin or credentialed provider connection was added.

## October 3, 2026 — monorepo and local in-store integration

This existing application is preserved under `apps/customer` in Cookarelli/northside-app. Its original grading, identity/privacy, loyalty, commerce, engagement and disabled-public-feature boundaries remain in force. Additive `/in-store` routes provide an explicitly local-only fixture rehearsal for QR confirmation, basket/counter handoff and separate staff collection. The supplied Northside logo is retained. The rehearsal does not replace the existing customer-account or invited-staff identity.

The dedicated new Supabase project `nrsuosydvjqovrevmych` has all 13 original migrations plus a new additive trigger-search-path hardening migration; original source checksums are preserved. Remote readback found 111 customer tables with RLS, the private Storage bucket, and no security-advisor findings. Runtime role login provisioning, owner invitation, live Storage and Shopify verification remain pending. See root `docs/HOSTING.md` before configuring; prior project references in older entries are historical.

Integrated verification passed 261 tests, typecheck, lint (one root warning), and both Next production builds. Phone/iPad fixture browser journeys and the separately authenticated Mission Control HTTP simulation passed. Exact evidence and limits are in root `docs/VERIFICATION.md`; no live payments, inventory changes, store installs, customer notifications, deployment or feature activation occurred.

## October 16, 2026 — native Customer login Origin fix

Real browser verification exposed `invalid_origin` on the native Shopify login form. The global `Referrer-Policy: no-referrer` makes non-CORS form POSTs send `Origin: null`, as confirmed by an isolated loopback browser comparison. `/account` alone now overrides the policy to `same-origin`: native POSTs retain the exact Origin, while external referrers remain withheld. All callbacks, APIs and other pages retain `no-referrer`; strict server rejection of null, missing and foreign origins is unchanged. No wildcard origins, Referer fallback or host-header trust was added.

Regression coverage checks the account-only override and its precedence, plus null/missing/foreign rejection. This fixes the browser initiation boundary, not a claim that a real Shopify callback, token refresh or customer session has passed. Those remain subject to interactive provider verification. Purchases, POS writes, loyalty redemption and production workers remain disabled. No credentials, migrations, memberships or inventory changed.

The exact Headless callback and logout return URLs were subsequently registered with explicit user approval and verified after reloading Shopify's settings. Real email/code sign-in reached the callback but returned the generic `service_unavailable` response. A synthetic invalid-code token preflight returned `invalid_grant`; this supports client-authentication acceptance but is not a successful token exchange. Restricted-role customer/session creation passed inside an always-rolled-back transaction, with no committed diagnostic records.

Callback diagnostics now record only a fixed event, fixed stage and allowlisted symbolic error/OAuth/claim names. They never serialize provider messages, stacks, URLs, query parameters, authorization codes, tokens, response bodies or cause objects. Unknown values become `UNKNOWN`; getter/logging failures cannot change the existing fail-closed public response. Consumed codes must never be replayed, and state/nonce/PKCE/signature/issuer/expiry validation must not be weakened.

The exact OIDC library request returned `invalid_client` for a synthetic invalid code while a documented Basic request returned `invalid_grant`. Offline inspection confirmed the library encoded the UUID client ID's hyphens in the Basic username. The Shopify-only `configureOidc` adapter now uses [Shopify's documented](https://shopify.dev/docs/api/customer/latest) UTF-8 base64 `client_id:client_secret` Authorization header, includes body `client_id`, and removes body `client_secret`. The corrected library request reaches the expected `invalid_grant` for a synthetic code; no real code was reused. Tests cover authorization and refresh grants, UUID punctuation, reserved secret characters and unchanged rejection of bad state, nonce, issuer, audience, signature and expiry. A fresh successful real callback/session is still required before claiming customer authentication passed.

The compatibility adapter and fixed-category diagnostics passed independent review, TypeScript, lint (one existing root warning), all 308 tests, both configured builds and scans of 36 browser artifacts against actual server credentials. No client secret, authorization header or OAuth code was printed or added to the browser bundle.

## October 16, 2026 - subject-type compatibility diagnostic cycle

The user approved a further focused cycle. Exact, allowlisted diagnostics identified a subject-type failure during token validation; no subject value or provider payload was logged. The new Shopify-only grant wrapper keeps standard string-subject processing and permits only a positive safe-integer numeric subject as an explicit provider compatibility exception. It independently verifies the original, untouched RS256 token with pinned JOSE, trusted discovery JWKS, required issuer/audience/expiry/issued-at claims, exact login nonce, authorized-party rules and time checks before canonicalizing the numeric subject. Unsupported authentication-time policies fail closed. This is not a relaxation to arbitrary subject types or unsigned decoding.

Each grant has isolated, bounded response capture and manual redirects; cached configuration cannot share captured identities across requests. Refresh remains bound to the stored canonical subject. Original ID tokens remain encrypted server-side for logout. Independent review required preserving source client metadata in the isolated configuration; that correction and authorization/refresh policy regressions are included. Signed-token tests cover invalid types, unsafe numbers, forgery, issuer, audience, nonce, authorized party, timestamps, response shape and distinct concurrent identities. A fresh deployed callback and persistent customer session remain pending at this source checkpoint. Commerce, POS writes, redemption and production workers remain disabled; no database reset, role changes, migration changes or merge occurred.

Verification passed TypeScript, lint (the existing root warning only), 340 tests, both configured builds and actual-credential scans of 36 browser artifacts. An initial root test timeout under concurrent build load passed on the complete isolated rerun; no test timeout or assertion was weakened.

## October 16, 2026 - real refresh and provider logout verification

The protected Customer preview at `0eea16ffd458ec44877f367af18e36a8804288f8` completed a real Shopify callback, persisted the customer session across reload, and loaded the provider profile. A separately reviewed, restricted-role diagnostic made only the unique active pilot session's token refresh due. The application's normal refresh path then passed: encrypted token payload changed, token expiry advanced, customer subject stayed identical, refresh credentials remained present, and the original session lifetime did not extend. No tokens, customer identifiers or credential values were logged.

Customer account Sign out now submits the existing same-origin native POST provider-logout route, which revokes and erases the local session before redirecting to the discovered Shopify logout endpoint. Staff and finish-local-sign-out behavior remain local. A per-document BroadcastChannel source marker prevents this page's own privacy listener from interrupting the native POST; other tabs, legacy messages, storage locks and back/forward restoration protections retain their fail-closed behavior. Independent review and a real two-tab browser regression with a delayed logout response passed: the initiating page reached the provider destination while the other private tab locked.

Verification passed 342 tests (84 root, 241 customer, 17 customer script checks), both TypeScript checks, lint (one existing root warning), both configured builds, and actual-credential scans of 37 browser artifacts. Hosted provider logout, durable revocation and back-button privacy remain pending at this source checkpoint and must be recorded in the current ignored pilot readiness report after deployment. Purchases, POS writes, loyalty redemption and production workers remain disabled. No database reset, migration, staff-role change, production publication or merge was performed.


## October 29, 2026 — commerce continuation

Committed cart ownership now precedes buyer-bearing Shopify calls, including
lost-response cases; verified Customer Account IDs establish ownership before
cart mutation. Checkout consistency checks and canonical financial-state
validation were strengthened. Joined SQL/provider-fixture coverage brings the
suite to 416 passing tests. Lint/typecheck, zero-advisory dependency audits and
all three webpack production builds pass. Default Turbopack is blocked by
port-binding EPERM. Current production smoke execution was blocked before
server start by automatic approval-review capacity; prior smoke results are
not reused as current success. No real Shopify payment or hosted delivery passed.

The staff development-store guest checkout still needs an isolated test customer
identity/cart/order realm before authenticated end-to-end test purchasing can
be claimed. Live purchases, the metadata-only public receiver and disabled
workers remain unchanged. See [the continuation report](../../../docs/commerce-continuation-20261029.md) for exact changes, evidence and blockers.


## October 29, 2026 — local scan-to-cart continuation

Receipt status and deployed Customer/Mission Control Vercel authentication are
**UNVERIFIED**, neither passed nor failed. External polling is stopped at the
user's request. Existing observations above are historical.

Implemented a strictly parsed scan-add contract using the existing encrypted
cart and registry architecture: fresh registered-variant/publication/approved
retail checks, reviewed-price comparison at both provider reads, aggregate stock
validation and unchanged break-cart policy. Nine new local acceptance tests pass.
Purchase/scanner gates and every disabled processor/worker remain off. No external
requests, deployment, actual payment or inventory writes occurred.

Final checks: 292 customer tests pass; 131 other tests pass and two loopback
listener tests fail with sandbox EPERM. Lint/typecheck and all three webpack
production builds pass. Full pnpm test is not green. Authenticated development-store
order isolation, installed POS handoff and live loyalty acceptance remain incomplete.
See [local commerce report](../../../docs/local-commerce-20261029.md) for changed files, exact limits and remaining verification.


## October 29, 2026 — customer scan, shopping list and unpaid register handoff

Implemented the local customer journey at `/scan` and `/cart?inStore=1`, reusing
the existing scanner/registry/Storefront reader and shared cart quantity controls.
The encrypted, owner-bound list revalidates variants, price and stock, supports
quantity/removal/subtotal, and freezes an unpaid expiring QR/reference for
authenticated staff-assisted register entry. Cancellation revokes the reference.
Existing checkout ownership safeguards and 41 pre-existing changed files were
preserved on `feat/customer-scan-handoff-20261029`; no commit was created.

Independent local validation: **440/440 tests**, root/customer lint and typecheck,
Customer/Control/Webhooks production builds, and the 122-client-artifact scan pass.
One existing root lint warning remains. Loopback test restrictions were resolved
with local-only execution. Browser barcode, actual saved QR image, cart editing,
unpaid handoff, staff retrieval, cancellation, unknown/sold-out/duplicate handling
and 390px/820px layouts were checked. Physical devices and hosted use remain
unverified. No external check, provider/inventory write, deployment, role change,
production payment or worker activation occurred. Production scan gates stay off.

See `docs/customer-shopping-20261029.md` at the repository root for the exact
isolated local launcher, fixture codes, staff sign-in, validation and blockers.

## November 2, 2026 — Phase 6 QA remediation and commerce readiness

Resolved the four failed Phase 5 features within local verification scope:
rejected product documents and HEAD requests now return strict 404 before
streaming; unsuccessful show reads have an unavailable state and fresh GET
retry; photo dialogs have unique names, initial/return focus and explicit Tab
wrapping; customer utilities, unavailable pages, offline assets and the separate
in-store rehearsal/pilot use the approved navy/blue/white presentation. The
collection skeleton is scoped to the listing. The PWA public cache version was
updated while retaining its exact six-asset allowlist and private exclusions.
Staff, Hobby Key, Shopify/API/auth contracts and every commerce gate remain
unchanged. No backend service, migration, payment, inventory or reservation
implementation was modified.

Independent final checks pass: **456 unit/service tests** (133 root, 19 customer
script, 304 customer application), root/customer typecheck and lint (one existing
root warning), Customer/Control/Webhooks webpack builds, and a 129-artifact
client configuration scan. The production-mode loopback wrapper passes **150
case groups**: all 138 original cases with their scripts/assertions unchanged,
plus 12 new remediation cases. All 29 read-only checks pass. An initially invalid
new HTTP assertion for a client-computed CSS class is retained as a failed
checkpoint; reviewed HTTP status/payload checks and separate rendered-DOM theme
proof now pass. It was not used to weaken the strict 404 or privacy contracts.

Browser checks cover 20 measured CSS reflows at 320–1440px, Account skip focus,
both dialog Tab directions, Escape/Close focus return, zoom, exact sample scan
variant/SKU, unavailable variants, cart totals, and an explicitly UNPAID handoff
that was canceled. Two synthetic QA photos were confirmed only in an isolated
sample database, with owner access and other-owner denial; no exam was published.
The controlled sample-server outage and browser Back showed only the updated
generic offline page, with no wallet or private records. These are desktop
webview checks, not physical iOS/Android or screen-reader acceptance.

All 47 features are inventoried with routes, services and tests in the task's
`outputs/phase6/` review package: **27 verified locally, 12 blocked, 8 implemented
but unverified, 0 failed**. Live catalog/identity/checkout, hosted private files,
approved loyalty economics, provider sync/delivery, reservation/POS capability
and physical-device acceptance remain separate. Missing configuration in the
scrubbed test runtime does not establish a current hosted provider outage.
The release recommendation remains **NO-GO for public/transactional release**;
the local remediation is ready for review. No deployment, real order/charge,
live inventory/customer change, auth bypass, operational worker or scheduler
activation occurred. Owned app servers were stopped. Earlier pending work is
preserved on `codex/phase6-qa-remediation`; no commit or push was made.


## 2026-11-04 native customer MVP - local implementation; release acceptance pending

The separate Expo customer app now implements approved published Shopify catalog/search/detail, camera/manual barcode lookup, read-only customer wallet, existing profile/orders/service/break summaries, and authenticated deletion-request initiation/status. Existing web purchase, loyalty, notification and pickup flags remain unchanged. The three inventory pools and Draft products are untouched. New backend adapters intersect explicit Shopify collection approval with current Storefront evidence and omit quantities/internal locations; private reads retain the existing customer identity/session/RLS boundary. Deletion requests remain pending until a reviewed operator process fulfills them; no customer account was deleted here.

Local verification:79 native tests,330 customer TypeScript tests,19 customer script tests,256 root tests (including129 W02 cases),6 pilot tests, typechecks/lint,18 local PGlite migrations, Expo Doctor/dependency checks, local-only Shopify2026-07 schema validation and both Hermes exports pass. Independent review and evidence are retained in this task's MVP deliverables. Physical iPhone/Android and pixel-level browser QA are BLOCKED by missing signed builds/device tooling and unavailable browser controls. Live Shopify/staging, company policy/support/deletion web access, deletion fulfillment, hosted concurrency and store review remain unverified. No production activation or store submission occurred. See NATIVE_CUSTOMER_MVP.txt and the task outputs/MVP_MANUAL_QA_MATRIX.csv for behavior and remaining acceptance.


## Native release QA / store compliance audit — 2026-11-04

Release decision: HOLD. Four source findings were fixed in the isolated customer
native app: foreground absolute-session expiry now clears credentials/private
snapshots (including resume and exact-deadline races); stack screens respect the
bottom safe-area inset; explicitly requested/scanned variants never silently
substitute another sole variant; privacy wording distinguishes first-party
analytics from documented Android ML Kit diagnostic/installation data.
Seven focused regressions were added. Independent final checks passed 697 unique
tests (86 native, 256 root, 330 customer, 19 customer scripts, 6 pilot), native/
customer/root typechecks, customer lint, Expo Doctor/SDK/frozen locks, 18 disposable
local migrations, offline Shopify schema validation, both native Hermes exports
and disposable-copy supported Next Webpack build. Default Turbopack copy/symlink
limitation remains documented. No signed archive/device/provider acceptance claimed.

User confirmed approved deployment details, sanctioned reviewer identity and devices
are not yet available. Existing customer pilot public mobile info redirects to
Vercel SSO; no approved production API origin is configured. Physical iPhone/Android,
real Shopify login/orders/catalog/ledger/scans, signed SDK/privacy/permission proof,
company policy/support/external deletion resources, monitored deletion fulfillment,
retention/logging facts, actual store screenshots and final metadata/disclosures
remain blocked or unverified. No legal policies, contacts, retention periods,
reviewer credentials or positive scan mappings were invented. Company review and
explicit release approval remain necessary after blockers resolve.

Native docs/RELEASE_QA.txt and this task's RELEASE_* outputs contain the evidence,
51-row PASS/FAIL/BLOCKED/UNVERIFIED matrix, reviewer runbook and blocker list. No
production deployment, hosted migration, store submission, customer deletion,
purchase/redemption/notification/pickup activation or Shopify mutation occurred.
All prior STATUS bytes were preserved; only this required audit note was appended.


Final release QA metadata supplement: production Screen headers no longer show the
non-production PREVIEW badge. Development/preview labels remain. One additional
regression passes (87 native, 698 unique tests with unchanged backend/root results).
This fifth source correction changes neither configuration nor dependencies.
Physical, provider, signing, policy and store acceptance remain on HOLD. No release
or store submission occurred. The earlier 697 count records the preceding run;
698 is the final candidate aggregate after this correction.
# November 10, 2026 — Prompt 3 backend

Applied the two native session/privacy migrations and the request recovery/privacy
leaf individually to designated nonproduction project nrsuosydvjqovrevmych. Both
ledgers have 20 matching entries; six native tables are empty, RLS enabled and
auth-only. Original migrations, credentials and business gates were preserved.

The protected customer Preview was rebuilt and its stable alias updated after
source/hash and HTTP checks. Request retries preserve uncertain submissions;
acknowledged saves survive history-refresh failure; rejected claims cannot report
pending; read-only staff cannot read private notes. Both request sign-in return
paths were verified in the rendered phone/desktop preview. Focused tests: 151
passed, plus TypeScript/lint and local/hosted customer builds. One marked SAMPLE
inquiry recovered exactly once across hosted SQL transactions; its outbox is
unsent. This does not establish HTTP/native end-to-end acceptance.

Public staging ingress still needs the baseline's separate operator review.
Real account isolation, bounded hosted test-sink rehearsal and signed-device
acceptance remain pending. Terms and the 105% total-hammer proposal stay pending;
DRAFT products, Shopify and production were unchanged. The current iOS preview
remains interface-only. See PROMPT_3_BACKEND.txt in the November 9 output folder
and NATIVE_MOBILE_AUTH.txt for evidence, exact scope and prerequisites.


## November 12, 2026 — local source preservation and current project map

Prompt 1 preservation verified the active source as this `northside-home` worktree on
`codex/ios-preview-prerequisites-20261111`; the November 4 chat directory is a historical
implementation/evidence location. Native `apps/mobile`, customer web/backend `apps/customer`,
and operator `apps/control` share this repository. Northside HQ is a separate marketing
repository. The separate current Shopify theme is the October 29 `northside-horizon-theme`
workspace. No clone, branch replacement, pull, reset, stash, clean, push, merge or release
was performed.

Before editing, eleven existing repository/worktree states were saved locally with
staged/unstaged binary patches, original Git indexes, manifests and 621 checksum-verified
source files. Recovery patches reapplied successfully to independent indexes. The private
recovery root is `/Users/northside/Documents/Codex/2026-11-12/files-pasted-by-the-user-northside/work/private-recovery/20261112T191435Z`;
its permissions are private and it is outside this repository. Credentials, local environment
files, dependency stores, signing files and customer records are excluded from source commits.
The coherent existing package/lockfile changes are checkpointed together; unrelated Control
UI, generated Next type declarations and temporary native probes remain untouched.

The owner confirmed that iOS build 5 is installed. Fresh EAS reads match finished internal
0.1.0(5), build `a025da77-37f9-4d19-8c7d-3b1a2458d37a`, source `3543f1e31297e9de22749b0f5e4d78cdeebc38f9`.
This does not establish new physical-device or handheld acceptance. Fresh public native
barcode/SKU reads pass for the original six control variants; their UPC strings and Monopoly's
two URL mappings are retained. The pre-existing Allure addition remains separate from the
six-product control test and has not been removed or used to explain their scanner results.

The native API alias still selects READY Preview `dpl_2K494ucBP19H15caJ8LK1oKehFAK`.
Before the current test/documentation edits, 609/611 supplied source hashes matched this
worktree; the other two were documentation. A deployment Git SHA was not returned, so no
Git-commit parity is claimed. Customer/control Vercel production still point to October 3
builds, with only Preview-target environment metadata returned. The public company domain
still serves Square/Weebly and `/app` returns 404. The intended Shopify draft209248715121
remains UNPUBLISHED. Draft/local checksum comparison found527 matches,3 JSON byte differences
(one settings document semantically equal), and2 remote-only app-page files. Those five remote
versions were saved separately in private recovery; no theme upload or domain cutover occurred.

Corrected two stale verification assumptions in `tests/checkout-test.test.ts` and
`scripts/commerce-smoke.mjs`: limited six-variant purchasing reaches configured commerce
validation, so forged input is rejected400 and an unapproved variant403 before provider access.
Missing private configuration fails closed503. The public route and activation policies did
not change. The smoke documents its scrubbed loopback prerequisites.

Fresh checks: customer application427/427; script21/21; native259/259. Root Vitest initially
passed296/297, with one socket-dependent worker timeout in the sandbox; all8 worker-file tests
passed outside that sandbox on the focused rerun. Root/customer/native TypeScript passes;
root/customer lint passes with one existing unused-variable warning. The separate customer
production Webpack build passes, as do14 actual loopback HTTP rejection checks. Theme Check
passes with0errors/6 existing warnings. No live cart, checkout, order, payment, stock, account,
signing, provider-configuration or release mutation was performed in this task.

A package-manager dependency refresh attempt during checking was stopped; missing native
dependency entry points were restored from the existing November 11 frozen install after
verifying identical native lockfiles and dependency graphs. Subsequent259 native tests and
TypeScript passed using direct Node24, without another install or source/configuration changes.

The source map, checkpoint commits, residual changes and launch blockers are recorded in
`/Users/northside/Documents/Codex/2026-11-12/files-pasted-by-the-user-northside/outputs/NORTHSIDE-SOURCE-MAP-2026-11-12.txt`.
Next technical work: reconcile the exact saved Shopify draft/local differences in a candidate,
then verify browse/search/variant/cart on that candidate and prepare a stable public `/app`
route. Native checkout remains disabled; payment/order/inventory and physical handheld/device
acceptance are separate, still-unverified boundaries. No release readiness is inferred from
passing local tests or the owner's build-number confirmation.

## November 12, 2026 — native scan barcode-regression repair

Reproduced the existing native API's Prizm Mega POST returning HTTP503
`invalid_provider_data` (request117313ac-6949-4ddf-8dce-da45785b6050). A captured live
Storefront response reproduces the same backend error and the client's
`invalid_response`. Of the existing identity assertions across all seven approved
records, only Golf's canonical-barcode comparison fails: live `053334437622`
versus embedded `92840090001065`. Golf's stable product/variant IDs and intentionally
retained legacy handle match; title is display data, not identity.

Corrected only the shared canonical UPC. The live internal SKU92840090001065 and
legacy QR handle remain usable. Both catalog adapters quarantine barcode-drifted
records while retaining their current claims during exact scan matching, so an
unrelated stale mapping cannot poison Prizm or hide an ambiguous collision. Strict
identity, publication, complete-variant, DTO/price and availability validation,
Retail Floor proof and cart protections remain. Unverifiable targets stay unavailable.

Build5's actual signed IPA embeds the old Golf mapping, uses PublicCatalogApi
before the API fallback, and disables OTA; backend repair alone is insufficient.
The client adapter is repaired and internal preview build number advances to6.
Navigation/colors/camera controls/cart flows/API origin/signing profile are unchanged.

Independent source review passed. Checks: full native263/19suites, full customer431,
focused backend59 (a subset of431), shared scan contract35, root/customer/native
TypeScript, affected lint, preview configuration and isolated Next16.4.1 webpack
backend build all pass. pnpm's automatic dependency preflight was blocked by sandbox
network; checks used the existing pinned tool binaries; dependency declarations/lockfiles are unchanged.
Deployment and build6 artifact evidence will be appended after completion. Physical
phone scans, camera-to-result/cart acceptance and current Victa acceptance remain
unverified by these software checks. No Shopify/Shelva/inventory/publication change.

### Scan repair release and build6 verification completed

Native Preview dpl_J8tqAu1df3c7NFF6FvAFUeHcuCKJ was independently source-verified:
all612 uploaded hashes match the reviewed615-file snapshot, with the3 expected
ignore omissions. Protected candidate scans passed11 successes/6 rejections before
assigning the existing native API alias. The exact alias then passed the same11/6;
all11 guarded website/auth/assets/method/query checks remain404. Project SSO and
existing alias protection are unchanged; shared branch and production aliases remain
on their previous deployments. No public website, DNS, Shopify or Shelva mutation.

Internal iOS0.1.0(6), build9888bcdf-e1bd-4e52-a73f-fded9d7e2ff5, FINISHED from
reviewed repair commit8e08e383877277b690f5a219b70e9cc0d3d14edf. Exact downloaded
IPA SHA2563f792a0411176eaa566c0b072833287416e65157612d4736fcad426f9456f452.
Signature, signed entitlements, same approved certificate/profile and registered
iPhone inclusion verified. Fresh Hermes tuple verification preserves the original
six identities and correct Golf053334437622 plus legacy handle. API origin retained,
OTA disabled, camera-only permission, no private credential-header references.
Install: https://expo.dev/accounts/northside-collectibles/projects/northside-customer/builds/9888bcdf-e1bd-4e52-a73f-fded9d7e2ff5

All12 preexisting changed/untracked entries were hash/link-target verified unchanged.
No remote push or production release performed. Physical iPhone scan-to-product/cart
acceptance still requires Steve to install6 over5, scan all six Minis and Golf UPC/QR
plus Prizm QR, then explicitly Add and check quantities/persistence/removal. Owner's
new iPad POS label passes are recorded as owner evidence; no Victa success inferred.
Detailed sanitized evidence is in the November12 chat outputs/scan-regression-*.json
and NORTHSIDE-IPHONE-SCAN-REPAIR-2026-11-12.txt.

### November 13 — customer barcode-only scanner repair (local, not deployed)

The user authorized a focused implementation after the read-only launch audit.
On branch `codex/barcode-scanner-20261113`, the Scan tab now opens the camera for
UPC-A/UPC-E/EAN-13/EAN-8/Code128 without a QR mode selector. Commit 77e135a had
defaulted the decoder and JS event filter to QR-only; vertically stacked controls
also pushed the preview down. The camera now uses measured available space and
horizontal Scan/Cart controls, autofocus, clear readiness/permission/error states
and accessible retry. Focus/foreground automatically restart an intended active
scanner, while manual entry, explicit pause, cart and review remain paused.
Stale permission/camera callbacks, a readiness-timeout race and repeated frames
are fenced. No automatic Add or checkout change.

Shared native lookup now matches the actual Shopify variant barcode only, with
checksummed UPC/EAN aliases; SKU is not an implicit barcode mapping. The screen
independently verifies the returned matching variant. Independent QR matching,
app download links, product labels, POS, consignment and grading are unchanged.

Independent mobile verification: 294 tests / 20 suites passed. Mobile/root/customer
TypeScript passed; mobile/customer lint clean, root lint has one existing unused
underscore warning. Root Vitest 299/300 initially passed; its sandbox loopback
failure passed in an approved 8/8 focused rerun. Customer 431/431 plus 21 script tests
passed; an initial V8/WASM concurrency crash passed focused and serial reruns
without code changes. Local iOS/Android Hermes exports and iOS preview configuration
preflight passed. Secret-free snapshot customer production build passed; original
dirty next-env hash preserved. Fresh public reads resolved all 7 approved barcodes,
one EAN alias and an independent QR; no cart/stock/product writes.

No push, deployment, cloud build or submission. Current source still carries
preview build 6 and OTA remains disabled; an authorized fresh internal native build
number/artifact and physical iPhone acceptance are required. No new dependency,
environment variable or SQL migration. Server-side SKU rejection requires a
separately authorized backend release. Exact physical QA and files are recorded
in `docs/qa/NORTHSIDE-BARCODE-SCANNER-2026-11-13.md` at the repository root.

### November 13 — authorized internal iPhone preview 7 completed

The owner authorized the internal iPhone build after the scanner implementation.
Preview 0.1.0 (7), EAS build `1df57b56-f762-41ef-9f41-02b82f6af1ac`, FINISHED at
16:22:00 UTC from source `a93ee610445cf725ca0043123dadc03c973fdd4d` (scanner fix
`f502bac` plus the isolated build-number change). The actual 116-file EAS archive
was independently compared byte-for-byte with that commit; only mobile/shared
contract source was included. Configuration preflight and 51 focused tests passed.

Downloaded IPA SHA256:
`103c94a4ac5d7099fe8071f69d5a7c59815631d8b2d9c2f721bfbd38dee535d0`.
Independent signed-artifact verification passed: existing team/bundle/profile/
certificate and registered-iPhone eligibility, signature/entitlements, barcode-only
camera permission with no microphone prompt, existing preview API, catalog/cart
mode and OTA disabled. Actual compiled UPC-A/UPC-E/EAN-13/EAN-8/Code128 policy,
barcode-only matching, stale-event guard, new lifecycle/retry code, absent old QR
selector and all seven catalog identities were verified in the downloaded IPA.

Install: https://expo.dev/accounts/northside-collectibles/projects/northside-customer/builds/1df57b56-f762-41ef-9f41-02b82f6af1ac

All 13 pre-existing file/link entries remain unchanged. No production/backend
deployment, DNS change, app-store submission, product/stock mutation or live cart
write. Physical launch/scanning acceptance remains pending the owner's iPhone
test. Sanitized evidence is in the November13 chat `outputs/iphone-preview-7`.

### November 13 — small-label camera controls and internal preview 8

Owner-observed small ESL/printed codes were tiny at distance and blurry close up.
Confirmed source bug: the prior `autofocus="on"` means focus once/lock in installed
Expo Camera 58.0.14. The scanner now uses continuous autofocus (`"off"` in this
SDK), with supported native continuous exposure/focus preparation. Runtime main
rear-lens selection, actual-range calibrated 1×/1.5×/2× digital zoom, optional torch,
HD capture request, full-visible decoder region and required sharpness/glare guidance
are implemented. No tap-focus prop or optical-zoom claim was invented. A narrow
hash-pinned ExpoCamera source extension exposes the actual active-view capabilities
and visible ROI; no library version update. Existing barcode/leading-zero/Shopify
variant proof, duplicates, explicit Add, permissions and lifecycle remain protected.

Source `ccb21395d59177b582fc5e775e28325d066e82dd`; independent checks passed:
319 mobile tests/21 suites, TypeScript, clean lint, 10 native-plugin tests including
four Swift syntax checks. Actual internal iOS build 0.1.0 (8),
`e44cb84e-0e93-4a94-b8fa-b254e159ff8c`, FINISHED 17:11:34 UTC. Upload121 files were
independently matched to committed mobile/shared source. Signed-IPA verification
passed: native bridge implementation in ARM64 executable, same approved certificate/
profile/registered iPhone, correct API/permissions/OTA-off config, compiled zoom/
torch/status/math/bridge code and all seven catalog identities. IPA SHA256:
`3b5e4fd9d582541d2e312f55d712e20bd337775835917b96912ccd347bcc7660`.

Install: https://expo.dev/accounts/northside-collectibles/projects/northside-customer/builds/e44cb84e-0e93-4a94-b8fa-b254e159ff8c

Physical runtime bridge, exact zoom/focus/exposure, ROI/torch behavior and small-label
readability/latency remain NOT TESTED; owner must compare the same labels at8/12/16
inches and1×/1.5×/2×. A successful binary does not establish that acceptance. See root
`docs/qa/NORTHSIDE-SMALL-LABEL-CAMERA-2026-11-13.md` and current chat
`outputs/iphone-preview-8`. No production/backend deployment, App Store submission,
live commerce write, POS/ESL/QR/consignment/grading change.


## November 14 2026 internal release candidate integration

The launch integration starts at helmet fix 8c06768 and preserves the existing camera plugin and scanner screen. The native catalog now resolves the complete published Shopify Storefront feed through the matching preview backend rather than a compiled product list. Exact and supported normalized barcode matching, ambiguity rejection, publication, availability and fresh Retail Floor inventory proof are retained. Read-only Shopify verification resolves the original seven, helmet 793397728021 and existing Topps product 887521154753 outside the historical tuple list; no merchandise was created or published.

Customer request implementation now includes structured item details, private normalized photographs, ready-object verification, durable references, owner-scoped receipt recovery and secure native retry recovery. Staff can review only submitted attached photographs; draft images are owner-only. Saves remain acknowledged when a subsequent refresh fails. Request submission remains distinct from physical receipt, provider submission, a quote or payout.

Local integration checks pass: customer 472 tests; mobile 430 tests across 28 suites; root 310 tests; preserved script and pilot checks; TypeScript and affected lint. The customer, control and webhook applications build with frozen pinned dependencies. Additional focused camera-plugin and barcode matcher regressions are recorded in the task evidence. These are local software results, not hosted customer or physical-device acceptance.

The separate internal-rc EAS profile prepares physical iOS build number 11 with OTA disabled and the existing approved preview identifiers. No binary build has started. The new authenticated native ingress is disabled unless the explicit staging customer-services flag is configured; the fixed native auth origin also requires the exact staging host and that flag. Existing public scanner preview mode remains unchanged.

Migration 20261114233721_service_request_photos.sql was individually applied to designated nonproduction project nrsuosydvjqovrevmych after read-only target, prior-ledger and absence checks. Both ledgers atomically record the exact reviewed source (SHA256 ae2e782d1708799dfa4e634c9e1138b3d385005b90d7da133ce8e3e17428526c). Hosted readback confirms forced RLS, three runtime-only policies, ready-column-only update, denied anonymous/authenticated/auth/commerce access, the snapshot trigger and its invoker/search-path protection. Security advisors report the existing leaked-password-protection warning; no Auth settings were changed. Bucket metadata is private; actual object delivery remains unverified.

The owner published both current website terms through the real staff UI. Read-only hosted verification confirms grading and consignment version site-2026-11-14, exact approved bodies and recorded publishers (November 15 01:32 UTC). No grading fee levels are configured; a grading preference with staff review remains unquoted. The preview return URI is configured. Native Shopify callback registration, public edge controls, full customer login, private Storage delivery and two-customer isolation remain open. Provider automation is optional for launch.

The current website service terms are the approved business source. New retail, loyalty and future advance-account policy documents are drafts for owner review. No new loyalty economics, advance rates, lending structure, commission, payout timing or physical-intake policy was activated. No production promotion, store submission or customer message occurred.

Hosted preview verification resolves all 43 barcode probes, including the original seven products, helmet, supported normalized forms, an existing additional eligible Topps product and unknown-code rejection. The deployed source readback matches all 747 uploaded files to integration commit ab5cb499. Private web/native request and photo routes reject anonymous calls. A protected native auth intent and start redirect use the actual restricted database connection, PKCE and secure attempt cookie. Fresh anonymous Chrome then fails at Shopify with `redirect_uri mismatch`; the exact reserved native callback must be registered on the existing client. Full login, object delivery, two-customer isolation and staff-review/customer-status acceptance remain open. Platform callback-query redaction also remains unverified; absent sampled logs or traces do not prove exclusion.

The existing portal preview alias now targets the integrated backend. Shopify theme commit 1e39431 is deployed only to unpublished theme 209248715121; all 39 canonical file contents read back correctly, and the live theme is unchanged. Twelve actual phone/desktop layouts and mobile cart add/quantity/reload/remove checks pass. The real Shopify checkout renders contact/delivery/payment with the correct total; no information was entered and no purchase was placed. Retail policy documents remain drafts awaiting business decisions.

Empty live staff terms forms prepare the exact current website terms, public source reference and a proposed technical version for review. Publication remains an explicit action under a real owner/admin session; existing terms, customer/fixture behavior, immutability and audit attribution are preserved. No terms are automatically published. Local iOS Hermes export passes for the prepared internal RC; no EAS/native binary build has started.

The final deployed 41acbde preview passes all 43 live barcode probes and four private anonymous-denial checks, serves both saved terms, and matches all 748 uploaded source files. Web Shopify callback registration passes anonymous prompt=none preflight with login_required; the separate native callback still returns redirect_uri mismatch. The user published the reviewed preview-only native-auth logging rule. Thirty-one bounded requests to a nonexistent auth path stayed 404 with native sign-in closed; Vercel recorded exactly one above-threshold log event on that intended path/host. Enforcement is not yet accepted, and platform query-redaction proof remains unavailable.

The actual pinned EAS CLI caught an invalid empty environment override before any binary build. The internal-rc profile now inherits base directly, declares its physical iOS preview settings explicitly, and omits the unused commerce origin. The local check follows the actual inheritance chain. EAS 27.4.1 schema/profile validation and candidate project inspection pass; metadata-only environment inspection finds no preview variables at project/account scope. Build 11 was unused at the read-only check. Focused configuration regressions (47), mobile TypeScript, and the prior full integration checks pass. Camera permission wording now accurately includes optional request photographs; microphone access remains disabled and all four scanner/plugin source hashes match 8c06768.

Native authentication now recognizes an edge-generated HTTP 429 before MIME or application-contract parsing. Three regressions cover plain text, HTML and noncontract JSON without retrying a GET or renewal POST. Existing scan diagnostics keep their earlier handling. The complete mobile suite passes 433 tests under pinned Node 24, with mobile TypeScript and affected lint clean. No binary build was started.

The operator published the preview-only 429 quota. Verification returned 30 closed-auth 404s followed by one 429; an ordinary barcode scan still resolved outside the auth quota. The user explicitly authorized a temporary internal-QA exception for possible private-platform OAuth-query metadata, recorded at 2026-11-15T02:42:57.000Z and ending 2026-11-16T02:42:57.000Z. Log exclusion remains unverified. A shared staging-only gate now requires canonical approved-at/expiry timestamps with a positive interval of at most 24 hours, and closes native customer routes and native auth/session configuration at expiry without another deployment. Ten independent isolated-branch regressions cover the fences, invalid dates/clocks, strict host/environment and public-route preservation. This exception changes neither customer/staff authorization nor production policy. Real hosted customer/provider acceptance remains pending.

## November 16, 2026 — Active Shopify barcode lookup

The iOS internal RC uses the native barcode endpoint. Build 10 queried seven
compiled products and missed barcode 887521144914. The updated endpoint finds
exact matches across ACTIVE variants and their registered barcodes using Admin
API 2026-10, then reads the matched variant's current Storefront details and
cart eligibility. An active variant outside the storefront returns a counter-only
scan result. Distinct matching variant IDs produce an ambiguity response.
The existing catalog, checkout and Retail Floor stock rules still apply.

## November 20, 2026 — P05 shared events (A12–A14)

The meeting storefront walked through Shopify draft 210596954481. The theme's
Events template and homepage carried manual Card Show and Grand Opening copy.
The native Home and Next site already queried the staff-managed
`ns.show_events` table with differing Upcoming rules. Staff now use
`/staff/engagement` → **Events & QR links** for both surfaces. The Shopify
section and native Home and Events screen use the same read-only
`/api/mobile/v1/events` projection. The Next site list, Home teaser and mobile
compatibility response use the same Upcoming query. Staff notes stay private.

The schedule stores a Chicago calendar date and an optional UTC start instant.
A date-only event remains Upcoming through its Chicago calendar day. Timed
events leave Upcoming after their listed start. Staff can attach optional HTTPS
artwork with alt text. A separate Trade Night section explains how to bring
cards and trade while the next date is being decided.

The loopback review database contains the published December 12 grand opening
at 2:00 PM CT and the January 30 Northside Card Show with its time blank. Black
Friday, the food drive, Trade Night, a possible Bears at Bills watch party, and
a possible Christmas event remain drafts. The December 19 7:20 PM CT game
kickoff is recorded in the private watch-party notes. The store event time
remains blank. Draft offers and tentative details stay out of the feed.

Chrome verification used the Shopify section at desktop and phone widths and
the Expo app at a phone width. An iPhone 14 simulator also verified the edit,
expiry and restored dates using the native Events screen. Saving one opening title edit in the staff
workspace updated both previews. Moving the still-published opening to a past
date removed it from both Upcoming lists, then the opening's original title
and date were restored. The date-only show displayed no time. The Chicago
midnight boundary and draft visibility are also covered in the SQL-backed
regression suite. The storefront overlay procedure is in
[integrations/shopify-events](../../../integrations/shopify-events/README.md).
The review data and Shopify overlay are local to the candidate.

On November 23, the full local Shopify theme replay exposed an old November 20
ribbon-cutting announcement in the global header. Staging now removes that
announcement and preserves unrelated header settings. The Events template
renders the shared Trade Night guide even if the schedule request fails or
JavaScript is disabled. The website and Expo web app both kept the guide visible
when the event feed was blocked.

One staff edit renamed a temporary published fixture to “P05 QA Sample Event
(Updated).” The Shopify adapter and Expo web Events screen both displayed that
title. After its unchanged Chicago start time passed, fresh loads of the two
previews excluded the still-published fixture. Both displayed the December 12
opening at 2:00 PM CT and the January 30 show without a time. All five drafts
stayed private. The fixture was removed and all seven original records matched
their initial values. Opening and show artwork remain blank pending approval.
No hosted theme or production changes were made.

## November 20, 2026 — P06 account access and service terms (A15–A16)

The meeting showed Shopify sign-in, a planned combined review, and My Cards
under Account. The candidate uses Shopify OIDC with state, nonce and PKCE.
The verified shop-scoped subject maps to the existing Northside customer UUID.
The native handoff exchanges a one-use ticket for a scoped session family. The
protected Account, Wallet, My Cards, files, historical orders and service APIs
check the current combined acceptance before projecting customer data.

The account receipt binds the customer to the immutable general, grading and
consignment document IDs and records a database-clock timestamp. An affirmative
submission of the same versions preserves that receipt. Missing or changed
documents require review. The original owned-card service acceptance,
service-request acceptance, grading approval and consignment approval rules
remain separate.

Grading and consignment PDFs reproduce the approved `site-2026-11-14` bodies
published by an operator in the prior hosted November 15 readback. Local
readback matched both PDF texts to those bodies. Phone-width Chromium opened the
service links. iPhone Simulator Safari rendered both PDF documents. Shopify
policy readback exposed a privacy policy. The current evidence contains no
approved general account agreement or corresponding PDF. The acceptance gate
reports the missing document and stays closed. The migration includes
`ns.publish_general_account_terms` for an owner or admin session after approval
of the matching text, version, PDF and source reference. It seeds zero approved
general documents. If a later grading or consignment publication lacks its
matching reviewed PDF, that document is unavailable for combined acceptance.

Two synthetic Shopify subjects, the runtime and auth roles, an existing
customer without a receipt, and a signed-out session exercised the consent and
ownership rules. Native HTTP tests used actual bearer/session and authorization
handlers over a restricted local PGlite adapter. Account, cards, tracking and
Wallet returned 403 before acceptance. Accepted customers saw their own cards,
cross-customer detail returned 404, and a revoked credential returned 401. The
same version kept its original timestamp. Native UI tests verified that sign-out
clears private state and rejects late results. The launch Shopify inquiry forms were checked against an isolated
mail stub. Grading routed to Nick and required the existing I Agree selection.
Consignment routed to Brody with its existing agreement by submission.

Verified in code and local tests: provider-token escrow uses AES-256-GCM with
session-associated data. Opaque credential lookups use SHA-256 hashes. Remote
database connections require TLS with certificate verification, with explicit
loopback development as the only plaintext exception. Native renewal
credentials use iOS SecureStore with this-device-only access while unlocked.
Private file reads check customer ownership before using the server-side
Storage client. Private responses use no-store. The app clears private
projections and revokes its family on sign-out.

The prior hosted pilot verified the private bucket, authenticated and anonymous
direct-read denial, and the runtime roles' lack of BYPASSRLS. That evidence is
historical. The connected Supabase accounts do not provide current readback of
the designated project. Hosted volume and object encryption configuration,
current role and bucket settings, and current Shopify native OAuth on physical
devices remain unverified. The earlier native callback probe reported
`redirect_uri mismatch`. The existing approved staging customer-service
window has expired.

## November 23, 2026 — P07 Disney merchandising (A17)

The Square export puts literal `Star Wars\, UFC\, Other..` in both category
columns for token `75LL2SBL2WN37LJQWPG57WH2`. The Shopify import carried that
combined type and its loose labels onto the existing Disney box. The October
cleanup added `ns:group:entertainment` and `ns:year:2025`, and the October 29
draft generator carried Shopify Type and Tags forward. The app and web then
used the exact Product Type as a browse facet.

The candidate import preparation checks the existing product
`15993258180977`, variant `64522017407345`, SKU `410816P`, UPC
`887521146345`, and handle. It routes the existing variant away from the
full CSV and produces a product-level Type and Tags plan for review. The
new type and franchise tag are `Disney`. The approved Entertainment
tag, year, migration and other operational tags are retained. The web shop
queries the Entertainment tag within its Headless publication and the app's
Entertainment picker uses the exact Disney facet. Shopify's own Entertainment
collection is available on Online Store. The Disney product's separate
publication exclusion still applies there.

The November 23 live readback shows an active product with $49.95 price,
$26.00 unit cost, zero tracked Retail Floor stock, one image, and existing
POS, Shop and Headless publications. Online Store and Fanatics Collect
Storefront are excluded. The candidate fixture exercises channel-scoped
listing and detail with the metadata change. Live Shopify was read only.

The Marvel Studios Chrome Value Box and Chrome Star Wars Hobby Box controls
belong to Entertainment. Both carry the old compound type and loose labels
in Shopify. The genuine Stadium Club UFC Mega Box meets the UFC rule
(`ns:group:ufc` and Sports Trading Cards taxonomy). The candidate operation
scopes the metadata correction to one existing Disney product. Brody still
owns the wider assignment of legacy mixed records, the wrestling versus UFC
split, and any standard-taxonomy update beyond this browse fix.
