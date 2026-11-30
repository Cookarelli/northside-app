import "server-only";
import { requireRole, type Actor, type Sql } from "./db";
import { TENANT } from "./providers";
import { AccessError } from "./security";

export const POS_PROMOTION_LOCATIONS = [
  { id: "gid://shopify/Location/121087263089", name: "Retail Floor" },
  { id: "gid://shopify/Location/128939655537", name: "Lounge" },
] as const;

export type PosPromotionInput = {
  centralDate: string;
  multiplier: 2 | 3;
  locations: string[];
};

export type PosPromotion = PosPromotionInput & {
  id: string;
  version: number;
  startsAt: string;
  endsAt: string;
  canceledAt: string | null;
  editable: boolean;
};

type PromotionRow = Omit<PosPromotion, "startsAt" | "endsAt" | "canceledAt"> & {
  startsAt: Date | string;
  endsAt: Date | string;
  canceledAt: Date | string | null;
};

const projection = `id, central_date::text as "centralDate", multiplier, locations, version,
  starts_at as "startsAt", ends_at as "endsAt", canceled_at as "canceledAt",
  (canceled_at is null and starts_at > clock_timestamp()) as editable`;

function present(row: PromotionRow): PosPromotion {
  return {
    ...row,
    startsAt: new Date(row.startsAt).toISOString(),
    endsAt: new Date(row.endsAt).toISOString(),
    canceledAt: row.canceledAt ? new Date(row.canceledAt).toISOString() : null,
  };
}

function scheduleInput(value: PosPromotionInput) {
  const { centralDate, multiplier, locations } = value;
  const date = new Date(`${centralDate}T00:00:00Z`);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(centralDate) ||
    centralDate.startsWith("0000-") ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== centralDate ||
    ![2, 3].includes(multiplier) ||
    !Array.isArray(locations) ||
    locations.length === 0
  )
    throw new AccessError(400, "invalid_pos_promotion");

  const selected = POS_PROMOTION_LOCATIONS.filter(({ id }) =>
    locations.includes(id),
  );
  if (selected.length !== locations.length)
    throw new AccessError(400, "invalid_pos_promotion");

  return { centralDate, multiplier, locations: selected.map(({ id }) => id) };
}

async function qaStaff(db: Sql, actor: Actor) {
  if (process.env.NODE_ENV === "production")
    throw new AccessError(404, "not_found");
  requireRole(actor, ["owner", "admin"]);
  if (!actor.staff_id || actor.tenant_id !== TENANT)
    throw new AccessError(403, "staff_permission_required");
  const { rows } = await db.query<{ local: boolean }>(
    "select inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet) as local",
  );
  if (rows[0]?.local !== true)
    throw new AccessError(403, "pos_qa_loopback_database_required");
  return actor.staff_id;
}

async function assertFutureDay(db: Sql, date: string) {
  const { rows } = await db.query<{ future: boolean }>(
    `select ($1::date::timestamp at time zone 'America/Chicago') > clock_timestamp() as future`,
    [date],
  );
  if (rows[0]?.future !== true)
    throw new AccessError(409, "pos_promotion_started");
}

async function assertEditable(
  db: Sql,
  tenant: string,
  id: string,
  version: number,
) {
  if (
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    version > 2147483647
  )
    throw new AccessError(400, "invalid_pos_promotion");

  const { rows } = await db.query<Pick<PromotionRow, "version" | "editable">>(
    `select version, (canceled_at is null and starts_at > clock_timestamp()) as editable
     from ns.loyalty_pos_qa_promotions where tenant_id=$1 and id=$2`,
    [tenant, id],
  );
  const row = rows[0];
  if (!row) throw new AccessError(404, "pos_promotion_not_found");
  if (row.version !== version)
    throw new AccessError(409, "pos_promotion_conflict");
  if (!row.editable) throw new AccessError(409, "pos_promotion_started");
}

