export const EVENT_TIME_ZONE = "America/Chicago";

const dateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const eventTimeInput = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const eventDateLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const eventTimeLabel = new Intl.DateTimeFormat("en-US", {
  timeZone: EVENT_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

export function eventLocalDate(startsAt: string | Date | null) {
  if (!startsAt) return "";
  const parts = dateParts.formatToParts(new Date(startsAt));
  const part = (name: string) =>
    parts.find((item) => item.type === name)?.value;
  return [part("year"), part("month"), part("day")].join("-");
}

export function eventLocalTime(startsAt: string | Date | null) {
  return startsAt ? eventTimeInput.format(new Date(startsAt)) : "";
}

export function formatEventDate({
  localDate,
  startsAt,
}: {
  localDate: string | null;
  startsAt: string | Date | null;
}) {
  const date = localDate || eventLocalDate(startsAt);
  if (!date) return "Date to be confirmed";
  const label = eventDateLabel.format(new Date(date + "T00:00:00Z"));
  return startsAt
    ? label + " · " + eventTimeLabel.format(new Date(startsAt)) + " CT"
    : label;
}

export const tradeNight = {
  title: "Trade Night",
  description:
    "Bring cards you’re open to trading in a binder or case. Walk around or sit at a table to show your cards, see what other collectors brought, and work out trades together.",
  scheduleNote: "Check Upcoming for the next confirmed Trade Night date.",
};
