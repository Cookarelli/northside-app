import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { accountTermsReviewPath } from "@/lib/server/security";
import { readWebWallet } from "@/lib/server/wallet";
import styles from "./wallet.module.css";

export const metadata: Metadata = { title: "Wallet" };

const balance = new Intl.NumberFormat("en-US");
const movement = new Intl.NumberFormat("en-US", { signDisplay: "always" });
const movementDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/Chicago",
});

export default async function WalletPage() {
  const wallet = await readWebWallet();
  const signIn = accountTermsReviewPath("/wallet");
  if (wallet.state === "terms_review") redirect(signIn);

  return (
    <div className="loyalty-workspace">
      <div className="intro">
        <h1>Your Wallet</h1>
      </div>

      {wallet.state === "signed_out" && (
        <section className="panel" aria-labelledby="wallet-sign-in">
          <h2 id="wallet-sign-in">Sign in to your Wallet</h2>
          <p>
            Use your Northside Shopify account to see your points and activity.
          </p>
          <Link className="button" href={signIn} prefetch={false}>
            Sign in with Shopify
          </Link>
        </section>
      )}

      {wallet.state === "unavailable" && (
        <section className="panel" aria-labelledby="wallet-unavailable">
          <h2 id="wallet-unavailable">Wallet temporarily unavailable</h2>
          <p>We couldn’t load your points or activity.</p>
          <form action="/wallet" method="get">
            <button className="button secondary" type="submit">
              Try again
            </button>
          </form>
        </section>
      )}

      {wallet.state === "ready" && (
        <>
          <section className="loyalty-balance" aria-labelledby="wallet-points">
            <div>
              <p id="wallet-points">Available points</p>
              <strong>{balance.format(wallet.points)}</strong>
            </div>
          </section>
          <section className="panel" aria-labelledby="wallet-activity">
            <h2 id="wallet-activity">Recent activity</h2>
            {wallet.activity.length ? (
              <ol className={styles.activity} role="list">
                {wallet.activity.map((entry, index) => {
                  const reversal = entry.kind === "reversal";
                  const points = Math.abs(entry.points) * (reversal ? -1 : 1);
                  return (
                    <li
                      className="loyalty-row"
                      key={`${entry.occurredAt}-${index}`}
                    >
                      <div>
                        <strong>
                          {reversal ? "Points reversed" : "Points earned"}
                        </strong>
                        <div className="small">
                          <time dateTime={entry.occurredAt}>
                            {movementDate.format(new Date(entry.occurredAt))}
                          </time>
                          {entry.orderReference &&
                            ` · Order ${entry.orderReference}`}
                          {entry.multiplier && entry.pointsPerDollar
                            ? ` · ${entry.multiplier}× points (${entry.pointsPerDollar} ${entry.pointsPerDollar === 1 ? "point" : "points"} per eligible dollar)`
                            : null}
                        </div>
                      </div>
                      <strong className="loyalty-points">
                        {movement.format(points)} pts
                      </strong>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p>There’s no points activity yet.</p>
            )}
          </section>
          <Link className="back" href="/account" prefetch={false}>
            Your account
          </Link>
        </>
      )}
    </div>
  );
}
