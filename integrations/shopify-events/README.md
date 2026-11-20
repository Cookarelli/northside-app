# Northside Shopify Events

The November 19 review candidate was unpublished theme `210596954481`. It uses the alternate Contact template at `/pages/contact?view=northside-events` and links to the Card Show with `#northside-card-show`.

The adapter uses the anonymous Northside events feed at `/api/mobile/v1/events`. The same published records supply the Events page, the homepage Events and Grand Opening sections, and the native app. Staff manage records in `/staff/engagement`.

## Local review

Run the customer app in development with `NORTHSIDE_FIXTURES=1` and `NORTHSIDE_EVENT_REVIEW=1`. Use `/pages/contact?view=northside-events` for the Events page and `/pages/contact?view=northside-events-home` for the homepage sections. The preview runs the same JavaScript and CSS packaged for Shopify.

To stage the adapter against a full local copy of the review theme, run this command from the repository root with the approved HTTPS candidate feed URL.

```sh
node integrations/shopify-events/stage-theme.mjs ./local-theme-copy https://candidate-host.example/api/mobile/v1/events
```

The validation copy combined the local `northside-horizon-theme/theme` baseline with the November 19 `shopify-forms` snapshot for theme `210596954481`. The command updates the local alternate template, homepage settings, section and assets. The hosted theme was outside this review.
