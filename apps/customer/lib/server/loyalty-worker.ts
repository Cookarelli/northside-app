import "server-only";
import { transaction, type Sql } from "./db";
import { TENANT } from "./providers";
import { adminQuery } from "./admin-shopify";
import {
  loyaltyGate,
  reconcileLoyaltyOrder,
  type LoyaltyMode,
} from "./loyalty";
import { fetchLoyaltyOrder } from "./loyalty-orders";
import type { verifyDelivery } from "./order-jobs";
import type { Query } from "./storefront";
import { ShopifyLoyaltyDiscountAdapter } from "./loyalty-discounts";
import { AccessError } from "./security";
import {
  claimLoyaltyJob,
  validJob,
  finishJob,
  failLoyaltyJob,
  issueReward,
  deactivateReward,
  recordVoucherUsage,
} from "./loyalty-redemption";
export async function enqueueLoyaltyOrder(
  db: Sql,
  orderId: string,
  sourceId: string,
) {
  await db.query(
    "insert into ns.loyalty_jobs(tenant_id,kind,object_id,source_id) values($1,'order',$2,$3) on conflict(tenant_id,kind,source_id) do nothing",
    [TENANT, orderId, sourceId],
  );
}
async function reconcileWorkerOrder(
  db: Sql,
  query: Query,
  orderId: string,
  mode: LoyaltyMode,
) {
  await db.query("select pg_advisory_xact_lock(hashtext($1))", [
    TENANT + "/loyalty-order/" + orderId,
  ]);
  const order = await fetchLoyaltyOrder(
    query,
    orderId,
    mode === "sample" ? "pos-qa" : "existing",
  );
  if (mode === "live") await recordVoucherUsage(db, order);
  return reconcileLoyaltyOrder(db, order, mode, TENANT, {
    requirePosQa: mode === "sample",
  });
}

export async function reconcileQaPosLoyaltyEvent(
  db: Sql,
  query: Query,
  event: ReturnType<typeof verifyDelivery>,
) {
  loyaltyGate("sample", "earning");
  if (
    !["orders/paid", "orders/updated", "refunds/create"].includes(event.topic)
  )
    throw new AccessError(400, "unsupported_pos_qa_topic");
  const { rows } = await db.query<{ local: boolean }>(
    "select inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet) as local",
  );
  if (rows[0]?.local !== true)
    throw new AccessError(403, "pos_qa_loopback_database_required");
  return reconcileWorkerOrder(db, query, event.orderId, "sample");
}

export async function runLoyaltyJobs(limit = 10) {
  if (!loyaltyGate("live", "earning") && !loyaltyGate("live", "redemption"))
    return { state: "program_not_launched", attempted: 0, failed: 0 };
  let attempted = 0,
    failed = 0;
  await transaction("loyalty", (db) =>
    db.query(
      "update ns.loyalty_jobs set state='review',last_error='lease_retry_limit' where tenant_id=$1 and state='processing' and lease_until<now() and attempts>=8",
      [TENANT],
    ),
  );
  for (let i = 0; i < Math.min(100, limit); i++) {
    const job = await transaction("loyalty", (db) => claimLoyaltyJob(db));
    if (!job) break;
    attempted++;
    try {
      const query = await adminQuery();
      if (job.kind !== "order") {
        if (process.env.SHOPIFY_LOYALTY_CHECKOUT_VERIFIED !== "true")
          throw new AccessError(503, "loyalty_checkout_verification_required");
        const access = await query<{
          currentAppInstallation: { accessScopes: { handle: string }[] };
        }>(
          "query LoyaltyScopes { currentAppInstallation { accessScopes { handle } } }",
          {},
        );
        const scopes =
          access.currentAppInstallation?.accessScopes.map((s) => s.handle) ||
          [];
        if (!scopes.includes("write_discounts"))
          throw new AccessError(503, "discount_scopes_required");
      }
      if (job.kind === "order") {
        await transaction("loyalty", async (db) => {
          if (!(await validJob(db, job))) return;
          const result = await reconcileWorkerOrder(
            db,
            query,
            job.object_id,
            "live",
          );
          await finishJob(
            db,
            job,
            result.state === "review" || result.state === "ownership_review"
              ? "review"
              : "complete",
            result.state === "review" ? "order_review_required" : null,
          );
        });
      } else {
        const adapter = new ShopifyLoyaltyDiscountAdapter(query);
        await transaction("loyalty", async (db) => {
          if (job.kind === "issue") await issueReward(db, job, adapter);
          else await deactivateReward(db, job, adapter);
        });
      }
    } catch {
      await transaction("loyalty", (db) => failLoyaltyJob(db, job));
      failed++;
    }
  }
  return { state: "processed", attempted, failed };
}
