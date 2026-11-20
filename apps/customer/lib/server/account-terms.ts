import "server-only";
import { requireCustomer, type Actor, type Sql } from "./db";
import { AccessError } from "./security";
import { websiteServiceTerms } from "../website-service-terms";
import { serviceTermsPdfs } from "../../../../packages/customer-contracts/src/service-terms-documents";
import { MOBILE_CONTRACT_VERSION } from "../../../../packages/customer-contracts/src/mobile";
import {
  accountTermKindSchema,
  accountTermsAcceptanceSchema,
  accountTermsSchema,
  type AccountTermDocument,
  type AccountTerms,
} from "../../../../packages/customer-contracts/src/mvp";

type Term = {
  kind: AccountTermDocument["kind"];
  id: string;
  version: string;
  title: string;
  body: string;
};

async function documents(db: Sql, actor: Actor) {
  requireCustomer(actor);
  const { rows } = await db.query<Term>(
    `with general as (
       select id, version, title, body from ns.general_account_terms
       where tenant_id=$1 order by revision desc limit 1
     ), services as (
       select distinct on (service) service as kind, id, version, title, body
       from ns.service_terms where tenant_id=$1 order by service, revision desc
     )
     select 'general' as kind, id, version, title, body from general
     union all select kind, id, version, title, body from services`,
    [actor.tenant_id],
  );

  return accountTermKindSchema.options.flatMap(
    (kind): AccountTermDocument[] => {
      const term = rows.find((row) => row.kind === kind);
      if (!term) return [];
      if (kind === "general")
        return [{ ...term, pdfUrl: `/terms/general/${term.id}.pdf` }];
      const copy = websiteServiceTerms[kind];
      // The downloadable copy must match the currently published DB version and text.
      if (
        term.version !== copy.version ||
        term.title !== copy.title ||
        term.body !== copy.body
      )
        return [];
      return [{ ...term, pdfUrl: serviceTermsPdfs[kind].path }];
    },
  );
}

export async function readAccountTerms(
  db: Sql,
  actor: Actor,
): Promise<AccountTerms> {
  const current = await documents(db, actor);
  const missing = accountTermKindSchema.options.filter(
    (kind) => !current.some((document) => document.kind === kind),
  );
  let acceptedAt: string | null = null;
  if (!missing.length) {
    const { rows } = await db.query<{ accepted_at: Date | string }>(
      `select accepted_at from ns.account_terms_acceptances
       where tenant_id=$1 and customer_id=$2
         and general_terms_id=$3 and grading_terms_id=$4 and consignment_terms_id=$5`,
      [actor.tenant_id, actor.customer_id, ...current.map((term) => term.id)],
    );
    if (rows[0]) acceptedAt = new Date(rows[0].accepted_at).toISOString();
  }
  return accountTermsSchema.parse({
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "account-terms",
    status: missing.length
      ? "unavailable"
      : acceptedAt
        ? "accepted"
        : "required",
    documents: current,
    missing,
    acceptedAt,
  });
}

export async function requireAccountTerms(db: Sql, actor: Actor) {
  if ((await readAccountTerms(db, actor)).status !== "accepted")
    throw new AccessError(403, "account_terms_required");
}

export async function acceptAccountTerms(
  db: Sql,
  actor: Actor,
  input: unknown,
) {
  const parsed = accountTermsAcceptanceSchema.safeParse(input);
  if (!parsed.success) throw new AccessError(400, "invalid_request");
  const { versions } = parsed.data;
  const current = await readAccountTerms(db, actor);
  if (current.status === "unavailable")
    throw new AccessError(403, "account_terms_required");
  if (current.documents.some((term) => versions[term.kind] !== term.id))
    throw new AccessError(409, "account_terms_changed");

  const { rows } = await db.query<{ accepted: boolean }>(
    "select ns.accept_account_terms($1,$2,$3) as accepted",
    [versions.general, versions.grading, versions.consignment],
  );
  if (!rows[0]?.accepted) throw new AccessError(409, "account_terms_changed");
  return readAccountTerms(db, actor);
}
