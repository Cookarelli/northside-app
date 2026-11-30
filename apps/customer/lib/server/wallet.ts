import "server-only";
import { readAccountTerms } from "./account-terms";
import { customerContext, verifyBuyerMapping } from "./customer-commerce";
import { requireCustomer, type Actor, type Sql } from "./db";
import { privateRequest } from "./http";
import { AccessError } from "./security";
import { readOwnedWebWallet, type WebWalletActivity } from "./wallet-ledger";

type WebWalletState =
  | { state: "signed_out" | "terms_review" | "unavailable" }
  | { state: "ready"; points: number; activity: WebWalletActivity[] };

async function readVerifiedWallet(db: Sql, actor: Actor) {
  requireCustomer(actor);
  const { status } = await readAccountTerms(db, actor);
  if (status === "unavailable")
    throw new AccessError(503, "service_unavailable");
  if (status === "required")
    throw new AccessError(403, "account_terms_required");
  return readOwnedWebWallet(db, actor);
}

export async function readWalletForRequest() {
  const options = { allowUnaccepted: true };
  const existing = await privateRequest(readVerifiedWallet, options);
  if (existing) return existing;

  // Bind only the Shopify Customer Account API's verified GID, never an email or browser value.
  const context = await customerContext(false, "account");
  if (!context) throw new AccessError(401, "sign_in_required");
  await verifyBuyerMapping(context);
  const wallet = await privateRequest(readVerifiedWallet, options);
  if (!wallet) throw new AccessError(503, "service_unavailable");
  return wallet;
}

export async function readWebWallet(): Promise<WebWalletState> {
  try {
    return { state: "ready", ...(await readWalletForRequest()) };
  } catch (error) {
    if (error instanceof AccessError) {
      if (isWalletSignInRequired(error)) return { state: "signed_out" };
      if (error.code === "account_terms_required")
        return { state: "terms_review" };
    }
    return { state: "unavailable" };
  }
}

export function isWalletSignInRequired(error: AccessError) {
  return [
    "sign_in_required",
    "sign_in_again",
    "session_expired",
    "invalid_session",
    "customer_account_required",
  ].includes(error.code);
}
