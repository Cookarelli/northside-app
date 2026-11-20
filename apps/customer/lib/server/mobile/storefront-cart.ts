import "server-only";
import { randomUUID } from "node:crypto";
import type { Store } from "@northside/data";
import { initialCommerceState, type CommerceState } from "@northside/domain";
import {
  AccessError,
  hashToken,
  opaqueToken,
  seal,
  unseal,
  validToken,
} from "../security";
import {
  createCart,
  readCart,
  addLine,
  updateLine,
  storefront,
  type Query,
} from "../storefront";
import { cents } from "../shopify-config";
import type { ShoppingOwner } from "../shopping-cart";
import type { Cart } from "../../commerce";
import {
  shoppingCartSchema,
  type ShoppingCart,
} from "../../../../../packages/customer-contracts/src/shopping";
import {
  approvedNativeProducts,
  nativeRetailQuantity,
} from "./approved-native-catalog";

import { lookupCartScan } from "./active-scan";

function assertScope(cart: Cart) {
  const seen = new Set<string>();
  if (cart.lines.pageInfo.hasNextPage || cart.lines.nodes.length > 99)
    fail("cart_line_limit");
  for (const line of cart.lines.nodes) {
    if (
      !/^gid:\/\/shopify\/ProductVariant\/[1-9][0-9]{0,29}$/.test(
        line.merchandise.id,
      ) ||
      !/^gid:\/\/shopify\/Product\/[1-9][0-9]{0,29}$/.test(
        line.merchandise.product.id ?? "",
      ) ||
      !/^[a-z0-9-]{1,150}$/.test(line.merchandise.product.handle) ||
      seen.has(line.merchandise.id) ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > 99
    )
      fail("missing_or_unverified_variant");
    seen.add(line.merchandise.id);
  }
}

type Saved = {
  owner: ShoppingOwner;
  scope?: string;
  expiresAt: number;
  cartId: string;
  version: number;
  reviewed?: string;
  checkout?: { cart: ShoppingCart; order?: ShopOrder };
  pending?: { nonce: string; until: number };
};
type State = {
  carts: Record<
    string,
    { encrypted: string; expiresAt: number; scope?: string }
  >;
};
export type NativeCartPorts = {
  create(): Promise<Cart>;
  read(id: string): Promise<Cart>;
  add(
    id: string,
    variant: string,
    quantity: number,
    price: number,
    beforeMutation: () => Promise<void>,
  ): Promise<Cart>;
  set(
    id: string,
    line: string,
    quantity: number,
    beforeMutation: () => Promise<void>,
  ): Promise<Cart>;
  products: typeof approvedNativeProducts;
  scan: typeof lookupCartScan;
  retail: typeof nativeRetailQuantity;
};
export type ShopOrder = { name: string };
export type ShopCartResult = {
  cart: ShoppingCart;
  checkoutStatus?: "pending" | "confirmed";
  checkoutUrl?: string;
  order?: ShopOrder;
};
export type ShopCheckoutPorts = {
  scope: string;
  open(cart: Cart, beforeMutation: () => Promise<void>): Promise<string>;
  order(
    cartId: string,
    lines: ShoppingCart["lines"],
  ): Promise<ShopOrder | undefined>;
};
function reviewFingerprint(cart: Cart) {
  return hashToken(
    JSON.stringify([cart.cost, cart.discountCodes, cart.lines.nodes]),
  );
}
export function nativeCartPorts(query: Query = storefront()): NativeCartPorts {
  const policy = {
    assertCart: assertScope,
    assertVariant: (id: string) => {
      if (!/^gid:\/\/shopify\/ProductVariant\/[1-9][0-9]{0,29}$/.test(id))
        fail("missing_or_unverified_variant");
    },
  };
  const fenced =
    (before: () => Promise<void>): Query =>
    async (document, variables) => {
      if (/^\s*mutation\b/.test(document)) await before();
      return query(document, variables);
    };
  return {
    create: () => createCart(query, undefined, policy),
    read: (id) => readCart(query, id, false, policy),
    add: (id, variant, quantity, price, before) =>
      addLine(fenced(before), id, variant, quantity, price, policy),
    set: (id, line, quantity, before) =>
      updateLine(fenced(before), id, line, quantity, policy),
    products: () => approvedNativeProducts(query),
    scan: (code, format) => lookupCartScan(code, format, query),
    retail: nativeRetailQuantity,
  };
}
function fail(code: string): never {
  throw new AccessError(409, code);
}

