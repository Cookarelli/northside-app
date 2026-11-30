import { LogoutControl } from "./logout";
import Link from "next/link";
import { StaffInvite } from "./staff-invite";
import { StaffHome, StaffSignedOut } from "./staff-home";
import { privateRequest } from "@/lib/server/http";
import { authReadiness } from "@/lib/server/providers";
import { consignmentItems } from "@/lib/server/consignment";
import { consignmentStates } from "@/lib/consignment";
import { ConsignmentWorkspace } from "./consignment-workspace";
import { requireRole, requireCustomer } from "@/lib/server/db";
import { loadCustomerAccount } from "@/lib/server/customer-commerce";
import { readAccountTerms } from "@/lib/server/account-terms";
import { AccountTermsReview } from "./account-terms-review";
export function SignOut({
  providerLogout = false,
}: {
  providerLogout?: boolean;
}) {
  return <LogoutControl providerLogout={providerLogout} />;
}
export async function LiveAccount({
  returnTo = "/account",
}: { returnTo?: string } = {}) {
  const identity = await privateRequest(
    async (db, actor) => {
      requireCustomer(actor);
      return { terms: await readAccountTerms(db, actor).catch(() => null) };
    },
    { allowUnaccepted: true },
  ).catch(() => null);
  const signed = identity !== null;
  const terms = identity?.terms ?? null;
  const customer =
    terms?.status === "accepted"
      ? await loadCustomerAccount().catch(() => null)
      : null;
  const ready = authReadiness();
  return (
    <>
      <div className="intro">
        <p className="eyebrow">YOUR NORTHSIDE</p>
        <h1>Your account</h1>
      </div>
      <div className="account-grid">
        <section className="panel">
          <h2>{signed ? "You’re signed in" : "Customer sign-in"}</h2>
          {signed ? (
            <>
              {terms?.status === "accepted" ? (
                <>
                  <p>
                    {customer?.firstName
                      ? `Welcome, ${customer.firstName}.`
                      : "Welcome to your Northside account."}
                  </p>
                  {customer?.emailAddress?.emailAddress && (
                    <p>{customer.emailAddress.emailAddress}</p>
                  )}
                  <Link
                    className="button secondary"
                    prefetch={false}
                    href={
                      returnTo === "/account" ? "/my-cards/grading" : returnTo
                    }
                  >
                    {returnTo === "/wallet"
                      ? "Continue to Wallet →"
                      : "Continue to your cards →"}
                  </Link>
                </>
              ) : terms ? (
                <AccountTermsReview
                  terms={terms}
                  continueToWallet={returnTo === "/wallet"}
                />
              ) : (
                <p>We couldn’t load the account terms. Refresh to try again.</p>
              )}
              <SignOut providerLogout />
            </>
          ) : (
            <>
              <p>
                {ready.customer
                  ? "Use your Northside Shopify customer account."
                  : "Shopify customer sign-in is awaiting configuration. No real login has been verified."}
              </p>
              <form action="/api/auth/shopify/login" method="post">
                <input type="hidden" name="returnTo" value={returnTo} />
                <button className="button" disabled={!ready.customer}>
                  Sign in with Shopify
                </button>
              </form>
            </>
          )}
        </section>
        <section className="panel">
          <Link
            className="account-link"
            href="/account/orders"
            prefetch={false}
          >
            Your Shopify orders →
          </Link>
          <Link className="account-link" href="/my-cards" prefetch={false}>
            Grading & consignment →
          </Link>
          <Link className="account-link" href="/wallet" prefetch={false}>
            Wallet →
          </Link>
          <Link className="account-link" href="/staff/login" prefetch={false}>
            Invited staff sign-in →
          </Link>
          <form action="/api/commerce/campaign" method="post">
            <input type="hidden" name="consent" value="no" />
            <button
              className="plain"
              disabled={
                !process.env.COMMERCE_DATABASE_URL || !process.env.APP_ORIGIN
              }
            >
              Forget remembered campaign
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
export function LiveCards() {
  return <ConsignmentWorkspace fixture={false} staff={false} />;
}
export async function StaffWorkspace() {
  const state = await privateRequest(async (db, actor) => {
    requireRole(actor, [
      "owner",
      "admin",
      "operations",
      "content_editor",
      "read_only",
    ]);
    const cards =
      actor.staff_role === "content_editor"
        ? []
        : (await consignmentItems(db, actor)).map((c) => ({
            id: c.id,
            description: c.description,
            kind: "consignment",
            status: consignmentStates[c.state_key],
          }));
    return { role: actor.staff_role, cards };
  }).catch(() => null);
  if (!state) return <StaffSignedOut />;
  return (
    <StaffHome
      role={state.role ?? ""}
      cards={state.cards}
      signOut={<SignOut />}
      adminTools={
        ["owner", "admin"].includes(state.role || "") ? (
          <StaffInvite owner={state.role === "owner"} />
        ) : undefined
      }
    />
  );
}
