import { Redirect, useLocalSearchParams } from "expo-router";

export default function LegacyMyCards() {
  const { service } = useLocalSearchParams<{ service?: string }>();
  return (
    <Redirect
      href={{
        pathname: "/account/my-cards",
        params: service === "grading" || service === "consignment" ? { service } : {},
      }}
    />
  );
}
