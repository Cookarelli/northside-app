import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { PhotoBackdrop } from "./PhotoBackdrop";

// December 12 in Loves Park, Illinois (Central Standard Time).
const start = Date.parse("2026-12-12T00:00:00-06:00");
const doors = Date.parse("2026-12-12T14:00:00-06:00");
const end = Date.parse("2026-12-13T00:00:00-06:00");

export function openingMessage(now: number) {
  if (now < start || now >= end) return null;
  return now < doors ? "Grand Opening" : "We're Open";
}

export function useOpeningMessage() {
  const [message, setMessage] = useState(() => openingMessage(Date.now()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function refresh() {
      clearTimeout(timer);
      const now = Date.now();
      setMessage(openingMessage(now));
      const next = [start, doors, end].find(time => time > now);
      if (next) timer = setTimeout(refresh, Math.min(next - now, 86400000));
    }
    refresh();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  return message;
}

export function OpeningPhoto() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles static assets.
  return <PhotoBackdrop source={require("../../assets/home/northside-sports-lounge-screens.jpg")} />;
}
