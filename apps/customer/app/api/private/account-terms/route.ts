import {
  acceptAccountTerms,
  readAccountTerms,
} from "@/lib/server/account-terms";
import { jsonBody, privateRoute } from "@/lib/server/http";

export function GET(request: Request) {
  return privateRoute(request, readAccountTerms, { allowUnaccepted: true });
}

export function POST(request: Request) {
  return privateRoute(
    request,
    async (db, actor) => acceptAccountTerms(db, actor, await jsonBody(request)),
    { allowUnaccepted: true },
  );
}
