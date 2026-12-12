# Retail-only PWA live verification

Status: the public release, loader, and three policy-copy updates passed independent verification on December 12, 2026. This check made no deployment, configuration, balance, purchase, or inventory change.

## Release and public asset

The read-only Vercel deployment lookup for `northside-guest-pwa-preview.vercel.app` returned production deployment `dpl_4StBj4LncZWchtCtk2mDfXTEmTBj`, project `prj_ScfAEVU2yvHdbJHuBANsgCTO4RRg`, state and ready state `READY`, with no alias error.

Unauthenticated public GETs returned HTTP 200 for both the [Wallet page](https://northside-guest-pwa-preview.vercel.app/wallet) and its [new common JavaScript asset](https://northside-guest-pwa-preview.vercel.app/_expo/static/js/web/__common-c362db5e391979e74085cb3f7c94fb6f.js). Response dates were December 12, 2026 at 02:11:13–14 CST (08:11:13–14 UTC).

| Check | Observed result |
| --- | --- |
| Wallet HTML loader | References `__common-c362db5e391979e74085cb3f7c94fb6f.js` |
| Downloaded asset size | 1,457,229 bytes |
| Downloaded asset SHA1 | `a0cd38b507803da4a9142da53540b4a4cca7fff6` |
| Exact new policy strings | Each appears once |
| Three replaced policy strings | Each appears zero times |
| Live asset after reversing only the three copy edits | Exactly equals the previous Google-refresh release, SHA1 `2c3452b06ff11ebcf7cb2e82c176239357085434` |

The three exact strings found in the live asset are:

1. Each $1 spent on eligible Retail merchandise after discounts earns 1 point toward your reward level. Sports Lounge food and beverages do not earn points. Level points have no cash value.
2. Use Northside Cash toward eligible Retail merchandise only. At the Retail register, confirm your profile and ask to use store credit. Online, select store credit at Shopify payment and verify your account if asked. Sports Lounge food and beverages are excluded.
3. Northside Cash is for eligible Retail merchandise only. Sports Lounge food and beverages are excluded. At Shopify payment, verify the same account and select store credit. Your subtotal does not include credit.

## Browser observation and Google preservation

The live Wallet rendered successfully in the cloud browser using an already-existing signed-in session. Its visible earning and Northside Cash instructions matched strings 1 and 2 above. The annual tiers and invitation-only GOAT wording remained visible. No login, sign-out, balance refresh button, checkout, or purchase action was initiated during this inspection. Customer identity and balance are intentionally omitted from this evidence.

The downloaded live asset retains `NorthsideGoogleSignIn`, the official `https://accounts.google.com/gsi/client` SDK loader, the Google button configuration, and idle-challenge refresh logic. The exact-byte comparison above establishes that their code is unchanged from the previous live release. The existing signed-in session prevented a guest Google-button rendering check without altering that session; this verification does not claim a new Google login or authentication round trip succeeded.

## Scope and remaining checks

This verifies deployed content and a read-only Wallet rendering. It does not verify the pending backend eligibility release, earning calculations against new purchases, product-level redemption enforcement, cashier device settings, the presence of a POS tile, or a real register redemption. Those require their own evidence. No OTP/email was requested, no credential was submitted, and no customer balance was issued or debited.
