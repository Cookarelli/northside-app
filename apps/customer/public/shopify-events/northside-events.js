const eventsPath = "/pages/contact?view=northside-events";
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function httpsUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function eventCard(event, mode) {
  const article = node("article", "ns-events-card");
  if (mode === "page" || mode === "opening") article.id = event.slug;
  const title = node(mode === "opening" ? "h2" : "h3", "", event.title);
  const dateTime = event.startsAt || event.localDate;
  const date = node(dateTime ? "time" : "p", "ns-events-date", event.dateLabel);
  if (dateTime) date.dateTime = dateTime;
  article.append(date, title, node("p", "", event.description));
  if (typeof event.location === "string" && event.location) {
    article.append(node("p", "ns-events-location", event.location));
  }
  const artwork = httpsUrl(event.artwork?.url);
  if (artwork && typeof event.artwork.alt === "string") {
    const image = node("img", "ns-events-art");
    image.src = artwork.href;
    image.alt = event.artwork.alt;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    article.prepend(image);
  }
  return article;
}

function publicEvents(data) {
  if (
    data?.kind !== "public-events" ||
    data.status !== "ready" ||
    !Array.isArray(data.items)
  ) {
    return null;
  }
  return data.items.filter(
    (event) =>
      typeof event?.slug === "string" &&
      slugPattern.test(event.slug) &&
      typeof event.title === "string" &&
      typeof event.description === "string" &&
      typeof event.dateLabel === "string",
  );
}

function tradeNightSection(tradeNight) {
  if (
    typeof tradeNight?.title !== "string" ||
    typeof tradeNight.description !== "string" ||
    typeof tradeNight.scheduleNote !== "string"
  )
    return null;
  const section = node("section", "ns-events-trade");
  section.append(
    node("h2", "", tradeNight.title),
    node("p", "", tradeNight.description),
  );
  if (tradeNight.scheduleNote)
    section.append(node("p", "ns-events-location", tradeNight.scheduleNote));
  return section;
}

class NorthsideEvents extends HTMLElement {
  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    this.load(this.controller.signal);
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = null;
  }

  async load(signal) {
    this.setAttribute("aria-busy", "true");
    let data;
    try {
      const source = this.dataset.feed;
      if (!source) throw new Error("Event feed is unconfigured");
      const endpoint = new URL(source, window.location.origin);
      if (endpoint.origin !== window.location.origin && !httpsUrl(source)) {
        throw new Error("Event feed must use HTTPS");
      }
      const response = await fetch(endpoint, {
        cache: "no-store",
        credentials: "omit",
        signal,
      });
      if (!response.ok && response.status !== 503)
        throw new Error("Event feed unavailable");
      data = await response.json();
    } catch {
      if (signal.aborted) return;
    }
    if (signal.aborted) return;
    this.removeAttribute("aria-busy");
    this.render(data);
  }

  render(data) {
    const mode = this.dataset.mode;
    const events = publicEvents(data);
    const region = node("div", "ns-events-wrap");
    if (mode === "opening") {
      const opening = events?.find((event) => event.slug === "grand-opening");
      this.replaceChildren(...(opening ? [eventCard(opening, mode)] : []));
      this.hidden = !opening;
      if (opening && window.location.hash === "#northside-opening")
        this.scrollIntoView();
      return;
    }

    const heading = node(
      mode === "page" ? "h1" : "h2",
      "",
      mode === "page" ? "Events" : "Store Events",
    );
    region.append(heading);
    if (mode === "page")
      region.append(node("h2", "ns-events-upcoming", "Upcoming"));
    if (events?.length) {
      const cards = node("div", "ns-events-grid");
      for (const event of events) cards.append(eventCard(event, mode));
      region.append(cards);
    } else {
      const message = events
        ? "Check back for upcoming events."
        : "Upcoming events are temporarily unavailable.";
      region.append(node("p", "ns-events-status", message));
    }
    if (mode === "home") {
      const details = node("a", "ns-events-link", "See upcoming events");
      details.href = eventsPath;
      region.append(details);
    }
    if (mode === "page") {
      const tradeNight = tradeNightSection(
        data?.kind === "public-events" ? data.tradeNight : null,
      );
      if (tradeNight) region.append(tradeNight);
      if (!events?.some(({ slug }) => slug === "northside-card-show"))
        heading.id = "northside-card-show";
    }
    this.replaceChildren(region);
    if (mode === "page" && window.location.hash === "#northside-card-show") {
      this.querySelector("#northside-card-show")?.scrollIntoView();
    }
  }
}

if (!customElements.get("northside-events"))
  customElements.define("northside-events", NorthsideEvents);
