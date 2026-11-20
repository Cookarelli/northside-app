import "server-only";
import { redirect } from "next/navigation";
import { fixturesAllowed } from "../policy.mjs";
import { readAccountTerms } from "./account-terms";
import { privateRequest } from "./http";
import { accountTermsReviewPath } from "./security";

export async function reviewAccountTermsBefore(returnTo: string) {
  if (fixturesAllowed(process.env)) return;
  const needsReview = await privateRequest(
    async (db, actor) => {
      if (!actor.customer_id) return false;
      return (
        (await readAccountTerms(db, actor).catch(() => null))?.status !==
        "accepted"
      );
    },
    { allowUnaccepted: true },
  ).catch(() => false);
  if (needsReview) redirect(accountTermsReviewPath(returnTo));
}
