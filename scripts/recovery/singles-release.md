# Singles New Arrivals web fix

The production installation on December 14 is `dpl_GGgAiXmXDox2XLqnRAXs1shUeDC3` on `northside-guest-pwa-preview.vercel.app`. The prior blue and black release was `dpl_CkdZWfhm2MU4DRvCMksr2iFvuV5J`.

The in-store catalog returned 503 for the optional Singles feed and the three associated detail requests. The official public mobile catalog at `api.northsidecollectibles.com` returned the three matching published products. Its feed enforces Northside's approved catalog, verified Singles classification and New Arrivals rules. Product IDs and prices remain live.

The gateway now requests that public feed only for the explicit Singles filter. Detail links carry only a handle. After an unsuccessful in-store detail lookup, the gateway checks current Singles membership and requires the public detail's ID and handle to match. It limits this additional work to eight pages and five seconds. Successful in-store reads stay on the original path. No customer cookies, access tokens or cart data go to the public catalog.

The deployment retains the ten inputs documented in storefront-pwa.md, renaming the former installer to `apps/customer/prepare-storefront.cjs`. Within `apps/customer`, the added files are `prepare-singles.cjs` as `prepare.cjs`, `patch-singles.cjs` under its own name and `singles-catalog.mjs` in `lib/`. The gateway patch runs after the existing build checks. It validates the original and resulting gateway hashes. No browser assets change.

Run `node --test scripts/recovery/singles-catalog.test.mjs` and, from apps/customer, `node --conditions=react-server --import tsx --test tests/catalog-arrivals.test.ts`. For a release check, compare the public Singles feed to the PWA response and verify Home, Browse singles arrivals, Shop, product details, search and a regular catalog item. Empty published selections are valid. Do not substitute regular catalog items.
