import "server-only";
import { AccessError, appOrigin } from "../security";
import { liveOnly } from "../providers";
import { readPublicEventItems } from "../events";
import { wallet } from "../loyalty";
import { readOwnedWalletSnapshot } from "../wallet-ledger";
import type { Actor, Sql } from "../db";
import { myBreaks } from "../breaks";
import { withNativeCustomer } from "./service";
import type { LoyaltyWallet } from "../../loyalty";
import { MOBILE_CONTRACT_VERSION } from "../../../../../packages/customer-contracts/src/mobile";
import {
  mobileInfoSchema,
  mobileWalletSchema,
  mobileBreaksSchema,
} from "../../../../../packages/customer-contracts/src/mvp";
import { approvedCollection } from "./catalog";
import { productionGuestScanConfigured } from "./active-scan";

const northsideStore = {
  address: "6800 Forest Hills Road, Suite 3, Loves Park, IL 61111",
  hours: ["Monday–Saturday, 10 AM–8 PM Central"],
  phone: "+1 815-904-6093",
  support: "https://northsidecollectibles.com/pages/contact",
  privacy: "https://northsidecollectibles.com/policies/privacy-policy",
  deletion: "https://northsidecollectibles.com/pages/delete-account",
};

export async function readCustomerInfo(productionGuest = false) {
  liveOnly();
  const origin = appOrigin();
  const production = process.env.NORTHSIDE_MOBILE_ENVIRONMENT === "production";
  const safeLink = (value: unknown) => {
    if (value == null || value === "") return null;
    if (typeof value !== "string") throw new AccessError(503, "not_configured");
    const url = new URL(value);
    if (
      ![
        new URL(origin).hostname,
        "www.northsidecollectibles.com",
        "northsidecollectibles.com",
      ].includes(url.hostname)
    )
      throw new AccessError(503, "not_configured");
    return value;
  };
  const raw = process.env.NORTHSIDE_MOBILE_STORE_INFO_JSON
    ? (JSON.parse(process.env.NORTHSIDE_MOBILE_STORE_INFO_JSON) as {
        address?: string;
        hours?: string[];
        phone?: string;
      })
    : {};
  let events: unknown = { status: "unavailable" };
  try {
    const items = await readPublicEventItems();
    events = {
      status: "ready",
      items: items
        .slice(0, 10)
        .map(({ id, title, description, startsAt, location }) => ({
          id,
          title,
          description,
          startsAt,
          location,
        })),
    };
  } catch {}
  let scan = productionGuest && productionGuestScanConfigured();
  if (!productionGuest) {
    try {
      approvedCollection();
      scan =
        process.env.NORTHSIDE_MOBILE_SCAN_READS_APPROVED === "true" &&
        !!process.env.NORTHSIDE_QR_ORIGIN;
    } catch {}
  }
  return mobileInfoSchema.parse({
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "customer-info",
    store: {
      name: "Northside Collectibles",
      website: "https://www.northsidecollectibles.com/",
      address: raw.address ?? (production ? northsideStore.address : null),
      hours: raw.hours ?? (production ? northsideStore.hours : []),
      phone: raw.phone ?? (production ? northsideStore.phone : null),
    },
    links: {
      privacy: safeLink(
        process.env.NORTHSIDE_MOBILE_PRIVACY_URL ??
          (production ? northsideStore.privacy : null),
      ),
      deletion: safeLink(
        process.env.NORTHSIDE_MOBILE_DELETION_URL ??
          (production ? northsideStore.deletion : null),
      ),
      support: safeLink(
        process.env.NORTHSIDE_MOBILE_SUPPORT_URL ??
          (production ? northsideStore.support : null),
      ),
    },
    events,
    scanLookupConfigured: scan,
  });
}
export function projectWallet(value: LoyaltyWallet) {
  if (value.state !== "ready")
    return mobileWalletSchema.parse({
      contractVersion: MOBILE_CONTRACT_VERSION,
      kind: "wallet",
      status: "unavailable",
      reason: value.state,
    });
  return mobileWalletSchema.parse({
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "wallet",
    status: "ready",
    balance: value.balance,
    held: value.held,
    available: value.spendable,
    tier: value.tier?.label ?? null,
    rewards: value.rewards.map((r) => ({
      id: r.id,
      title: r.title,
      pointsCost: r.points_cost,
    })),
    observedAt: new Date().toISOString(),
  });
}
export async function readOwnedNativeWalletActivity(db: Sql, actor: Actor) {
  const snapshot = await readOwnedWalletSnapshot(db, actor);
  if (!snapshot) throw new AccessError(503, "service_unavailable");
  return mobileWalletSchema.parse({
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "wallet",
    status: "ready",
    balance: snapshot.balance,
    held: snapshot.held,
    available: snapshot.points,
    tier: null,
    rewards: [],
    activity: snapshot.activity,
    observedAt: new Date().toISOString(),
  });
}

export function readCustomerWallet(token: string, includeActivity = false) {
  if (includeActivity) {
    if (
      process.env.NORTHSIDE_MOBILE_ENVIRONMENT !== "staging" ||
      process.env.VERCEL_ENV === "production"
    )
      throw new AccessError(404, "not_found");
    return withNativeCustomer(token, readOwnedNativeWalletActivity);
  }
  return withNativeCustomer(token, async (db, actor) =>
    projectWallet(await wallet(db, actor, "live")),
  );
}
export function readCustomerBreaks(token: string) {
  return withNativeCustomer(token, async (db, actor) => {
    const data = await myBreaks(db, actor);
    return mobileBreaksSchema.parse({
      contractVersion: MOBILE_CONTRACT_VERSION,
      kind: "customer-breaks",
      items: data.purchases.map((p) => ({
        id: p.id,
        title: p.title,
        status: p.event_status + " · " + p.status,
        source: p.source,
        quantity: p.current_quantity,
      })),
    });
  });
}
