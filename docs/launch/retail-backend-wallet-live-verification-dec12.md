# Live Wallet verification after Retail backend release

Final result: **existing member session, profile, Cash, and reward-level rendering passed.** These were read-only inspections of the preserved Wallet session on December 12, 2026. The initial pending result is retained below as diagnostic history.

## Final verification after the connection fix

The release operator reported backend `dpl_97PyExnmfZZT9tq9YQhqMzFKmckt` and frontend `dpl_CzaL5zyr8jS2bEEU2r52rssWoioj` READY before the final inspection. The operator diagnosed and corrected the protected Loyalty database connection configuration; this browser check verifies the resulting UI, not the configuration or backend logs themselves.

One ordinary reload of the same existing Wallet session began at **02:44:26.868 CST** (`2026-12-12T08:44:26.868Z`). The completed result was observed at **02:44:34.306 CST** (`08:44:34.306Z`), **7,438 ms** after reload began, including observation timing.

The Wallet displayed **Rookie · 0 points**, **1,000 points to Vet**, the Retail-only earning and redemption paragraphs, and the annual tiers/GOAT invitation text. The profile, Cash, and activity rendered. The displayed Cash amount and activity matched prior private observations of this same session; their values are omitted here. The unavailable-level message was absent, and no new login or account-wide error appeared.

The preserved session and Wallet tab remain available. No purchase or redemption was performed. This successful read confirms reward-level availability after the fix; it does not establish the result of a new eligible purchase, a refund, or an actual register redemption.

## Initial release under test

The release operator reported backend deployment `dpl_Cbqsc5j747dr4SXyqFib6jfdN2Tz` and frontend deployment `dpl_AHfw7Kkvb8kmDe7ehaXN4WY1ymhh` READY before this check. The operator separately verified the protected backend health response. This browser check inspected the stable public [Wallet page](https://northside-guest-pwa-preview.vercel.app/wallet); it did not independently read backend health or runtime logs.

## Initial observed result

| Check | Observation |
| --- | --- |
| Existing session | Member Wallet rendered without a new login |
| Profile and Northside Cash | Rendered, including Cash activity; personal details and values omitted |
| Retail-only redemption copy | Visible |
| Reward section | Exact text: `Level information is unavailable.` |
| Comparison with pre-backend observation | Previously displayed Rookie with zero points |
| Rendering timing | Result visible at the observation 3,666 ms after reload started |
| Browser diagnostic | HTTP 200; no observed failed requests |
| Account-wide error or OTP/email prompt | None observed |

The elapsed figure covers reload and observation timing, not isolated network latency. The public UI does not show `loyaltySync.status` or `loyaltySync.policy`; these fields were not captured. The unavailable tier is consistent with the intended fail-closed pending path, but its cause requires correlation with backend logs and is not established by this DOM observation.

The existing session and Wallet tab were preserved. No sign-in, sign-out, balance-refresh button, purchase, issuance, debit, or redemption action was performed. No cookies, session tokens, customer identifiers, profile details, or balances were exported to this document. This check does not prove eligible purchase earning or real POS redemption.
