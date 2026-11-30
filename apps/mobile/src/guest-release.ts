import Constants from "expo-constants";
import { Platform } from "react-native";

export function isGuestRelease() {
  const mobile = Constants.expoConfig?.extra?.mobile;
  return (
    (mobile?.variant === "production" || mobile?.variant === "preview") &&
    mobile.guestRelease === true
  );
}

export function hasGuestAccount() {
  return isGuestRelease() && !isNativeAccountConfigured();
}

export function isInternalWalletQa() {
  return (
    Platform.OS !== "web" &&
    Constants.expoConfig?.extra?.mobile?.internalWalletQa === true
  );
}

export function showsPreviewWallet() {
  if (isInternalWalletQa()) return true;
  return (
    !isGuestRelease() &&
    Constants.expoConfig?.extra?.mobile?.variant !== "production"
  );
}

export function isNativeAccountConfigured() {
  const mobile = Constants.expoConfig?.extra?.mobile;
  const origin = isInternalWalletQa() ? mobile?.authApiOrigin : mobile?.apiOrigin;
  return (
    Platform.OS !== "web" &&
    typeof mobile?.authReturnUri === "string" &&
    Boolean(mobile.authReturnUri) &&
    typeof origin === "string" &&
    Boolean(origin)
  );
}
