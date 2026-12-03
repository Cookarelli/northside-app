import { createHash } from "node:crypto";
import { jwtVerify } from "jose";
import { adminToken } from "../../../../lib/server/admin-shopify";
import { z } from "zod";
import { counterQaCart, counterQaGate } from "../../../../lib/server/counter-qa";
import { AccessError, validToken } from "../../../../lib/server/security";
import { SHOP, TENANT } from "../../../../lib/server/providers";

const id = z.number().int().positive().safe();
const settings = z.object({
  shop: z.string().regex(/^[a-z0-9-]+\.myshopify\.com$/),
  publication: z.string().regex(/^gid:\/\/shopify\/Publication\/[1-9]\d*$/),
  registers: z.array(z.object({ device: id, location: id, subject: z.string(), staff: id })),
});
const input = z.strictObject({
  action: z.enum(["review", "claim", "ack"]), reference: z.string().refine(value => validToken(value) || /^[0-9]{16}$/.test(value)),
  location: id, device: id, staff: id, digest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const query = `query BasketLine($search:String!, $location:ID!, $publication:ID!) {
  shop { currencyCode }
  productVariants(first:2,query:$search) {
    pageInfo { hasNextPage }
    nodes { id barcodes(first:20) { nodes { value } pageInfo { hasNextPage } } title price product { title status publishedOnPublication(publicationId:$publication) }
      inventoryItem { tracked inventoryLevel(locationId:$location) { quantities(names:["available"]) { name quantity } } }
    }
  }
}`;
const variant = z.object({
  id: z.string().regex(/^gid:\/\/shopify\/ProductVariant\/[1-9]\d*$/),
  barcodes: z.object({ nodes:z.array(z.object({value:z.string()})), pageInfo:z.object({hasNextPage:z.boolean()}) }), title: z.string(), price: z.string().regex(/^\d+(\.\d{1,2})?$/),
  product: z.object({ title:z.string(), status:z.string(), publishedOnPublication:z.boolean() }),
  inventoryItem:z.object({ tracked:z.boolean(), inventoryLevel:z.object({quantities:z.array(z.object({name:z.string(),quantity:z.number().int()}))}).nullable() })
});
const resultSchema = z.object({shop:z.object({currencyCode:z.literal("USD")}), productVariants:z.object({
  pageInfo:z.object({hasNextPage:z.boolean()}), nodes:z.array(variant)
})});
function reply(body: unknown, status=200) {
  return Response.json(body,{status,headers:{"Cache-Control":"no-store","Access-Control-Allow-Origin":"*"}});
}
export function OPTIONS(request: Request) {
  try {
    counterQaGate(request, "native");
  } catch {
    return new Response(null, { status: 404 });
  }
  return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type"}});
}
export async function POST(request: Request) {
  try {
    counterQaGate(request, "native");
    const token = request.headers.get("authorization")?.match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token) throw new AccessError(401, "pos_login_required");

    const client = process.env.NORTHSIDE_POS_CLIENT_ID;
    const sameApp = Boolean(client && client === process.env.SHOPIFY_APP_CLIENT_ID);
    const secret = process.env.NORTHSIDE_POS_CLIENT_SECRET ||
      (sameApp ? process.env.SHOPIFY_APP_CLIENT_SECRET : undefined);
    const raw = process.env.NORTHSIDE_POS_BASKET_QA;
    if (!raw || !secret || !client) throw new AccessError(503, "qa_register_not_configured");
    const config = settings.parse(JSON.parse(raw));
    const origin = "https://" + config.shop;
    const {payload} = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ["HS256"], audience: client, issuer: [origin, origin + "/admin"],
      requiredClaims: ["dest", "sub", "exp", "nbf"],
    }).catch(() => { throw new AccessError(401, "pos_login_required"); });
    if (payload.dest !== origin) throw new AccessError(403, "register_not_authorized");

    const body = await request.json().catch(() => null);
    const setup = z.strictObject({action:z.literal("register"), device:id, location:id, staff:id}).safeParse(body);
    if (setup.success) {
      const { device, location, staff } = setup.data;
      if (config.shop !== SHOP || ![121087263089, 128939655537].includes(location))
        throw new AccessError(403, "register_not_authorized");
      const authorized = config.registers.some(r => r.subject === payload.sub &&
        r.device === device && r.location === location && r.staff === staff);
      return reply({subject:payload.sub, device, location, staff, authorized});
    }
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new AccessError(400, "invalid_request");
    const b = parsed.data;
    if (!config.registers.some(r => r.subject === payload.sub &&
      r.device === b.device && r.location === b.location && r.staff === b.staff))
      throw new AccessError(403, "register_not_authorized");
    const owner = [config.shop,payload.sub,b.device,b.location,b.staff,b.digest].join("/");
    const cart = counterQaCart();
    if (b.action==="ack") {
      if (!b.digest) throw new AccessError(400,"review_required");
      await cart.acknowledgePosBasket(b.reference,TENANT,owner);
      return reply({imported:true});
    }
    const basket = await cart.posBasket(b.reference,TENANT);
    // Build 23 customer identities belong to the Northside shop. Never reuse them in another shop.
    if (basket.customerId && config.shop!==SHOP) throw new AccessError(409,"test_shop_customer_link_required");
    const access = process.env.NORTHSIDE_POS_QA_ADMIN_TOKEN ||
      (config.shop === SHOP ? await adminToken() : undefined);
    if (!access) throw new AccessError(503, "shopify_read_not_configured");
    const lines = [];
    for (const line of basket.lines) {
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(line.code)) throw new AccessError(409,"barcode_requires_review");
      const response = await fetch(origin+"/admin/api/2026-10/graphql.json",{
        method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),
        headers:{"Content-Type":"application/json","X-Shopify-Access-Token":access},
        body:JSON.stringify({query,variables:{search:'barcode:"'+line.code+'"',location:"gid://shopify/Location/"+b.location,publication:config.publication}})
      });
      if(!response.ok) throw new AccessError(503,"shopify_unavailable");
      const data=await response.json();
      if(data.errors) throw new AccessError(503,"shopify_read_failed");
      const {productVariants:v}=resultSchema.parse(data.data);
      if(v.pageInfo.hasNextPage || v.nodes.length!==1 || v.nodes[0].barcodes.pageInfo.hasNextPage || !v.nodes[0].barcodes.nodes.some(b => b.value === line.code)) throw new AccessError(409,"unique_shopify_barcode_required");
      const item=v.nodes[0];
      if(item.id!==line.variantId) throw new AccessError(409,"scanned_variant_changed");
      const available=item.inventoryItem.inventoryLevel?.quantities.find(q=>q.name==="available")?.quantity ?? 0;
      const canImport=item.product.status==="ACTIVE" && item.product.publishedOnPublication && item.inventoryItem.tracked && available>=line.quantity;
      lines.push({variantId:id.parse(Number(item.id.split("/").pop())),title:item.product.title,variant:item.title,
        originalTitle:line.title,originalVariant:line.variantTitle,quantity:line.quantity,originalCents:line.priceCents,
        cents:Math.round(Number(item.price)*100), available,canImport});
    }
    if(!lines.length || new Set(lines.map(l=>l.variantId)).size!==lines.length) throw new AccessError(409,"basket_requires_review");
    const customer=basket.customerId ? id.parse(Number(basket.customerId.split("/").pop())) : null;
    const review={version:basket.version,customer,lines};
    const digest=createHash("sha256").update(JSON.stringify([b.reference,b.location,review])).digest("hex");
    if(b.action==="claim"){
      if(b.digest!==digest || !lines.every(l=>l.canImport)) throw new AccessError(409,"basket_changed_review_again");
      await cart.claimPosBasket(b.reference,TENANT,basket.version,owner);
    }
    return reply({...review,digest});
  } catch(error) {
    return error instanceof AccessError ? reply({error:error.code},error.status) : reply({error:"basket_service_unavailable"},503);
  }
}
