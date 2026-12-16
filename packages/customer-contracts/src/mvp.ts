import { z } from "zod";
import { MOBILE_CONTRACT_VERSION } from "./mobile";
export { formatEventDate, tradeNight } from "./event-display";
export {
  entertainmentCollection,
  entertainmentFranchises,
} from "./merchandising";
import {
  catalogProductV1Schema,
  catalogPageInfoV1Schema,
  catalogMoneyV1Schema,
} from "./catalog";
const label = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((v) => !!v.trim() && !/[\u0000-\u001f\u007f]/.test(v));
const base = { contractVersion: z.literal(MOBILE_CONTRACT_VERSION) };
const stamp = z.iso.datetime({ precision: 3 });
export const publicLinkSchema = z
  .url()
  .max(2048)
  .refine((value) => {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      !u.search
    );
  });
export const catalogInputSchema = z.strictObject({
  q: label(100).optional(),
  category: label(80).optional(),
  after: label(1500).optional(),
  feed: z.literal("singles-new-arrivals").optional(),
});
export const scanInputSchema = z.strictObject({
  code: label(2048),
  format: z
    .enum(["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"])
    .optional(),
});
export const mobileCatalogSchema = z.strictObject({
  ...base,
  kind: z.literal("catalog"),
  products: z.array(catalogProductV1Schema).max(12),
  pageInfo: catalogPageInfoV1Schema,
  categories: z.array(label(80)).max(100),
  observedAt: stamp,
  expiresAt: stamp,
});
export const mobileProductSchema = z.strictObject({
  ...base,
  kind: z.literal("product-detail"),
  product: catalogProductV1Schema,
  observedAt: stamp,
  expiresAt: stamp,
});
// A barcode may identify active merchandise unavailable through this storefront.
export const activeItemScanSchema = z.strictObject({
  ...base,
  kind: z.literal("active-item"),
  product: z.strictObject({
    id: catalogProductV1Schema.shape.id,
    title: label(255),
    selectedVariantId: catalogProductV1Schema.shape.selectedVariantId.unwrap(),
    variantTitle: label(255),
    barcode: label(255),
    price: catalogMoneyV1Schema,
  }),
  observedAt: stamp,
  expiresAt: stamp,
});
export const mobileScanSchema = z.discriminatedUnion("kind", [
  mobileProductSchema,
  activeItemScanSchema,
]);
export type MobileScan = z.infer<typeof mobileScanSchema>;

export const publicEventSchema = z.strictObject({
  id: z.uuid(),
  title: label(255),
  description: z.string().max(5000),
  startsAt: stamp.nullable(),
  location: label(500).nullable(),
});
export const eventArtworkUrlSchema = z
  .url()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" && !url.username && !url.password && !url.port
      );
    } catch {
      return false;
    }
  });
export const upcomingEventSchema = publicEventSchema.extend({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(80),
  localDate: z.iso.date().nullable(),
  dateLabel: label(120),
  artwork: z
    .strictObject({
      url: eventArtworkUrlSchema,
      alt: label(250),
    })
    .nullable(),
});
export type PublicEvent = z.infer<typeof upcomingEventSchema>;

const eventsBase = {
  ...base,
  kind: z.literal("public-events"),
  tradeNight: z.strictObject({
    title: label(120),
    description: label(500),
    scheduleNote: label(250),
  }),
};
export const publicEventsFeedSchema = z.discriminatedUnion("status", [
  z.strictObject({
    ...eventsBase,
    status: z.literal("ready"),
    items: z.array(upcomingEventSchema),
  }),
  z.strictObject({
    ...eventsBase,
    status: z.literal("unavailable"),
  }),
]);
export type PublicEventsFeed = z.infer<typeof publicEventsFeedSchema>;

export const accountTermKindSchema = z.enum([
  "general",
  "grading",
  "consignment",
]);
export const accountTermDocumentSchema = z.strictObject({
  kind: accountTermKindSchema,
  id: z.uuid(),
  version: label(80),
  title: label(200),
  body: z.string().min(1).max(16000),
  pdfUrl: z
    .string()
    .regex(
      /^\/terms\/(?:general\/[0-9a-f-]{36}|(?:grading|consignment)-[a-z0-9-]{1,80})\.pdf$/,
    ),
});
export const accountTermsSchema = z
  .strictObject({
    ...base,
    kind: z.literal("account-terms"),
    status: z.enum(["accepted", "required", "unavailable"]),
    documents: z.array(accountTermDocumentSchema).max(3),
    missing: z.array(accountTermKindSchema).max(3),
    acceptedAt: stamp.nullable(),
  })
  .refine(
    ({ status, documents, missing, acceptedAt }) => {
      const kinds = new Set([
        ...documents.map((document) => document.kind),
        ...missing,
      ]);
      return (
        kinds.size === 3 &&
        documents.length + missing.length === 3 &&
        (status === "unavailable") === missing.length > 0 &&
        (status === "accepted") === (acceptedAt !== null)
      );
    },
    { message: "Inconsistent terms review state" },
  );
