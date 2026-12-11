# Northside download and submission handoff

Opening: December 12, 2026, 2 PM CST.

The printed QR remains https://northsidecollectibles.com/pages/app . Keep this stable; update that page after store availability is verified.

## Public download buttons — NOT LIVE

- Apple candidate URL: https://apps.apple.com/app/id6835580583 . App ID comes from EAS submission configuration. Apple US lookup returned zero results on December 11. Do not present this as a working download yet.
- Google Play: pending verified production package and Play Console listing. The candidate com.northsidecollectibles.customer returned HTTP404; no working public link is verified.
- Preserve Coming Soon states until the correct public listing installs the approved release. Do not publish internal IPA/APK or Expo development tunnel as customer downloads.

## Existing tester builds — not the final release

- iOS build28: build ID bcd197a3-3a36-49e1-9bcb-8a3eb290f105. Internal distribution; registered-device eligibility must be verified. Source8691bd1; excludes local audit fixes.
- Android build28: build ID fd843fc7-e500-4e40-923a-8715bd13a7b9, internal APK, source8691bd1; excludes local audit fixes.
- iOS build26: build ID16b2690d-239d-4bfa-b2b5-3216187095e7, testflight-counter-qa, store distribution. Distribution type does not prove App Review submission, acceptance, or publication. Uses QA backend currently returning503 for scan.

## Submission gates still open

1. Confirm production physical helmet scan with both Shelva barcodes visible; confirm exact variant and USD399.95 without channel markup.
2. Repair/verify production account authentication, return URI, persistent session and actual Wallet behavior on a signed candidate. Expo Go cannot establish acceptance of the app-specific authentication return scheme.
3. Current production profile is guest-only. Current production Wallet directs customers to contact the store; live Northside Cash balance is not implemented in that screen. Do not claim wallet acceptance.
4. Verify unpaid cart creation, exact variants/quantities, both registers, checkout and return state. Production /shop-cart was404 in audit; preview scan now503 and shopping404. Working production scan alone does not establish cart readiness.
5. Build fresh store candidates including reviewed fixes; test physical iPhone and Android; confirm account/wallet/purchase behavior matches metadata.
6. Sign into App Store Connect and Google Play Console; inspect listing prerequisites and review status before submission. No submission or public publication performed in this audit.

Apple and Google review completion before opening is not guaranteed. A stable app landing page can be maintained while store review is pending.
