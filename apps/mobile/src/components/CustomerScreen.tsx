import { useCallback, type ComponentProps } from "react";
import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { OpeningPhoto, useOpeningMessage } from "./OpeningHeader";
import { Screen } from "./Screen";

/** Shared secondary-screen treatment for the customer app's existing flows. */
export function CustomerScreen(props: ComponentProps<typeof Screen>) {
  useFocusEffect(useCallback(() => {
    setStatusBarStyle("light");
    return () => setStatusBarStyle("dark");
  }, []));
  const message = useOpeningMessage();
  return (
    <Screen
      {...props}
      appearance="storefront"
      introSize={props.introSize ?? "compact"}
      eyebrow={message ? (message === "Grand Opening" ? "Grand Opening · 2 PM CT" : message) : props.eyebrow}
      introBackground={<OpeningPhoto />}
    />
  );
}
