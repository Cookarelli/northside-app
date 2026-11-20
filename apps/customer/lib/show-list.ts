import type { Show } from "./engagement";

export type ShowListState<T = Show> =
  { status: "ready"; shows: T[] } | { status: "unavailable" };

/** An unsuccessful read is never evidence that no shows are published. */
export async function showListState<T>(
  read: () => Promise<T[]>,
): Promise<ShowListState<T>> {
  try {
    return { status: "ready", shows: await read() };
  } catch {
    // Provider/database errors may contain private configuration. Do not project them.
    return { status: "unavailable" };
  }
}
