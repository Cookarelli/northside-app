# Northside MacBook continuation — December 11, 2026

Continue this existing repository and branch. Opening: December12, 2026, 2PM CST.

## Current state — read first

The user confirms the helmet Shelva barcode now scans correctly in Expo Go against production. This is user-reported iPhone helmet acceptance only, not a complete hardware pass. Production lookup finds variant68224353927537 at USD399.95. Preserve Shopify POS prices with no app/online merchandise markup. Shelva housing codes must not displace product codes.

The latest local UI changes provide Add to Cart, Add One More, View Cart, existing quantity controls, and Ready to Checkout — Generate Retail Barcode. These changes are tested but were not loaded into the previous running phone session. No production deployment, store submission, real order, charge, credit issuance or inventory change has been performed.

Production API https://api.northsidecollectibles.com supports lookup, but /api/mobile/v1/shopping returns404. The QA alias https://northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app now returns503 not_configured for scan and404 for shopping. Earlier success evidence is historical. Read live-acceptance-update.txt and production-retest.json before the earlier northside-audit.txt.

QA deployment dpl_4TuzpdDPKEYP5DvKWZwr3Px71FpS was created December10 18:20UTC; metadata branch integration/supervised-store, exact commit unknown. A maximum24-hour QA approval window may have expired, but deployment-specific expiry is unverified. Project-level expiry is stale November17. Inspect deployed configuration using the saved MacBook Vercel login before separately reviewed restoration; do not copy stale settings or bypass scope/authentication/database/host restrictions.

## Next work

1. Read repository AGENTS.md and preserve existing gates. Resume on an isolated working branch if other writers are active.
2. Inspect and restore the same restricted QA cart service after verifying deployment configuration. Preserve exact variants/prices, authentication and durable one-time POS claims.
3. Start a fresh Expo session on the MacBook. Old development QR links belong to the previous computer and are intentionally not included here.
4. Test Add to Cart, repeat add, quantity changes, multiple products, real unpaid retail barcode, and Open Northside Basket import at BOTH POS registers. Do not take payment.
5. Use signed builds for Account OAuth return, session persistence and Wallet acceptance. Expo Go is insufficient for custom-scheme authentication/native bridge acceptance.
6. Prepare fresh signed candidates with these fixes. Current production profile is guest-only; production Wallet tells customers to contact the store for Northside Cash. No live Cash balance acceptance established.
7. Inspect Apple/Google listing prerequisites and submit only after the required acceptance. User requested submission after testing, not a claim that incomplete flows passed.

Apple sign-in: info@northsidecollectibles.com. Google Play: Steve@northsidecollectibles.com. Complete credentials and verification directly in the browser.
Expo signed-in user: cookarell. EAS owner: northside-collectibles. Project ID: ecfde92e-a01e-4158-b0ce-13908afa39ab.
Latest listed iOS/Android internal builds are28, source8691bd1, and exclude these fixes. iOS store-distribution build26 uses older QA source. See signed-build-inventory.json.

Printed customer QR stays https://northsidecollectibles.com/pages/app . Public store links are not verified live; see download-links-and-submission.md. Do not advertise internal builds or Expo tunnels as customer downloads. Store approval before opening is not guaranteed.

## Validation and review

Earlier full audit:1433 automated tests passed; root/customer/mobile typechecks, lint and customer/control/webhook production builds passed. Subsequent cart UI:521 mobile tests passed, mobile typecheck passed, targeted lint0errors/1existing warning, iOS/Android JS exports passed, final navigation tests11passed. JS exports are not signed native builds.

Independent review covered scanner, POS recovery and cart UI. Reviewer corrections to online-Shop test labels and negative navigation assertions are applied. Operational reviewer requires exact deployed QA configuration before renewal. Physical tests remain separate from automated results.

## Source fixes

- Expo Go uses stock camera instead of invoking the unavailable custom bridge.
- Restored capability-gated native torch; requires a new signed build for physical validation.
- New unpaid cart after acknowledged POS import preserves original claim and replay protection.
- Simplified cart labels, quantities and unpaid register barcode instructions.
- Development-only bounded scan failure diagnostic; no credentials/provider bodies.
- Supporting typecheck and stale-test fixes.

Baseline scanner fix2f88a40a8c21f0a7d3b67d283669701b47dee280. Audit branch based on release/native-scanner-dec11 at8691bd1e00754b0ec156c2c9287774643de54ba1.
