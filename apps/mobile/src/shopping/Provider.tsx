import {
  createContext,
  useContext,
  useMemo,
  useEffect,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { MobileApi, MobileFailure } from "../api/client";
import { isGuestRelease, isNativeStoreRelease } from "../guest-release";
import { useCustomerAuth } from "../auth/Provider";
import { useMvp } from "../mvp/Provider";
import { usePrivatePreview } from "../private-preview/context";
import { ShopCartController, ShoppingController } from "./controller";
import {
  configuredCommerceApi,
  configuredCounterQaApi,
  nativeCartStorage,
} from "./native";

const Context = createContext<{
  controller: ShoppingController;
  counterQaApi: MobileApi | null;
} | null>(null);
const ShopContext = createContext<{
  enabled: boolean;
  controller: ShopCartController;
} | null>(null);
export function ShoppingProvider({ children }: PropsWithChildren) {
  const { api, active } = useMvp();
  const { controller: auth, state: authState } = useCustomerAuth();
  const privatePreview = usePrivatePreview();
  const guestRelease = isGuestRelease();
  const identity = auth.shoppingIdentity();
  const commerce = useMemo(
    () => (privatePreview || guestRelease ? null : configuredCommerceApi()),
    [privatePreview, guestRelease],
  );
  const counterQaApi = useMemo(
    () => (privatePreview ? null : configuredCounterQaApi()),
    [privatePreview],
  );
  const counterMember =
    counterQaApi &&
    authState.status === "authenticated" &&
    authState.accountTerms?.status === "accepted"
      ? auth.shopStoragePrincipal()
      : null;
  const cartApi = counterQaApi
    ? counterMember && counterQaApi
    : !privatePreview && !guestRelease
      ? commerce ?? (api instanceof MobileApi ? api : null)
      : null;
  const connectedRc =
    Constants.expoConfig?.extra?.mobile?.releaseCandidate === true &&
    api instanceof MobileApi &&
    !privatePreview &&
    !guestRelease;
  const storageApi =
    (counterMember && counterQaApi) ??
    commerce ??
    (connectedRc && ["signed_out", "authenticated"].includes(authState.status)
      ? (api as MobileApi)
      : null);
  const storageIdentity =
    counterMember ??
    (connectedRc && authState.status === "authenticated" && authState.account
      ? `customer:${authState.account.customer.id}`
      : identity);
  const controller = useMemo(
    () =>
      new ShoppingController(
        cartApi
          ? (action, token, signal) =>
              counterQaApi
                ? auth.shoppingOn(cartApi, action, token, signal, {
                    requireCustomer: true,
                  })
                : auth.shoppingOn(cartApi, action, token, signal)
          : null,
        Date.now,
        active,
        storageApi
          ? nativeCartStorage(storageApi.origin, storageIdentity)
          : undefined,
      ),
    // Activity is applied below without replacing the ephemeral cart/session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auth, cartApi, counterQaApi, identity, storageApi, storageIdentity],
  );
  const shopEnabled =
    Constants.expoConfig?.extra?.mobile?.shopCheckout === true &&
    Platform.OS !== "web" &&
    !privatePreview &&
    !guestRelease;
  const shopPrincipal = shopEnabled ? auth.shopStoragePrincipal() : null;
  const shopApi =
    shopEnabled && shopPrincipal && api instanceof MobileApi ? api : null;
  const shopController = useMemo(
    () =>
      new ShopCartController(
        shopApi
          ? (action, token, signal) =>
              auth.shopCartOn(shopApi, action, token, signal)
          : null,
        Date.now,
        active,
        shopApi && shopPrincipal
          ? nativeCartStorage(shopApi.origin, shopPrincipal, "shop")
          : undefined,
      ),
    // Activity changes must not replace the saved cart's controller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auth, identity, shopApi, shopPrincipal],
  );
  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => {
    if (storageApi) void controller.restore().catch(() => {});
  }, [controller, storageApi]);
  useEffect(() => {
    controller.setActive(active);
  }, [controller, active]);
  useEffect(() => () => shopController.dispose(), [shopController]);
  useEffect(() => {
    shopController.setActive(active);
    if (shopApi && active && shopController.snapshot().status === "idle")
      void shopController.restore().catch(() => {});
  }, [shopController, shopApi, active]);
  const shopContext = useMemo(
    () => ({ enabled: shopEnabled, controller: shopController }),
    [shopController, shopEnabled],
  );
  const scanContext = useMemo(
    () => ({ controller, counterQaApi }),
    [controller, counterQaApi],
  );
  return (
    <Context.Provider value={scanContext}>
      <ShopContext.Provider value={shopContext}>
        {children}
      </ShopContext.Provider>
    </Context.Provider>
  );
}
export const useShopCheckoutEnabled = () =>
  useContext(ShopContext)?.enabled === true;

export function useShopCart() {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("Shop cart context unavailable");
  return useShoppingSnapshot(shop.controller);
}
// Only the focused guest scanner can supply a basket API, after checking /info.
// Disposing this controller on blur hides the basket until capability is rechecked.
function useRetailBasket(approvedApi?: MobileApi) {
  const { controller: auth, state } = useCustomerAuth();
  const { api, active } = useMvp();
  const preview = usePrivatePreview();
  const available = !!approvedApi && active && !preview && api === approvedApi &&
    isNativeStoreRelease() && approvedApi.origin === "https://api.northsidecollectibles.com";
  const principal = available && state.status === "authenticated" &&
    state.accountTerms?.status === "accepted" ? auth.shopStoragePrincipal() : null;
  const controller = useMemo(() => {
    if (!approvedApi || !principal?.startsWith("customer:")) return null;
    return new ShoppingController(
      async (action, token, signal) => {
        if (auth.shopStoragePrincipal() !== principal)
          throw new MobileFailure("reauthentication_required");
        const response = await auth.shoppingOn(approvedApi, action, token, signal, {
          requireCustomer: true,
        });
        // Only a verified, unpaid counter basket belongs in this release.
        if (response.cart.sample || response.cart.source === "shopify_cart")
          throw new MobileFailure("invalid_response");
        return response;
      },
      Date.now,
      true,
      nativeCartStorage(approvedApi.origin, principal, "retail"),
    );
  }, [approvedApi, auth, principal]);
  useEffect(() => {
    if (!controller) return;
    void controller.restore().catch(() => {});
    return () => controller.dispose();
  }, [controller]);
  return { controller, available };
}

export function useShopping(approvedApi?: MobileApi) {
  const scan = useContext(Context);
  if (!scan) throw new Error("Shopping context unavailable");
  const retail = useRetailBasket(approvedApi);
  const snapshot = useShoppingSnapshot(retail.controller ?? scan.controller);
  return {
    ...snapshot,
    retailAvailable: retail.available,
    retailConnected: !!retail.controller,
  };
}
export const useCounterQaApi = () => useContext(Context)?.counterQaApi ?? null;
function useShoppingSnapshot<T extends ShopCartController | ShoppingController>(
  controller: T,
) {
  return {
    controller,
    state: useSyncExternalStore(
      controller.subscribe,
      controller.snapshot,
      controller.snapshot,
    ),
  };
}
