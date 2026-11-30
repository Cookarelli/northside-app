import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { privateRequest } from "@/lib/server/http";
import {
  listPosPromotions,
  POS_PROMOTION_LOCATIONS,
  type PosPromotion,
} from "@/lib/server/pos-promotions";
import { AccessError } from "@/lib/server/security";
import styles from "./promotions.module.css";

export const metadata: Metadata = { title: "Points promotions" };

const actionPath = "/api/private/loyalty/promotions";
const centralTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Chicago",
});
const notices: Record<string, string> = {
  created: "Promotion scheduled.",
  edited: "Promotion updated.",
  canceled: "Promotion canceled.",
  invalid_pos_promotion:
    "Choose a valid Central date, multiplier, and location.",
  pos_promotion_overlap: "A promotion already covers that date and location.",
  pos_promotion_started:
    "Only promotions that have yet to start can be changed.",
  pos_promotion_conflict:
    "The schedule changed. Review the latest version below.",
  pos_promotion_not_found: "That promotion is no longer available.",
};

function PromotionFields({ promotion }: { promotion?: PosPromotion }) {
  return (
    <>
      <div className="loyalty-form-grid">
        <label>
          Central date
          <input
            type="date"
            name="centralDate"
            defaultValue={promotion?.centralDate}
            required
          />
        </label>
        <label>
          Multiplier
          <select name="multiplier" defaultValue={promotion?.multiplier ?? 2}>
            <option value="2">2× points</option>
            <option value="3">3× points</option>
          </select>
        </label>
      </div>
      <fieldset className={styles.locations}>
        <legend>Locations</legend>
        {POS_PROMOTION_LOCATIONS.map(({ id, name }) => (
          <label className="loyalty-check" key={id}>
            <input
              type="checkbox"
              name="location"
              value={id}
              defaultChecked={promotion?.locations.includes(id)}
            />
            {name}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function PromotionFieldsVersion({ promotion }: { promotion: PosPromotion }) {
  return (
    <>
      <input type="hidden" name="id" value={promotion.id} />
      <input type="hidden" name="version" value={promotion.version} />
    </>
  );
}

function PromotionCard({ promotion }: { promotion: PosPromotion }) {
  const locations = POS_PROMOTION_LOCATIONS.filter(({ id }) =>
    promotion.locations.includes(id),
  ).map(({ name }) => name);
  const status = promotion.canceledAt
    ? "Canceled"
    : promotion.editable
      ? "Scheduled"
      : "Started";
  return (
    <article
      className="loyalty-card"
      aria-label={`Promotion ${promotion.centralDate}`}
    >
      <div className={styles.cardHeader}>
        <h3>
          <time dateTime={promotion.centralDate}>{promotion.centralDate}</time>
          {` · ${promotion.multiplier}× points`}
        </h3>
        <p>{status}</p>
      </div>
      <p>{locations.join(" and ")}</p>
      <p className="small">
        <time dateTime={promotion.startsAt}>
          {centralTime.format(new Date(promotion.startsAt))}
        </time>
        {" to "}
        <time dateTime={promotion.endsAt}>
          {centralTime.format(new Date(promotion.endsAt))}
        </time>
        {" Central time"}
      </p>
      {promotion.editable ? (
        <>
          <details>
            <summary>Edit promotion</summary>
            <form action={actionPath} method="post" aria-label="Edit promotion">
              <input type="hidden" name="action" value="edit" />
              <PromotionFieldsVersion promotion={promotion} />
              <PromotionFields promotion={promotion} />
              <button className="button" type="submit">
                Save changes
              </button>
            </form>
          </details>
          <form action={actionPath} method="post" aria-label="Cancel promotion">
            <input type="hidden" name="action" value="cancel" />
            <PromotionFieldsVersion promotion={promotion} />
            <button className="button secondary" type="submit">
              Cancel promotion
            </button>
          </form>
        </>
      ) : null}
    </article>
  );
}

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const [promotions, { result }] = await Promise.all([
    privateRequest(listPosPromotions).catch((error: unknown) => {
      if (error instanceof AccessError) {
        if (error.status === 401) redirect("/staff/login");
        if (error.status === 403 || error.status === 404) notFound();
      }
      return null;
    }),
    searchParams,
  ]);
  const notice =
    typeof result === "string" && Object.hasOwn(notices, result)
      ? notices[result]
      : undefined;
  const isSuccess =
    result === "created" || result === "edited" || result === "canceled";
  return (
    <div className={`loyalty-workspace ${styles.workspace}`}>
      <div className="intro">
        <Link href="/staff/rewards" className="back">
          Rewards desk
        </Link>
        <h1>Points promotions</h1>
        <p>
          QA schedules cover one Central calendar day, from midnight up to the
          next midnight. Each location can have one promotion per day.
        </p>
      </div>
      {notice ? (
        <p className="loyalty-notice" role={isSuccess ? "status" : "alert"}>
          {notice}
        </p>
      ) : null}
      {promotions ? (
        <>
          <section className="panel" aria-labelledby="pos-promotion-form">
            <h2 id="pos-promotion-form">Schedule a points day</h2>
            <form
              action={actionPath}
              method="post"
              aria-labelledby="pos-promotion-form"
            >
              <input type="hidden" name="action" value="create" />
              <PromotionFields />
              <button className="button" type="submit">
                Schedule promotion
              </button>
            </form>
          </section>
          <section aria-labelledby="pos-promotion-schedule">
            <h2 id="pos-promotion-schedule">Promotion schedule</h2>
            {promotions.length ? (
              promotions.map((promotion) => (
                <PromotionCard key={promotion.id} promotion={promotion} />
              ))
            ) : (
              <p>There are no scheduled or past promotions.</p>
            )}
          </section>
        </>
      ) : (
        <p className="loyalty-notice" role="alert">
          Promotion scheduling temporarily unavailable.
        </p>
      )}
    </div>
  );
}
