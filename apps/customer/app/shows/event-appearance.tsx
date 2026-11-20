import Image from "next/image";
import { formatEventDate } from "@/lib/events";

export function EventDate({
  localDate,
  startsAt,
}: {
  localDate: string | null;
  startsAt: string | null;
}) {
  const dateTime = startsAt ?? localDate;
  const label = formatEventDate({ localDate, startsAt });
  return dateTime ? (
    <time dateTime={dateTime}>{label}</time>
  ) : (
    label
  );
}

export function EventArtwork({ url, alt }: { url: string; alt: string }) {
  return (
    <Image
      className="show-artwork"
      src={url}
      alt={alt}
      width={800}
      height={450}
      referrerPolicy="no-referrer"
      unoptimized
    />
  );
}
