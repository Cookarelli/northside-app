# Customer app hostname

The December 14 web release `dpl_4FGjRgACaMPYxdxJDYRXh5q6gXVc` adds the exact host `app.northsidecollectibles.com` to the production customer gateway in the existing Northside PWA project. The prior release was `dpl_GGgAiXmXDox2XLqnRAXs1shUeDC3`. The release does not grant staff access on the new host. Existing installations, host-only cookies, same-origin checks, product feeds, scanner code and the previous customer alias are preserved.

Use the current deployment's source files when preparing subsequent releases. The build retains the inputs documented in singles-release.md with its installer saved as `apps/customer/prepare-singles.cjs`. Deploy `prepare-domain.cjs` as `apps/customer/prepare.cjs` and `customer-domain.cjs` as `apps/customer/customer-domain.cjs`. The production build checks the original customer API hash, applies the single hostname change after all earlier checks, then confirms it can restore the input byte for byte. The resulting customer gateway SHA-1 is `d67c515519fb9d00c682b08210e2d657a04880fc`.

## Activation checks

Project registration alone does not establish DNS or HTTPS. Verify the current project-specific TXT and CNAME requirements at Vercel and use the authoritative DNS provider. Keep the existing website and email records unchanged. Confirm that the project domain is verified, the certificate is valid and the app loads on HTTPS with no cross-domain redirect. Confirm that the Northside Wallet Web client in Google Auth Platform has the exact new HTTPS JavaScript origin, while retaining the prior origin.

Before updating public materials check Home, Shop, Singles, detail pages, Scan and Wallet on the new host. Test sign-in with a consenting test account. Verify that /install.html, /manifest.webmanifest and /sw.js stay on the same origin. Existing installations remain usable on their original origin. A fresh installation and new sign-in may be needed to switch to the custom domain.

Run the offline gateway checks with `node --test scripts/recovery/customer-domain.test.cjs scripts/recovery/google/google-gateway.test.mjs scripts/recovery/singles-catalog.test.mjs`.
