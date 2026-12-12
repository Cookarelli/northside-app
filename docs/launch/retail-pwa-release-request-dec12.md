# Retail-only PWA release request

Status: prepared and tested locally. No Vercel deployment or setting was created or changed by this work.

## Verified live baseline

The Vercel read-only deployment lookup confirmed `dpl_5yChh4WrLTb1291RgsPYhBqosYsi` is READY, target production, for `northside-guest-pwa-preview` (`prj_ScfAEVU2yvHdbJHuBANsgCTO4RRg`) in team `team_QcKwT24v1ZlEYzSdLCC6ocGz`. Its aliases include `northside-guest-pwa-preview.vercel.app`.

`retail-pwa-source-files-dec12.json` captures the complete, untruncated source listing: 90 source files plus one built server function. All 90 source paths match the prior release request. Exactly one SHA differs from that older request: the current live combined manifest contains the reviewed Google idle-challenge refresh fix.

The new request preserves all 89 other file SHAs and replaces only `apps/customer/loyalty-release/manifest.json`. No source file is omitted or added. The gateway, public assets, application configuration, service worker, images, scanner libraries, build script, and build settings remain unchanged.

## Prepared request

`docs/launch/retail-only-live-frontend-request.json`

| Item | SHA1 |
| --- | --- |
| Prepared request | `df532691fe92cc621997e4576f45db26b22ddddb` |
| Current live combined manifest | `3a8d9374bc8756b359ec88a9424e81829e417b9e` |
| Retail-only combined manifest | `12cb3cb716bb1689062744a18d24783eb6a988c2` |
| Expected new common bundle | `a0cd38b507803da4a9142da53540b4a4cca7fff6` |

The file is a complete argument object for the existing Vercel create-deployment tool. It targets production because the authenticated API configuration is production-scoped, as in the prior approved release. Executing it will create a deployment; generating or testing it does not. Root is responsible for final review, checking that the stable alias still points to the verified baseline, deployment, and post-deploy validation.

Regenerate the exact request with:

```sh
node scripts/recovery/prepare-retail-pwa-request.mjs
```

The generator refuses a partial listing, changed project/team, changed unrelated file, or unreviewed manifest. It contains no credentials and copies no environment values.

## Verification

Eight tests passed using the actual recovered original and current common bundles. They include the five Retail-only policy/build tests plus three request-generation tests. The asset builder reconstructed the expected new bundle, preserved seven earlier bundles including the live Google-refresh revision, rewrote representative current and earlier loaders, validated JavaScript syntax and hashes, and excluded private server/build files from public output. The request tests verified all 89 untouched live SHA references and exact regeneration of the checked-in request.

This is not a local reconstruction of all 90 unchanged source contents, a deployment result, or a browser/POS verification. Unchanged Vercel source objects are retained by their verified SHA references. The Vercel build and live login, wallet, and catalog checks must complete during release.
