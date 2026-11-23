import { tradeNight } from "../../packages/customer-contracts/src/event-display.ts";

function escapeMarkupText(text) {
  return text.replace(
    /[&<>{}]/g,
    (character) => `&#${character.codePointAt(0)};`,
  );
}

export function tradeNightMarkup() {
  return `<section class="ns-events-trade">
    <h2>${escapeMarkupText(tradeNight.title)}</h2>
    <p>${escapeMarkupText(tradeNight.description)}</p>
    <p class="ns-events-location">${escapeMarkupText(tradeNight.scheduleNote)}</p>
  </section>`;
}
