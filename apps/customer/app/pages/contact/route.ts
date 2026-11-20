import { fixturesAllowed } from "@/lib/policy.mjs";

// Renders the candidate Shopify section's web component without a theme upload.
export function GET(request: Request) {
  const view = new URL(request.url).searchParams.get("view");
  if (
    !fixturesAllowed(process.env) ||
    process.env.NORTHSIDE_EVENT_REVIEW !== "1" ||
    (view !== "northside-events" && view !== "northside-events-home")
  ) {
    return new Response(null, { status: 404 });
  }

  const home = view === "northside-events-home";
  const feed = "/api/mobile/v1/events";
  const markup = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${home ? "Store Events" : "Events"} | Northside Collectibles</title>
  <link rel="stylesheet" href="/shopify-events/northside-events.css">
  <script type="module" src="/shopify-events/northside-events.js"></script>
</head>
<body class="northside-events-preview">
  <header class="northside-events-preview-header">
    <img src="/northside-logo.svg" alt="Northside Collectibles" width="150">
    <a href="${home ? "/pages/contact?view=northside-events" : "/pages/contact?view=northside-events-home"}">${home ? "Events" : "Store events"}</a>
  </header>
  <main>
    ${home ? `<northside-events id="northside-opening" data-mode="opening" data-feed="${feed}" hidden></northside-events>` : ""}
    <northside-events data-mode="${home ? "home" : "page"}" data-feed="${feed}">
      <div class="ns-events-wrap">
        <${home ? "h2" : "h1"}>${home ? "Store Events" : "Events"}</${home ? "h2" : "h1"}>
        <p>Loading upcoming events…</p>
        <noscript>Enable JavaScript to view upcoming events.</noscript>
      </div>
    </northside-events>
  </main>
</body>
</html>`;
  return new Response(markup, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
