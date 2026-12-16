# Identifier approval

On November 11, 2026, the owner authorized and Apple registration confirmed the
explicit iOS preview bundle ID `com.northsidecollectibles.customer.preview` under
Northside Collectibles Inc., team `NF42JBZCBW`. The preview profile supplies the
approved scheme `northside-collectibles-preview`, Expo owner
`northside-collectibles` and project `ecfde92e-a01e-4158-b0ce-13908afa39ab`.
The same team and bundle are associated with `@northside-collectibles/northside-customer`
on EAS. `MOBILE_PREVIEW_APPLE_TEAM_ID` pins only the selected preview variant.
No signing certificate or provisioning profile was created during registration.

On November 16, 2026, Apple registered the production iOS bundle ID
`com.northsidecollectibles.customer` on the same team. The App Store Connect
record for Northside Collectibles has Apple ID `6835580583`. The production
iOS profile uses `northside-collectibles://auth/return` and connects to
`https://api.northsidecollectibles.com`. Run `pnpm build:check production ios`
to validate the build configuration. Verify the deployed API and Shopify sign-in
separately before submitting a store build.

On December 16, 2026, the owner selected `com.northsidecollectibles.customer`
for the first Android production upload. The production profile uses that
package. Confirm availability and ownership in Play Console and verify the
upload key before requesting a signed Android App Bundle. The owner reports
no previous Play upload. Run `pnpm build:check production android` locally.

The remaining identifiers still need owner review.

| Variant     | iOS / Android candidate                      |
| ----------- | -------------------------------------------- |
| development | `com.northsidecollectibles.customer.dev`     |
| preview Android | `com.northsidecollectibles.customer.preview` |

Availability of the proposals in this table is unverified. The configuration does
not read this table or silently use these values. Confirm company ownership,
Apple team/Play records, Expo organization/project, separate return schemes and
API origins before filling the corresponding `MOBILE_*` fields in `.env.local`
and the matching EAS environment for cloud builds. `.env.local` is excluded from
uploads and cannot supply the remote worker's configuration. Associated domains, provider callbacks and
authentication return registration are separate future work.

Run `pnpm build:check preview ios` for the physical iOS interface preview, or
`pnpm build:check development` for the development variant, before EAS commands.
The interface preview requires `MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED=true`,
supplied by its iOS profile. Connected variants require
`MOBILE_IDENTIFIERS_APPROVED=true`. The preflight validates the selected variant
locally and starts no build. Raw EAS CLI commands must follow this preflight; the remote
`EAS_BUILD` guard alone does not prevent EAS CLI's earlier local setup prompts.

The production profile describes a future store build. No production build,
upload, submission, release, OTA update or provider configuration is performed
by setup, test or bundle commands.
