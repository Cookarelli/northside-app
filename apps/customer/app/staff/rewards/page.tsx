import Link from "next/link";
import { LoyaltyWorkspace } from "@/components/loyalty-workspace";
import { fixturesAllowed } from "@/lib/policy.mjs";
import { privateRequest } from "@/lib/server/http";

export default async function Page() {
  const fixture = fixturesAllowed(process.env);
  const canSchedule =
    process.env.NODE_ENV !== "production" && !fixture
      ? await privateRequest(
          async (_db, actor) =>
            actor.staff_role === "owner" || actor.staff_role === "admin",
        ).catch(() => false)
      : false;
  return (
    <>
      {canSchedule ? (
        <nav className="loyalty-workspace" aria-label="Points promotions">
          <Link
            className="button secondary"
            href="/staff/rewards/promotions"
            prefetch={false}
          >
            Schedule points promotions
          </Link>
        </nav>
      ) : null}
      <LoyaltyWorkspace staff fixture={fixture} />
    </>
  );
}
