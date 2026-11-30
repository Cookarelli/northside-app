import { requireRole } from "@/lib/server/db";
import { privateRequest } from "@/lib/server/http";
import {
  cancelPosPromotion,
  createPosPromotion,
  editPosPromotion,
  type PosPromotionInput,
} from "@/lib/server/pos-promotions";
import {
  AccessError,
  appOrigin,
  errorResponse,
  privateHeaders,
  sameOrigin,
} from "@/lib/server/security";

export const runtime = "nodejs";

const formErrors = new Set([
  "invalid_pos_promotion",
  "pos_promotion_overlap",
  "pos_promotion_started",
  "pos_promotion_conflict",
  "pos_promotion_not_found",
]);

function returnToSchedule(result: string) {
  const url = new URL("/staff/rewards/promotions", appOrigin());
  url.searchParams.set("result", result);
  return new Response(null, {
    status: 303,
    headers: { ...privateHeaders(), Location: url.href },
  });
}

function promotionInput(form: FormData): PosPromotionInput {
  const centralDate = form.get("centralDate");
  const multiplier = form.get("multiplier");
  const locations = form.getAll("location");
  if (
    typeof centralDate !== "string" ||
    (multiplier !== "2" && multiplier !== "3") ||
    !locations.every((value) => typeof value === "string")
  )
    throw new AccessError(400, "invalid_pos_promotion");
  return { centralDate, multiplier: multiplier === "2" ? 2 : 3, locations };
}

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production")
      throw new AccessError(404, "not_found");
    sameOrigin(request);
    const result = await privateRequest(async (db, actor) => {
      requireRole(actor, ["owner", "admin"]);
      const form = await request.formData();
      const action = form.get("action");
      if (action === "create") {
        await createPosPromotion(db, actor, promotionInput(form));
        return "created";
      }
      const id = form.get("id");
      const version = form.get("version");
      if (typeof id !== "string" || typeof version !== "string")
        throw new AccessError(400, "invalid_pos_promotion");
      if (action === "edit") {
        await editPosPromotion(
          db,
          actor,
          id,
          Number(version),
          promotionInput(form),
        );
        return "edited";
      }
      if (action === "cancel") {
        await cancelPosPromotion(db, actor, id, Number(version));
        return "canceled";
      }
      throw new AccessError(400, "invalid_pos_promotion");
    });
    return returnToSchedule(result);
  } catch (error) {
    return error instanceof AccessError && formErrors.has(error.code)
      ? returnToSchedule(error.code)
      : errorResponse(error);
  }
}
