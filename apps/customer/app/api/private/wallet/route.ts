import {
  AccessError,
  errorResponse,
  privateHeaders,
} from "@/lib/server/security";
import {
  isWalletSignInRequired,
  readWalletForRequest,
} from "@/lib/server/wallet";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await readWalletForRequest(), {
      headers: privateHeaders(),
    });
  } catch (error) {
    if (error instanceof AccessError) {
      if (isWalletSignInRequired(error))
        return errorResponse(new AccessError(401, "sign_in_required"));
      if (error.code === "account_terms_required") return errorResponse(error);
    }
    return errorResponse(new AccessError(503, "service_unavailable"));
  }
}
