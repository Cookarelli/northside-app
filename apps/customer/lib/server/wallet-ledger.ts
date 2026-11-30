import "server-only";
import { requireCustomer, type Actor, type Sql } from "./db";
import { SHOP, TENANT } from "./providers";
import { AccessError } from "./security";

const ownedBalance = `
  select a.tenant_id, a.customer_id, a.id, a.cached_points, a.enrolled_at,
    (select coalesce(sum(r.points), 0)
     from ns.redemption_reservations r
     where r.tenant_id = a.tenant_id and r.customer_id = a.customer_id
       and r.status in ('held', 'review')) as held
  from ns.loyalty_accounts a
  where a.tenant_id = $1 and a.customer_id = $2`;

type BalanceRow = {
  id: string;
  cached_points: string;
  enrolled_at: string | null;
  held: string;
};

export async function readOwnedWalletBalance(db: Sql, actor: Actor) {
  requireCustomer(actor);
  const { rows } = await db.query<BalanceRow>(ownedBalance, [
    actor.tenant_id,
    actor.customer_id,
  ]);
  return rows[0] ?? null;
}

export function availableWalletPoints(balance: number, held: number) {
  return Math.max(0, balance - held);
}

export type WebWalletActivity = {
  kind: "earned" | "reversal";
  points: number;
  occurredAt: string;
  orderReference: string | null;
  multiplier?: 1 | 2 | 3;
  pointsPerDollar?: number;
};

type WebWalletRow = {
  cached_points: string | null;
  held: string | null;
  activity: (Omit<WebWalletActivity, "multiplier" | "pointsPerDollar"> & {
    multiplier: unknown;
    pointsPerDollar: unknown;
  })[];
};

export async function readOwnedWalletSnapshot(db: Sql, actor: Actor) {
  requireCustomer(actor);
  if (actor.tenant_id !== TENANT) throw new AccessError(403, "wrong_shop");

  const { rows } = await db.query<WebWalletRow>(
    `with balance as (${ownedBalance})
     select balance.cached_points, balance.held,
       (select coalesce(jsonb_agg(jsonb_build_object(
           'kind', activity.kind, 'points', activity.points,
           'occurredAt', activity.created_at, 'orderReference', activity.name,
           'multiplier', activity.multiplier, 'pointsPerDollar', activity.rate
         ) order by activity.created_at desc, activity.id desc), '[]'::jsonb)
        from (
          select l.id, l.kind, l.points, l.created_at, o.name,
            a.eligibility #> '{posAward,multiplier}' as multiplier,
            a.eligibility #> '{posAward,pointsPerDollar}' as rate
          from ns.loyalty_ledger l
          left join ns.shopify_orders o on o.tenant_id = mapping.tenant_id
            and o.shop = mapping.shop and o.shopify_customer_id = mapping.shopify_id
            and o.order_id = substring(l.source_object from '^(gid://shopify/Order/[0-9]+)(?:/|$)')
          left join ns.loyalty_line_allocations a on a.tenant_id = l.tenant_id
            and a.customer_id = l.customer_id and a.rule_id = l.rule_id
            and a.order_id = substring(l.source_object from '^(gid://shopify/Order/[0-9]+)/')
            and a.line_id = substring(l.source_object from '^gid://shopify/Order/[0-9]+/(gid://shopify/LineItem/[0-9]+)$')
          where l.tenant_id = mapping.tenant_id and l.customer_id = mapping.customer_id
            and l.kind in ('earned', 'reversal')
          order by l.created_at desc, l.id desc
          limit 30
        ) activity) as activity
     from ns.shopify_customers mapping
     left join balance on balance.tenant_id = mapping.tenant_id
       and balance.customer_id = mapping.customer_id
     where mapping.tenant_id = $1 and mapping.customer_id = $2 and mapping.shop = $3`,
    [actor.tenant_id, actor.customer_id, SHOP],
  );
  const result = rows[0];
  if (!result) return null;

  const balance = Number(result.cached_points ?? 0);
  const held = Number(result.held ?? 0);
  const points = availableWalletPoints(balance, held);
  if (![balance, held, points].every(Number.isSafeInteger) || held < 0)
    throw new AccessError(503, "service_unavailable");

  return {
    balance,
    held,
    points,
    activity: result.activity.map(
      ({
        kind,
        points,
        occurredAt,
        orderReference,
        multiplier,
        pointsPerDollar,
      }): WebWalletActivity => ({
        kind,
        points,
        occurredAt: new Date(occurredAt).toISOString(),
        orderReference:
          orderReference &&
          /^(?=.{1,40}$)(?=.*\d)#?[a-z0-9]+(?:[-_][a-z0-9]+)*$/i.test(
            orderReference,
          )
            ? orderReference
            : null,
        ...((multiplier === 1 || multiplier === 2 || multiplier === 3) &&
        typeof pointsPerDollar === "number" &&
        Number.isSafeInteger(pointsPerDollar) &&
        pointsPerDollar > 0
          ? { multiplier, pointsPerDollar }
          : {}),
      }),
    ),
  };
}

export async function readOwnedWebWallet(db: Sql, actor: Actor) {
  const snapshot = await readOwnedWalletSnapshot(db, actor);
  return snapshot && { points: snapshot.points, activity: snapshot.activity };
}
