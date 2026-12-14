# Northside blue and black PWA release

The customer web app is an archived Expo export with a separate build step for the production sign-in, staff and retail integrations. The mobile source changes in this branch are for a future native build. The web release only adds CSS to the HTML after the existing build completes.

## Verified production inputs

The December 14 release is Vercel deployment `dpl_CkdZWfhm2MU4DRvCMksr2iFvuV5J` on `northside-guest-pwa-preview.vercel.app`. The pre-design deployment was `dpl_2czZFpw3kGAbZDWPtQTdEwvknaaF`. These are historical references. Always verify the current release before preparing another one.

The original installer is stored as `apps/customer/prepare-release.cjs` in the deployment. The new `prepare-storefront.cjs` is deployed as `apps/customer/prepare.cjs`. It invokes the original installer and adds a final CSS step to the verified page generator. The adjacent `storefront-pwa.cjs` and `storefront-pwa.css` ship as build inputs in that directory. The release archive, API files, signup script, package and routing config retain their original hashes.

The stylesheet uses generated React Native Web selectors. Recheck the colors and elements whenever the Expo build changes. The installer and CSS step abort on an unknown generator, HTML or app bundle. Do not update the pinned checksums without comparing the corresponding files and rechecking the UI.

## Verification

The deployed HTML SHA-1 is `5aca0a53943084beb36d135409e510797703bde0`. Removing the single `northside-storefront` style tag must restore the original HTML exactly. Home, Shop, Scan, Wallet and Account serve the same page. At 390px width, each header and hero matched its pre-release screenshot. The scan smoke test used synthetic video and a local lookup response. The signed-in wallet check used local data. Neither test changes production records.