export const accountTermsAcceptanceSchema = z.strictObject({
  accepted: z.literal(true),
  versions: z.strictObject({
    general: z.uuid(),
    grading: z.uuid(),
    consignment: z.uuid(),
  }),
});
export type AccountTermDocument = z.infer<typeof accountTermDocumentSchema>;
export type AccountTerms = z.infer<typeof accountTermsSchema>;
export type AccountTermsAcceptance = z.infer<
  typeof accountTermsAcceptanceSchema
>;

export const mobileInfoSchema = z.strictObject({
  ...base,
  kind: z.literal("customer-info"),
  store: z.strictObject({
    name: z.literal("Northside Collectibles"),
    website: publicLinkSchema,
    address: label(500).nullable(),
    hours: z.array(label(200)).max(14),
    phone: label(40).nullable(),
  }),
  links: z.strictObject({
    privacy: publicLinkSchema.nullable(),
    deletion: publicLinkSchema.nullable(),
    support: publicLinkSchema.nullable(),
  }),
  events: z.discriminatedUnion("status", [
    z.strictObject({
      status: z.literal("ready"),
      items: z.array(publicEventSchema).max(10),
    }),
    z.strictObject({ status: z.literal("unavailable") }),
  ]),
  scanLookupConfigured: z.boolean(),
  // Missing flags are false for legacy servers. Only the owner API can opt in.
  nativeBasketEnabled: z.boolean().optional(),
  nativeWalletEnabled: z.boolean().optional(),
});
// The signed-in retail view is distinct from the legacy redemptions ledger.
// A missing level means reconciliation is pending, even if Cash is available.
const retailAmount = z.number().int().nonnegative().safe();
export const nativeRetailWalletSchema = z.strictObject({
  ...base,
  kind: z.literal("retail-wallet"),
  customerId: z.uuid(),
  observedAt: stamp,
  cash: z.strictObject({
    balanceCents: retailAmount,
    activity: z.array(z.strictObject({
      at: stamp,
      kind: label(80),
      cents: z.number().int().safe(),
      message: label(256).optional(),
    })).max(30),
  }).nullable(),
  level: z.strictObject({
    level: label(64),
    points: retailAmount,
    floor: retailAmount,
    next: z.strictObject({ name: label(64), points: retailAmount }).nullable(),
    resetsAt: stamp.optional(),
    limitedHistory: z.boolean().optional(),
  }).refine(l => l.floor <= l.points && (!l.next || l.next.points > l.points)).nullable(),
});
export type NativeRetailWallet = z.infer<typeof nativeRetailWalletSchema>;

const walletActivity = z.strictObject({
  kind: z.enum(["earned", "reversal"]),
  points: z.number().int().safe(),
  occurredAt: stamp,
  orderReference: label(40).nullable(),
  multiplier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  pointsPerDollar: z.number().int().positive().safe().optional(),
});
export const mobileWalletSchema = z.discriminatedUnion("status", [
  z.strictObject({
    ...base,
    kind: z.literal("wallet"),
    status: z.literal("unavailable"),
    reason: z.enum(["not_launched", "not_enrolled", "disconnected"]),
  }),
  z.strictObject({
    ...base,
    kind: z.literal("wallet"),
    status: z.literal("ready"),
    balance: z.number().int().safe(),
    held: z.number().int().min(0).safe(),
    available: z.number().int().min(0).safe(),
    tier: label(100).nullable(),
    rewards: z
      .array(
        z.strictObject({
          id: z.uuid(),
          title: label(255),
          pointsCost: z.number().int().min(0).safe(),
        }),
      )
      .max(100),
    activity: z.array(walletActivity).max(30).optional(),
    observedAt: stamp,
  }),
]);
export const mobileBreaksSchema = z.strictObject({
  ...base,
  kind: z.literal("customer-breaks"),
  items: z
    .array(
      z.strictObject({
        id: z.uuid(),
        title: label(255),
        status: label(100),
        source: z.enum(["shopify", "legacy"]),
        quantity: z.number().int().min(0).max(100000),
      }),
    )
    .max(100),
});
export type MobileCatalog = z.infer<typeof mobileCatalogSchema>;
export type MobileProduct = z.infer<typeof mobileProductSchema>;
export type MobileInfo = z.infer<typeof mobileInfoSchema>;
export type MobileWallet = z.infer<typeof mobileWalletSchema>;
export type MobileBreaks = z.infer<typeof mobileBreaksSchema>;
export type CatalogInput = z.infer<typeof catalogInputSchema>;
export const deletionInputSchema = z.strictObject({
  confirmation: z.literal("DELETE MY ACCOUNT"),
});
export const mobileDeletionSchema = z.strictObject({
  ...base,
  kind: z.literal("deletion-request"),
  request: z
    .strictObject({
      id: z.uuid(),
      status: z.enum(["requested", "processing", "completed", "rejected"]),
      createdAt: stamp,
    })
    .nullable(),
});
export type MobileDeletion = z.infer<typeof mobileDeletionSchema>;
/** Current observations are deliberately short lived; no offline price/stock fallback. */
export function currentObservation(
  value: { observedAt: string; expiresAt: string },
  now = Date.now(),
) {
  const observed = Date.parse(value.observedAt),
    expires = Date.parse(value.expiresAt);
  return (
    Number.isFinite(observed) &&
    Number.isFinite(expires) &&
    observed <= now + 5000 &&
    expires > now &&
    expires > observed &&
    expires - observed <= 60000
  );
}
