import { jsonBody, privateRoute } from "@/lib/server/http";
import {
  listStaffPrivacyRequests,
  staffPrivacyPageParams,
  updateStaffPrivacyRequest,
} from "@/lib/server/privacy-staff";
import { AccessError } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return privateRoute(request, (db, actor) => {
    const { view, page } = staffPrivacyPageParams(new URL(request.url));
    return listStaffPrivacyRequests(db, actor, view, page);
  });
}

export function POST(request: Request) {
  return privateRoute(request, async (db, actor) => {
    if (new URL(request.url).search)
      throw new AccessError(400, "invalid_privacy_action");
    return updateStaffPrivacyRequest(db, actor, await jsonBody(request));
  });
}
