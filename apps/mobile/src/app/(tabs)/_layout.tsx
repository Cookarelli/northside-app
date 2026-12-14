import { Tabs } from "expo-router";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../components/Icon";
import { colors, storefront } from "../../theme";

const icons: Record<string, IconName> = {
  index: "home",
  shop: "shop",
  scan: "scan",
  wallet: "wallet",
  account: "account",
};

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: storefront.colors.activeTab,
        tabBarActiveBackgroundColor: storefront.colors.canvas,
        tabBarInactiveTintColor: storefront.colors.body,
        tabBarStyle: {
          backgroundColor: storefront.colors.canvas,
          borderTopColor: storefront.colors.inverseDivider,
          paddingTop: 8,
          height: Math.max(68, 48 + 14 * fontScale) + bottom,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600", paddingBottom: 4 },
        tabBarIcon: ({ color, size, focused }) => (
          <View pointerEvents="none" style={styles.icon}>
            {focused && <View style={styles.indicator} />}
            <Icon
              name={icons[route.name] ?? "home"}
              color={color ?? colors.muted}
              size={size}
            />
          </View>
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="shop" options={{ title: "Shop" }} />
      <Tabs.Screen name="scan" options={{ title: "Scan" }} />
      <Tabs.Screen name="wallet" options={{ title: "Wallet" }} />
      <Tabs.Screen name="account" options={{ title: "Account" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: "center", justifyContent: "center" },
  indicator: {
    position: "absolute",
    top: -7,
    height: 3,
    width: 34,
    borderRadius: 2,
    backgroundColor: storefront.colors.activeTab,
  },
});