/** Shopify cart and line keys stay encrypted server-side. Only a random Northside handle leaves this service. */
export class NativeStorefrontCartService {
  constructor(
    private store: Store,
    private ports: NativeCartPorts,
    private now = Date.now,
    private shop?: ShopCheckoutPorts,
  ) {}
  private tx<T>(fn: (state: State) => T) {
    type Aggregate = CommerceState & { nativeStorefrontCarts?: State };
    return this.store.transact<Aggregate, T>(
      "commerce",
      initialCommerceState,
      (state) => fn((state.nativeStorefrontCarts ??= { carts: {} })),
    );
  }
  private load(state: State, token: string, owner: ShoppingOwner) {
    if (!validToken(token)) fail("shopping_session_expired");
    const key = hashToken(token),
      row = state.carts[key];
    if (!row || row.expiresAt <= this.now()) fail("shopping_session_expired");
    const saved = unseal<Saved>(row.encrypted, key);
    if ((saved.scope ?? "scan") !== (this.shop?.scope ?? "scan"))
      fail("cart_mode_mismatch");
    if (
      saved.owner.tenant !== owner.tenant ||
      (saved.owner.customerId && saved.owner.customerId !== owner.customerId)
    )
      fail("cart_owner_mismatch");
    if (owner.customerId) saved.owner.customerId = owner.customerId;
    return { key, saved };
  }
  private save(state: State, key: string, saved: Saved) {
    state.carts[key] = {
      encrypted: seal(saved, key),
      expiresAt: saved.expiresAt,
      ...(saved.scope ? { scope: saved.scope } : {}),
    };
  }
  private requireCapacity(state: State) {
    const now = this.now();
    const scope = this.shop?.scope ?? "scan";
    let active = 0;
    for (const [key, row] of Object.entries(state.carts)) {
      if (row.expiresAt <= now) delete state.carts[key];
      else if ((row.scope ?? "scan") === scope) active++;
    }
    if (active >= 500) fail("shopping_capacity_reached");
  }
  async start(owner: ShoppingOwner) {
    await this.tx((state) => this.requireCapacity(state));
    // Empty anonymous carts do not reserve stock, create orders or start checkout.
    const cart = await this.ports.create(),
      token = opaqueToken(),
      key = hashToken(token);
    await this.tx((state) => {
      this.requireCapacity(state);
      this.save(state, key, {
        owner,
        ...(this.shop
          ? { scope: this.shop.scope, reviewed: reviewFingerprint(cart) }
          : {}),
        expiresAt: this.now() + 7 * 86400000,
        cartId: cart.id,
        version: 1,
      });
    });
    return { token, cart: await this.project(cart, 1) };
  }
  private async project(cart: Cart, version: number): Promise<ShoppingCart> {
    assertScope(cart);
    const products =
      this.shop && !cart.lines.nodes.length ? [] : await this.ports.products();
    const lines = await Promise.all(
      cart.lines.nodes.map(async (line) => {
        const product = products.find((p) =>
          p.variants.nodes.some((v) => v.id === line.merchandise.id),
        );
        const variant = product?.variants.nodes.find(
          (v) => v.id === line.merchandise.id,
        );
        if (
          product &&
          (product.id !== line.merchandise.product.id ||
            product.handle !== line.merchandise.product.handle)
        )
          fail("missing_or_unverified_variant");
        if (!product || !variant)
          return {
            variantId: line.merchandise.id,
            productId: line.merchandise.product.id!,
            title: "Item no longer available",
            variantTitle: "Unavailable variant",
            image: null,
            sku: null,
            quantity: line.quantity,
            priceCents: cents(line.merchandise.price),
            lineTotalCents: cents(line.cost.totalAmount),
            availability: "unavailable",
          };
        const retail = await this.ports.retail(
          variant.id,
          variant.identifiers.sku,
          product.id,
        );
        return {
          variantId: variant.id,
          productId: product.id,
          title: product.title,
          variantTitle: variant.title,
          image: product.featuredImage,
          sku: variant.identifiers.sku,
          quantity: line.quantity,
          priceCents: cents(line.merchandise.price),
          lineTotalCents: cents(line.cost.totalAmount),
          availability:
            product.availableForSale &&
            variant.availability.availableForSale &&
            !variant.availability.currentlyNotInStock &&
            retail >= line.quantity &&
            line.merchandise.availableForSale &&
            !line.merchandise.currentlyNotInStock &&
            line.merchandise.quantityAvailable !== null &&
            line.merchandise.quantityAvailable >= line.quantity
              ? "available"
              : "unavailable",
        };
      }),
    );
    const now = this.now();
    const parsed = shoppingCartSchema.safeParse({
      version,
      sample: false,
      phase: "shopping",
      lines,
      subtotalCents: cents(cart.cost.subtotalAmount),
      currency: "USD",
      paymentStatus: "unpaid",
      handoff: null,
      source: "shopify_cart",
      cost: {
        subtotalCents: cents(cart.cost.subtotalAmount),
        totalCents: cents(cart.cost.totalAmount),
        estimated: cart.cost.totalAmountEstimated,
        checkoutEnabled: !!this.shop,
      },
      observedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 60000).toISOString(),
    });
    if (!parsed.success) fail("invalid_response");
    return parsed.data;
  }
  private async operate(
    token: string,
    owner: ShoppingOwner,
    version: number | undefined,
    operation?: (
      cart: Cart,
      beforeMutation: () => Promise<void>,
    ) => Promise<Cart>,
    issue = false,
  ): Promise<ShopCartResult> {
    const nonce = randomUUID();
    const prepared = await this.tx((state) => {
      const { key, saved } = this.load(state, token, owner);
      // Reads reconcile uncertain writes only after their lease; mutations can never clear the fence.
      if (
        saved.pending &&
        (operation || issue || saved.pending.until > this.now())
      )
        fail("cart_reconciliation_pending");
      if (operation && saved.checkout) fail("cart_changed_reload");
      if (version !== undefined && saved.version !== version)
        fail("cart_changed_reload");
      saved.pending = { nonce, until: this.now() + 90000 };
      this.save(state, key, saved); // Durable BEFORE remote side effects.
      return { key, saved };
    });
    let sent = false;
    try {
      const savedCheckout = prepared.saved.checkout;
      if (this.shop && savedCheckout) {
        const order =
          savedCheckout.order ??
          (await this.shop.order(
            prepared.saved.cartId,
            savedCheckout.cart.lines,
          ));
        if (order || !issue) {
          let cart = savedCheckout.cart;
          let reviewed: string | undefined;
          const now = this.now();
          const observation = {
            observedAt: new Date(now).toISOString(),
            expiresAt: new Date(now + 60000).toISOString(),
          };
          if (order) {
            cart = {
              ...cart,
              ...observation,
              version: prepared.saved.version,
              lines: [],
              subtotalCents: 0,
              cost: {
                subtotalCents: 0,
                totalCents: 0,
                estimated: false,
                checkoutEnabled: false,
              },
            };
          } else {
            try {
              const current = await this.ports.read(prepared.saved.cartId);
              cart = await this.project(current, prepared.saved.version + 1);
              reviewed = reviewFingerprint(current);
            } catch (error) {
              if (
                !(error instanceof AccessError) ||
                error.code !== "cart_expired"
              )
                throw error;
              // A missing provider cart can precede an indexed order. Keep the
              // existing attempt and avoid presenting stale stock as available.
              cart = {
                ...cart,
                ...observation,
                version: prepared.saved.version,
                lines: cart.lines.map((line) => ({
                  ...line,
                  availability: "unknown",
                })),
                ...(cart.cost
                  ? { cost: { ...cart.cost, checkoutEnabled: false } }
                  : {}),
              };
            }
          }
          await this.tx((state) => {
            const { key, saved } = this.load(state, token, owner);
            if (saved.pending?.nonce !== nonce || !saved.checkout)
              fail("cart_changed_reload");
            if (order) saved.checkout.order = order;
            if (reviewed) {
              saved.version++;
              saved.reviewed = reviewed;
            }
            delete saved.pending;
            this.save(state, key, saved);
          });
          return {
            cart,
            checkoutStatus: order ? "confirmed" : "pending",
            ...(order ? { order } : {}),
          };
        }
      }
      let cart = await this.ports.read(prepared.saved.cartId);
      assertScope(cart);
      const beforeMutation = async () => {
        await this.tx((state) => {
          const { key, saved } = this.load(state, token, owner);
          if (
            saved.pending?.nonce !== nonce ||
            saved.pending.until <= this.now()
          )
            fail("cart_changed_reload");
          saved.pending.until = this.now() + 90000;
          this.save(state, key, saved);
        });
        sent = true;
      };
      if (operation) cart = await operation(cart, beforeMutation);
      const result = await this.project(cart, prepared.saved.version + 1);
      let checkoutUrl: string | undefined;
      if (issue) {
        if (!this.shop) fail("checkout_disabled");
        if (!result.lines.length) fail("cart_empty");
        if (result.lines.some((line) => line.availability !== "available"))
          fail("quantity_unavailable");
        if (prepared.saved.reviewed !== reviewFingerprint(cart))
          fail("cart_changed_reload");
        checkoutUrl = await this.shop.open(cart, beforeMutation);
      }
      await this.tx((state) => {
        const { key, saved } = this.load(state, token, owner);
        if (saved.pending?.nonce !== nonce) fail("cart_changed_reload");
        saved.version++;
        if (this.shop) saved.reviewed = reviewFingerprint(cart);
        if (checkoutUrl) saved.checkout = { cart: result };
        delete saved.pending;
        this.save(state, key, saved);
      });
      return {
        cart: result,
        ...(checkoutUrl
          ? { checkoutUrl, checkoutStatus: "pending" as const }
          : {}),
      };
    } catch (error) {
      // A possibly applied mutation stays fenced across server/client restart. Never replay Add.
      if (!sent)
        await this.tx((state) => {
          const { key, saved } = this.load(state, token, owner);
          if (saved.pending?.nonce === nonce) {
            delete saved.pending;
            this.save(state, key, saved);
          }
        });
      if (error instanceof AccessError && error.code === "cart_expired") {
        if (prepared.saved.checkout) fail("cart_reconciliation_pending");
        fail("shopping_session_expired");
      }
      throw error;
    }
  }
  read(token: string, owner: ShoppingOwner) {
    return this.operate(token, owner, undefined).then((result) => result.cart);
  }
  shopRead(token: string, owner: ShoppingOwner) {
    if (!this.shop) fail("checkout_disabled");
    return this.operate(token, owner, undefined);
  }
  checkout(token: string, owner: ShoppingOwner, version: number) {
    if (!this.shop) fail("checkout_disabled");
    return this.operate(token, owner, version, undefined, true);
  }
  addProduct(
    token: string,
    owner: ShoppingOwner,
    version: number,
    variantId: string,
    price: number,
  ) {
    if (!this.shop) fail("checkout_disabled");
    return this.operate(token, owner, version, async (cart, sent) => {
      const products = await this.ports.products();
      const product = products.find((p) =>
        p.variants.nodes.some((variant) => variant.id === variantId),
      );
      const variant = product?.variants.nodes.find(
        (entry) => entry.id === variantId,
      );
      if (!product || !variant) fail("missing_or_unverified_variant");
      if (variant.price.amountCents !== price) fail("cart_changed_reload");
      const quantity =
        (cart.lines.nodes.find((line) => line.merchandise.id === variantId)
          ?.quantity ?? 0) + 1;
      if (
        !product.availableForSale ||
        !variant.availability.availableForSale ||
        variant.availability.currentlyNotInStock ||
        (await this.ports.retail(
          variant.id,
          variant.identifiers.sku,
          product.id,
        )) < quantity
      )
        fail("quantity_unavailable");
      return this.ports.add(cart.id, variantId, 1, price, sent);
    }).then((result) => result.cart);
  }
  async bind(token: string, owner: ShoppingOwner) {
    await this.tx((state) => {
      const { key, saved } = this.load(state, token, owner);
      this.save(state, key, saved);
    });
  }
  add(
    token: string,
    owner: ShoppingOwner,
    version: number,
    code: string,
    variantId: string,
    price: number,
  ) {
    return this.operate(token, owner, version, async (cart, sent) => {
      const scan = await this.ports.scan(code);
      const variant = scan.product.variants.nodes.find(
        (v) => v.id === variantId,
      );
      if (!variant || scan.product.selectedVariantId !== variantId)
        fail("scanned_variant_mismatch");
      if (variant.price.amountCents !== price)
        fail("scan_price_changed_review_required");
      if (
        cart.lines.nodes.some(
          (line) =>
            line.merchandise.id === variantId &&
            (line.merchandise.product.id !== scan.product.id ||
              line.merchandise.product.handle !== scan.product.handle),
        )
      )
        fail("missing_or_unverified_variant");
      const quantity =
        cart.lines.nodes
          .filter((l) => l.merchandise.id === variantId)
          .reduce((n, l) => n + l.quantity, 0) + 1;
      if (quantity > 99) fail("invalid_quantity");
      if (
        !scan.product.availableForSale ||
        !variant.availability.availableForSale ||
        variant.availability.currentlyNotInStock ||
        (await this.ports.retail(
          variantId,
          variant.identifiers.sku,
          scan.product.id,
        )) < quantity
      )
        fail("quantity_unavailable");
      return this.ports.add(cart.id, variantId, 1, price, sent);
    }).then((result) => result.cart);
  }
  set(
    token: string,
    owner: ShoppingOwner,
    version: number,
    variantId: string,
    quantity: number,
  ) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99)
      fail("invalid_quantity");
    return this.operate(token, owner, version, async (cart, sent) => {
      const lines = cart.lines.nodes.filter(
        (l) => l.merchandise.id === variantId,
      );
      if (lines.length !== 1) fail("cart_line_not_found");
      if (quantity) {
        const products = await this.ports.products(),
          product = products.find((p) =>
            p.variants.nodes.some((v) => v.id === variantId),
          );
        const variant = product?.variants.nodes.find((v) => v.id === variantId);
        if (
          !product?.availableForSale ||
          product.id !== lines[0].merchandise.product.id ||
          product.handle !== lines[0].merchandise.product.handle ||
          !variant?.availability.availableForSale ||
          variant.availability.currentlyNotInStock ||
          (await this.ports.retail(
            variantId,
            variant.identifiers.sku,
            product.id,
          )) < quantity
        )
          fail("quantity_unavailable");
      }
      return this.ports.set(cart.id, hashToken(lines[0].id), quantity, sent);
    }).then((result) => result.cart);
  }
  async ready(): Promise<ShoppingCart> {
    return fail("checkout_disabled");
  }
  async cancel(): Promise<ShoppingCart> {
    return fail("checkout_disabled");
  }
}
