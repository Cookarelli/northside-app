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
    const schedule =
      this.dataset.mode === "opening"
        ? this
        : this.querySelector("[data-event-schedule]");
    if (!schedule) return;
    schedule.setAttribute("aria-busy", "true");
    if (schedule !== this) {
      schedule.replaceChildren(
        node("p", "ns-events-status", "Loading upcoming events…"),
      );
    }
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
    this.render(data, schedule);
    schedule.removeAttribute("aria-busy");
  }

  render(data, schedule) {
    const mode = this.dataset.mode;
    const events = publicEvents(data);
    if (mode === "opening") {
      const opening = events?.find((event) => event.slug === "grand-opening");
      this.replaceChildren(...(opening ? [eventCard(opening, mode)] : []));
      this.hidden = !opening;
      if (opening && window.location.hash === "#northside-opening")
        this.scrollIntoView();
      return;
    }

    const heading = this.querySelector("h1");
    if (heading) {
      if (events?.some(({ slug }) => slug === "northside-card-show")) {
        heading.removeAttribute("id");
      } else {
        heading.id = "northside-card-show";
      }
    }
    if (events?.length) {
      const cards = node("div", "ns-events-grid");
      for (const event of events) cards.append(eventCard(event, mode));
      schedule.replaceChildren(cards);
    } else {
      const message = events
        ? "Check back for upcoming events."
        : "Upcoming events are temporarily unavailable.";
      schedule.replaceChildren(node("p", "ns-events-status", message));
    }
    if (mode === "page" && window.location.hash === "#northside-card-show") {
      this.querySelector("#northside-card-show")?.scrollIntoView();
    }
  }
}

if (!customElements.get("northside-events"))
  customElements.define("northside-events", NorthsideEvents);
