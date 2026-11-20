import { createServiceEmailHandlers } from "../../../../lib/server/shopify-service-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = createServiceEmailHandlers(process.env);

export const GET = handlers.GET;
export const OPTIONS = handlers.OPTIONS;
export const POST = handlers.POST;
