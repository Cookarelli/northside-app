# Northside Shopify service inquiries

The unpublished Northside theme `210596954481` has grading and consignment inquiry
forms at `/pages/contact?view=northside-grading#service-request` and
`/pages/contact?view=northside-consignment#service-request`. The existing form
section keeps its service-specific disclosures and agreements. The backend
`/api/shopify/service-email` routes grading to `nick@northsidecollectibles.com`
and consignment to `brody@northsidecollectibles.com`.

Stage the form overlay from the repository root against a full local copy of
that theme. Use the approved HTTPS candidate origin serving the backend and
the two published service PDFs.

```sh
node integrations/shopify-service-forms/stage-theme.mjs ./local-theme-copy https://candidate.example
```

The overlay adds each PDF immediately below the form heading and sets the
form endpoint in both templates. The deployed endpoint requires exact HTTPS
storefront origins in `SHOPIFY_SERVICE_EMAIL_ALLOWED_ORIGINS`, plus
`RESEND_API_KEY` and `NOTIFICATION_EMAIL_FROM`. Delivery remains disabled in
fixture mode.

Rehearse routing from `apps/customer` with the loopback-only provider test.

```sh
node --conditions=react-server --import tsx --test tests/shopify-service-email.test.ts
```
