import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { CustomerScreen as Screen } from "../components/CustomerScreen";
import { ActionLink, Button, Card } from "../components/Controls";
import { storefrontUi as ui } from "../mvp/Components";
import { CartView } from "../shopping/CartView";
import type { ShopCartController } from "../shopping/controller";
import { shopCartMessage } from "../shopping/messages";
import { useShopCart, useShopCheckoutEnabled } from "../shopping/Provider";

type Presentation = {
  dismiss?: () => void;
  completed?: boolean;
};
type CheckoutView = {
  controller: ShopCartController;
  presenting: boolean;
  notice?: string;
};
const checkingOrder = "Checking your order with Shopify…";

function ShopCart() {
  const { controller, state } = useShopCart();
  const router = useRouter();
  const presentation = useRef<Presentation | undefined>(undefined);
  const [view, setView] = useState<CheckoutView>();
  const currentView = view?.controller === controller ? view : undefined;
  const presenting = currentView?.presenting === true;
  useEffect(() => {
    return () => {
      const open = presentation.current;
      presentation.current = undefined;
      open?.dismiss?.();
    };
  }, [controller]);
  useFocusEffect(
    useCallback(() => {
      void controller.read().catch(() => {});
    }, [controller]),
  );

  async function openCheckout() {
    if (presentation.current) return;
    const open: Presentation = {};
    presentation.current = open;
    setView({ controller, presenting: true });

    const isCurrent = () => presentation.current === open;
    let verification = Promise.resolve();
    const refresh = () => {
      verification = verification.then(async () => {
        await controller.read().catch(() => {});
      });
    };
    const close = (notice?: string) => {
      presentation.current = undefined;
      setView({ controller, presenting: false, notice });
    };

    let checkoutUrl: string | undefined;
    try {
      checkoutUrl = await controller.beginCheckout();
    } catch {
      if (isCurrent()) close();
      return;
    }
    if (!isCurrent()) return;
    if (!checkoutUrl) {
      close();
      return;
    }

    try {
      // Checkout Kit requires its TurboModule as soon as it loads.
      const checkoutKit: typeof import("@shopify/checkout-kit-react-native") =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("@shopify/checkout-kit-react-native");
      const checkout = new checkoutKit.ShopifyCheckout(
        {
          preloading: false,
          allowedMessageOrigins: [new URL(checkoutUrl).origin],
        },
        { handleGeolocationRequests: false },
      );
      open.dismiss = () => checkout.dismiss();
      checkout.present(checkoutUrl, {
        onGeolocationRequest: (event) => event.respond(false),
        onComplete: () => {
          if (!isCurrent()) return;
          open.completed = true;
          setView({
            controller,
            presenting: true,
            notice: checkingOrder,
          });
          refresh();
        },
        onFail: () => {
          if (!isCurrent()) return;
          close(
            open.completed
              ? checkingOrder
              : "Shopify checkout couldn’t continue. Check your order status or reopen checkout.",
          );
          refresh();
        },
        onDismiss: () => {
          if (!isCurrent()) return;
          close(
            open.completed
              ? checkingOrder
              : "Checkout closed. Your cart is saved.",
          );
          refresh();
        },
      });
    } catch {
      if (!isCurrent()) return;
      close("Shopify checkout couldn’t open. Your cart is saved.");
      refresh();
    }
  }

  return (
    <Screen eyebrow="Online shopping" title="Shop cart">
      {state.checkoutStatus === "confirmed" && state.order ? (
        <Card appearance="storefront">
          <Text accessibilityRole="header" style={ui.heading}>
            Order confirmed
          </Text>
          <Text style={ui.copy}>Shopify order {state.order.name}</Text>
          <Text style={ui.copy}>
            Refer to Shopify’s confirmation for shipping details or pickup
            instructions.
          </Text>
          {state.error && (
            <Text accessibilityRole="alert" style={ui.copy}>
              {shopCartMessage(state.error)}
            </Text>
          )}
          <Button
            appearance="storefront"
            label="Start a new cart"
            onPress={() => {
              void controller.newCart();
            }}
          />
          <ActionLink
            appearance="storefront"
            href="/shop"
            label="Back to Shop"
            secondary
          />
        </Card>
      ) : (
        <CartView
          kind="shop"
          controller={controller}
          state={state}
          presenting={presenting}
          onBack={() => router.replace("/shop")}
          checkout={
            <>
              {currentView?.notice && (
                <Text accessibilityLiveRegion="polite" style={ui.copy}>
                  {currentView.notice}
                </Text>
              )}
              {state.checkoutStatus === "pending" && (
                <>
                  <Text style={ui.copy}>
                    Shopify hasn’t confirmed an order for this cart yet.
                  </Text>
                  <Button
                    appearance="storefront"
                    label="Check order status"
                    secondary
                    disabled={state.busy || presenting}
                    onPress={() => {
                      void controller.read().catch(() => {});
                    }}
                  />
                </>
              )}
              {!!state.cart?.lines.length && (
                <Button
                  appearance="storefront"
                  label={
                    state.checkoutStatus === "pending"
                      ? "Reopen Shopify checkout"
                      : "Continue to Shopify checkout"
                  }
                  disabled={
                    state.cart.cost?.checkoutEnabled !== true ||
                    state.cart.lines.some(
                      (line) => line.availability === "unavailable",
                    ) ||
                    state.busy ||
                    !!state.needsRefresh ||
                    presenting
                  }
                  onPress={() => {
                    void openCheckout();
                  }}
                />
              )}
            </>
          }
        />
      )}
    </Screen>
  );
}

export default function ShopCartScreen() {
  return useShopCheckoutEnabled() ? <ShopCart /> : <Redirect href="/shop" />;
}
