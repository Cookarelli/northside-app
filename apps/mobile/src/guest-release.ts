import Constants from "expo-constants";

export function isGuestRelease() {
  const mobile = Constants.expoConfig?.extra?.mobile;
  return (
    (mobile?.variant === "production" || mobile?.variant === "preview") &&
    mobile.guestRelease === true
  );
}
