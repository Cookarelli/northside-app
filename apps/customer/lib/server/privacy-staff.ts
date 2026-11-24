import "server-only";
import { type Actor, type Sql, requireRole } from "./db";
import { AccessError } from "./security";

const pageSize = 30;
const reference = /^[A-Za-z0-9][A-Za-z0-9._-]{2,119}$/;
const requestId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type StaffPrivacyRequest = {
  id: string;
  customer_id: string | null;
  shopify_subject: string | null;
  status: "requested" | "processing" | "completed" | "rejected";
  created_at: Date;
  processing_staff_id: string | null;
  processing_at: Date | null;
  completed_staff_id: string | null;
  completed_at: Date | null;
  fulfillment_reference: string | null;
  confirmation_reference: string | null;
};

export function staffPrivacyPageParams(url: URL) {
  const keys = [...url.searchParams.keys()];
  const view = url.searchParams.get("view") ?? "open";
  const page = url.searchParams.get("page") ?? "1";
  if (
    keys.some((key) => key !== "page" && key !== "view") ||
    new Set(keys).size !== keys.length ||
    (view !== "open" && view !== "history") ||
    !/^[1-9][0-9]{0,3}$/.test(page)
  )
    throw new AccessError(400, "invalid_privacy_queue_query");
  return { view, page: Number(page) } as const;
}

export async function listStaffPrivacyRequests(
  db: Sql,
  actor: Actor,
  view: "open" | "history",
  page: number,
) {
  requireRole(actor, ["owner", "admin"]);
  const { rows } = await db.query<StaffPrivacyRequest>(
    `select r.id, r.status, r.created_at,
            case when r.status in ('requested', 'processing') then r.customer_id end as customer_id,
            r.processing_staff_id, r.processing_at, r.completed_staff_id,
            r.completed_at, r.fulfillment_reference, r.confirmation_reference,
            (select case when count(*) = 1 then min(i.subject) end
               from ns.customer_identities i
               where i.tenant_id = r.tenant_id and i.customer_id = r.customer_id
                 and r.status in ('requested', 'processing')) as shopify_subject
     from ns.mobile_privacy_requests r
     where r.tenant_id = $1 and r.status = any($2::text[])
     order by ${view === "open" ? "r.created_at, r.id" : "r.updated_at desc, r.id desc"}
     limit $3 offset $4`,
    [
      actor.tenant_id,
      view === "open" ? ["requested", "processing"] : ["completed", "rejected"],
      pageSize + 1,
      (page - 1) * pageSize,
    ],
  );
  return { requests: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function updateStaffPrivacyRequest(
  db: Sql,
  actor: Actor,
  input: unknown,
) {
  requireRole(actor, ["owner", "admin"]);
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new AccessError(400, "invalid_privacy_action");
  const data = input as Record<string, unknown>;
  const { id, action, fulfillmentReference, confirmationReference } = data;
  if (typeof id !== "string" || !requestId.test(id))
    throw new AccessError(400, "invalid_privacy_request_id");
  if (action === "start") {
    if (Object.keys(data).length !== 2)
      throw new AccessError(400, "invalid_privacy_action");
  } else if (action === "complete") {
    if (
      Object.keys(data).length !== 5 ||
      data.verified !== true ||
      typeof fulfillmentReference !== "string" ||
      !reference.test(fulfillmentReference) ||
      typeof confirmationReference !== "string" ||
      !reference.test(confirmationReference)
    )
      throw new AccessError(400, "privacy_completion_evidence_required");
  } else {
    throw new AccessError(400, "invalid_privacy_action");
  }

  const next = action === "start" ? "processing" : "completed";
  const previous = action === "start" ? "requested" : "processing";
  const { rows } = await db.query<Pick<StaffPrivacyRequest, "id" | "status">>(
    `update ns.mobile_privacy_requests
     set status = $3, fulfillment_reference = $4, confirmation_reference = $5
     where tenant_id = $1 and id = $2 and status = $6
     returning id, status`,
    [
      actor.tenant_id,
      id,
      next,
      action === "complete" ? fulfillmentReference : null,
      action === "complete" ? confirmationReference : null,
      previous,
    ],
  );
  if (rows[0]) return rows[0];

  const current = await db.query<{ status: StaffPrivacyRequest["status"] }>(
    "select status from ns.mobile_privacy_requests where tenant_id = $1 and id = $2",
    [actor.tenant_id, id],
  );
  if (!current.rows[0]) throw new AccessError(404, "privacy_request_not_found");
  throw new AccessError(409, "privacy_request_state_changed");
}
