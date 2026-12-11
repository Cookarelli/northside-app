import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { BasketBarcode } from "./BasketBarcode";
import {
  ActionLink,
  Button,
  Card,
  SectionHeading,
} from "../components/Controls";
import { StatePanel } from "../components/StatePanel";
import { money, storefrontUi as ui } from "../mvp/Components";
import { storefront } from "../theme";
import type {
  ShopCartController,
  ShoppingController,
  ShoppingSnapshot,
} from "./controller";
import { shopCartMessage, shoppingMessage } from "./messages";

type CartViewProps = {
  state: ShoppingSnapshot;
  onBack: () => void;
} & (
  | { kind: "scan"; controller: ShoppingController; counterQa?: boolean }
  | {
      kind: "shop";
      controller: ShopCartController;
      checkout: ReactNode;
      presenting: boolean;
    }
);
export function CartView(props: CartViewProps) {
  const { controller, state } = props;
  const shop = props.kind === "shop";
  const cart = state.cart;
  const counterQa = props.kind === "scan" && props.counterQa === true;
  const canStartFresh = counterQa &&
    ["counter_payment_complete", "handoff_already_imported"].includes(state.error ?? "");
  const empty = shop ? !cart?.lines.length : !cart;
  const signInRequired =
    shop &&
    (state.error === "unauthorized" ||
      state.error === "reauthentication_required");
  const pendingShopCheckout = shop && state.checkoutStatus === "pending";
  const frozen = cart?.phase === "ready_for_staff" || pendingShopCheckout;
  const disabled =
    state.busy ||
    !!state.needsRefresh ||
    frozen ||
    (props.kind === "shop" && props.presenting);
  const refreshLabel = shop ? "Refresh cart" : "Refresh shopping list";
  const run = (operation: Promise<unknown>) => {
    void operation.catch(() => {});
  };
  return (
    <View style={styles.list}>
      <SectionHeading title="Your Cart" />
      {cart?.sample && (
        <Text style={styles.sample}>LOCAL REHEARSAL · TEST ITEMS ONLY</Text>
      )}
      {state.error && (
        <Text accessibilityRole="alert" style={ui.copy}>
          {pendingShopCheckout && state.error === "quantity_unavailable"
            ? "An item is sold out. Check order status before reopening checkout."
            : (shop ? shopCartMessage : shoppingMessage)(state.error)}
        </Text>
      )}
      {state.busy && (
        <Text accessibilityLiveRegion="polite" style={ui.copy}>
          {shop ? "Checking your cart…" : "Checking your shopping list…"}
        </Text>
      )}
      {empty && !state.busy && (!shop || !state.error) && (
        <StatePanel
          appearance="storefront"
          icon="shop"
          state={{
            status:
              state.status === "error" || state.status === "unconfigured"
                ? "unavailable"
                : "empty",
            title:
              state.status === "unconfigured"
                ? "Store connection unavailable"
                : state.needsRefresh
                  ? shop
                    ? "Refresh your cart"
                    : "Refresh your shopping list"
                  : "No items yet",
            message:
              state.status === "unconfigured"
                ? shop
                  ? "Shop checkout is unavailable in this session."
                  : "Ask an associate for help at the counter."
                : state.needsRefresh
                  ? shop
                    ? "Reconnect to reload your saved cart."
                    : "Reconnect to reload the store’s saved list."
                  : shop
                    ? "Browse Shop to add an item."
                    : "Scan an item to review it before adding.",
          }}
        />
      )}
      {signInRequired && (
        <ActionLink
          appearance="storefront"
          href="/account"
          label="Open Account"
        />
      )}
      {state.needsRefresh && !pendingShopCheckout && !canStartFresh && (
        <Button
          appearance="storefront"
          label={refreshLabel}
          disabled={state.busy}
          onPress={() => run(controller.read())}
        />
      )}
      {state.status === "error" &&
        (!state.needsRefresh || canStartFresh) &&
        !signInRequired && (
          <Button
            appearance="storefront"
            label={shop || counterQa ? "Start a new cart" : "Start a new list"}
            disabled={state.busy}
            onPress={() => run(controller.newCart())}
          />
        )}
      {cart?.lines.map((line) => (
        <Card appearance="storefront" key={line.variantId}>
          {line.image && (
            <Image
              source={{ uri: line.image.url }}
              alt={line.image.altText ?? line.title}
              contentFit="contain"
              accessibilityLabel={line.image.altText ?? line.title}
              style={styles.image}
            />
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {line.title}
          </Text>
          <Text style={ui.copy}>{line.variantTitle}</Text>
          {line.sku && <Text style={ui.copy}>SKU: {line.sku}</Text>}
          {line.availability === "unavailable" && (
            <Text accessibilityRole="alert" style={ui.copy}>
              {pendingShopCheckout
                ? "This item is no longer available for this checkout."
                : "Current quantity unavailable. Reduce or remove this item."}
            </Text>
          )}
          <Text style={ui.label}>
            {money(line.priceCents)} each · reviewed price
          </Text>
          {line.lineTotalCents !== undefined && (
            <Text style={ui.copy}>Line total {money(line.lineTotalCents)}</Text>
          )}
          <View style={styles.quantity}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decrease quantity of ${line.title}, ${line.variantTitle}`}
              accessibilityState={{ disabled: disabled || line.quantity <= 1 }}
              disabled={disabled || line.quantity <= 1}
              onPress={() =>
                run(controller.set(line.variantId, line.quantity - 1))
              }
              style={[
                styles.step,
                (disabled || line.quantity <= 1) && styles.disabled,
              ]}
            >
              <Text style={styles.symbol}>−</Text>
            </Pressable>
            <Text
              accessibilityLabel={`Quantity ${line.quantity}`}
              style={ui.label}
            >
              Quantity {line.quantity}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Increase quantity of ${line.title}, ${line.variantTitle}`}
              accessibilityState={{
                disabled:
                  disabled ||
                  line.quantity >= 99 ||
                  line.availability === "unavailable",
              }}
              disabled={
                disabled ||
                line.quantity >= 99 ||
                line.availability === "unavailable"
              }
              onPress={() =>
                run(controller.set(line.variantId, line.quantity + 1))
              }
              style={[
                styles.step,
                (disabled || line.quantity >= 99) && styles.disabled,
              ]}
            >
              <Text style={styles.symbol}>+</Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${line.title}, ${line.variantTitle}`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => run(controller.set(line.variantId, 0))}
            style={styles.remove}
          >
            <Text style={styles.removeText}>Remove item</Text>
          </Pressable>
        </Card>
      ))}
      {cart && !empty && (
        <Card appearance="storefront">
          <Text style={ui.label}>Reviewed subtotal</Text>
          <Text style={styles.subtotal}>{money(cart.subtotalCents)}</Text>
          {cart.cost && (
            <Text style={ui.label}>
              Shopify {cart.cost.estimated ? "estimated " : ""}total{" "}
              {money(cart.cost.totalCents)}
            </Text>
          )}
          <Text style={ui.copy}>
            {shop
              ? "Shopify checkout shows available shipping and pickup options, final rates, taxes and pickup instructions. Adding items does not reserve stock."
              : "Final price and tax are confirmed at the counter. Your items are unpaid and stock is not reserved."}
          </Text>
        </Card>
      )}
      {props.kind === "shop" ? (
        props.checkout
      ) : cart?.handoff ? (
        <Card appearance="storefront">
          <Text style={styles.sample}>UNPAID · COUNTER HANDOFF</Text>
          <Text accessibilityRole="header" style={ui.heading}>
            {state.handoffExpired
              ? "Counter code expired"
              : "Ready for Register Checkout"}
          </Text>
          <Text style={ui.copy}>
            {state.handoffExpired
              ? "Cancel this handoff to prepare a new code."
              : cart.handoff.barcodeReference
                ? "At either register, open Open Northside Basket and scan this barcode to load your items into Shopify POS. Payment is completed at the register. The cashier can also enter the number below."
                : "Ask the cashier to enter the basket reference below."}
          </Text>
          {!state.handoffExpired && cart.handoff.barcodeReference && (
            <BasketBarcode reference={cart.handoff.barcodeReference} />
          )}
          {!state.handoffExpired && (
            <>
              <Text selectable style={styles.reference}>
                {cart.handoff.barcodeReference ?? cart.handoff.reference}
              </Text>
              <Text style={ui.copy}>
                Valid until{" "}
                {new Date(cart.handoff.expiresAt).toLocaleTimeString("en-US", {
                  timeZone: "America/Chicago",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZoneName: "short",
                })}
                .
              </Text>
            </>
          )}
          <Button
            appearance="storefront"
            secondary
            label="Cancel handoff and keep shopping"
            disabled={state.busy}
            onPress={() => run(props.controller.cancel())}
          />
          {counterQa && (
            <Button
              appearance="storefront"
              secondary
              label="Start a new cart"
              disabled={state.busy}
              onPress={() => run(props.controller.startAfterHandoff())}
            />
          )}
        </Card>
      ) : (
        <Button
          appearance="storefront"
          label="Ready to Checkout — Generate Retail Barcode"
          disabled={
            cart?.source === "shopify_cart" ||
            !cart?.lines.length ||
            state.busy ||
            !!state.needsRefresh
          }
          onPress={() => run(props.controller.ready())}
        />
      )}
      {!shop && cart?.source === "shopify_cart" && (
        <Text style={ui.copy}>
          Counter handoff is unavailable. Your items are unpaid and stock is
          not reserved.
        </Text>
      )}
      {cart && !pendingShopCheckout && !state.needsRefresh && (
        <Button
          appearance="storefront"
          secondary
          label={refreshLabel}
          disabled={state.busy}
          onPress={() => run(controller.read())}
        />
      )}
      <Button
        appearance="storefront"
        secondary
        label={shop ? "Back to Shop" : "Back to scanner"}
        onPress={props.onBack}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  list: { gap: 20 },
  image: { width: "100%", height: 140 },
  title: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: "700",
    color: storefront.colors.ink,
  },
  sample: { ...storefront.type.eyebrow, color: storefront.colors.accent },
  quantity: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  step: {
    minHeight: 48,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: storefront.colors.border,
    borderRadius: 8,
  },
  symbol: { fontSize: 28, color: storefront.colors.accent },
  disabled: { opacity: 0.4 },
  remove: { minHeight: 48, justifyContent: "center" },
  removeText: { ...storefront.type.button, color: storefront.colors.accent },
  subtotal: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: "700",
    color: storefront.colors.ink,
  },
  reference: {
    fontSize: 16,
    lineHeight: 24,
    color: storefront.colors.ink,
    flexShrink: 1,
  },
});