async function write(
  db: Sql,
  actor: Actor,
  action: "create" | "edit" | "cancel",
  statement: string,
  params: unknown[],
) {
  try {
    const { rows } = await db.query<PromotionRow>(statement, params);
    if (!rows[0]) throw new AccessError(409, "pos_promotion_conflict");
    const promotion = present(rows[0]);
    await db.query(
      "insert into ns.loyalty_audit(tenant_id,actor_id,action,object_id,reason) values($1,$2,$3,$4,$5)",
      [
        actor.tenant_id,
        actor.staff_id,
        `pos_qa_promotion.${action}`,
        promotion.id,
        JSON.stringify(promotion),
      ],
    );
    return promotion;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23505" &&
      "constraint" in error &&
      (error.constraint === "pos_qa_promotion_retail_day" ||
        error.constraint === "pos_qa_promotion_lounge_day")
    )
      throw new AccessError(409, "pos_promotion_overlap");
    throw error;
  }
}

export async function listPosPromotions(db: Sql, actor: Actor) {
  await qaStaff(db, actor);
  const { rows } = await db.query<PromotionRow>(
    `select ${projection} from ns.loyalty_pos_qa_promotions where tenant_id=$1 order by central_date desc, id`,
    [actor.tenant_id],
  );
  return rows.map(present);
}

export async function createPosPromotion(
  db: Sql,
  actor: Actor,
  value: PosPromotionInput,
) {
  const staffId = await qaStaff(db, actor);
  const { centralDate, multiplier, locations } = scheduleInput(value);
  await assertFutureDay(db, centralDate);
  return write(
    db,
    actor,
    "create",
    `insert into ns.loyalty_pos_qa_promotions (tenant_id, central_date, multiplier, locations, created_by, updated_by)
     values ($1, $2, $3, $4, $5, $5) returning ${projection}`,
    [actor.tenant_id, centralDate, multiplier, locations, staffId],
  );
}

export async function editPosPromotion(
  db: Sql,
  actor: Actor,
  id: string,
  version: number,
  value: PosPromotionInput,
) {
  const staffId = await qaStaff(db, actor);
  const { centralDate, multiplier, locations } = scheduleInput(value);
  await assertEditable(db, actor.tenant_id, id, version);
  await assertFutureDay(db, centralDate);
  return write(
    db,
    actor,
    "edit",
    `update ns.loyalty_pos_qa_promotions set central_date=$4, multiplier=$5, locations=$6,
       updated_by=$7, updated_at=clock_timestamp(), version=version+1
     where tenant_id=$1 and id=$2 and version=$3 and canceled_at is null and starts_at > clock_timestamp()
     returning ${projection}`,
    [actor.tenant_id, id, version, centralDate, multiplier, locations, staffId],
  );
}

export async function cancelPosPromotion(
  db: Sql,
  actor: Actor,
  id: string,
  version: number,
) {
  const staffId = await qaStaff(db, actor);
  await assertEditable(db, actor.tenant_id, id, version);
  return write(
    db,
    actor,
    "cancel",
    `update ns.loyalty_pos_qa_promotions set canceled_at=clock_timestamp(), updated_by=$4,
       updated_at=clock_timestamp(), version=version+1
     where tenant_id=$1 and id=$2 and version=$3 and canceled_at is null and starts_at > clock_timestamp()
     returning ${projection}`,
    [actor.tenant_id, id, version, staffId],
  );
}

export async function resolvePosPromotion(
  db: Sql,
  tenant: string,
  locationId: string,
  paidAt: string,
) {
  const { rows } = await db.query<{
    id: string;
    version: number;
    multiplier: 2 | 3;
  }>(
    `select id, version, multiplier from ns.loyalty_pos_qa_promotions
     where tenant_id=$1 and $2=any(locations) and canceled_at is null
       and central_date=($3::timestamptz at time zone 'America/Chicago')::date
       and starts_at <= $3::timestamptz and $3::timestamptz < ends_at`,
    [tenant, locationId, paidAt],
  );
  return rows[0] ?? null;
}
