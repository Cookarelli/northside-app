import { useState } from "react";
import Constants from "expo-constants";
import { openBrowserAsync } from "expo-web-browser";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { serviceTermsPdfs } from "../../../../packages/customer-contracts/src/service-terms-documents";
import { apiOrigin } from "../../config/app";
import { storefrontUi as ui } from "../mvp/Components";
import { storefront } from "../theme";

type Service = keyof typeof serviceTermsPdfs;

function pdfOrigin() {
  const mobile = Constants.expoConfig?.extra?.mobile;
  try {
    return apiOrigin(mobile?.apiOrigin, mobile?.variant ?? "production");
  } catch {
    return null;
  }
}

export function ServiceTermsPdfLinks({
  services,
}: {
  services: readonly Service[];
}) {
  const [failed, setFailed] = useState(false);
  const origin = pdfOrigin();
  if (!origin) return null;

  return (
    <View>
      {services.map((service) => {
        const document = serviceTermsPdfs[service];
        return (
          <Pressable
            key={service}
            accessibilityRole="link"
            accessibilityHint="Opens the published PDF in the browser"
            style={styles.target}
            onPress={() => {
              setFailed(false);
              void openBrowserAsync(origin + document.path).catch(() =>
                setFailed(true),
              );
            }}
          >
            <Text style={styles.link}>{document.label}</Text>
          </Pressable>
        );
      })}
      {failed && (
        <Text accessibilityRole="alert" style={ui.copy}>
          The PDF could not be opened. Check your connection and try again.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  target: {
    justifyContent: "center",
    minHeight: 44,
  },
  link: {
    ...ui.copy,
    color: storefront.colors.accent,
    textDecorationLine: "underline",
    fontWeight: "600",
  },
});
