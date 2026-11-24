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

export function showsPreviewWallet() {
  return (
    !isGuestRelease() &&
    Constants.expoConfig?.extra?.mobile?.variant !== "production"
  );
}

export function isNativeAccountConfigured() {
  const mobile = Constants.expoConfig?.extra?.mobile;
  return (
    Platform.OS !== "web" &&
    typeof mobile?.authReturnUri === "string" &&
    Boolean(mobile.authReturnUri) &&
    typeof mobile?.apiOrigin === "string" &&
    Boolean(mobile.apiOrigin)
  );
}
