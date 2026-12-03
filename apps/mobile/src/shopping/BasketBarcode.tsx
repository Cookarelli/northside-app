import { useState } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { basketBarcode } from "./code128";

export function BasketBarcode({ reference }: { reference: string }) {
  const [availableWidth, setAvailableWidth] = useState(0);
  const { bars, modules } = basketBarcode(reference);
  const scale = PixelRatio.get();
  // Use whole device pixels per narrow bar to keep edges sharp on handheld scanners.
  const moduleWidth = Math.floor(availableWidth * scale / modules) / scale;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Unpaid counter handoff barcode"
      onLayout={({ nativeEvent }) => setAvailableWidth(nativeEvent.layout.width)}
      style={styles.frame}
    >
      {moduleWidth > 0 && (
        <Svg width={moduleWidth * modules} height={80} accessible={false}>
          {bars.map(({ x, width }) => (
            <Rect key={x} x={x * moduleWidth} y={0} width={width * moduleWidth} height={80} fill="#000" />
          ))}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: "#fff", alignItems: "center", justifyContent: "center", height: 104, width: "100%" },
});
