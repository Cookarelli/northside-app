import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CameraView, type BarcodeScanningResult } from "expo-camera";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  androidTorchAvailable,
  androidZoom,
  androidZoomLimit,
  nativeZoom,
  prepareBarcodeCamera,
  type CameraCapabilities,
} from "./camera-capabilities";
import { RETAIL_BARCODE_FORMATS } from "./barcode-scanner";
import { storefront } from "../theme";

const settings = { barcodeTypes: [...RETAIL_BARCODE_FORMATS] };
const mainRearLens = "AVCaptureDeviceTypeBuiltInWideAngleCamera";

async function bounded<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error("camera_setup_unavailable")),
          2500,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Inline capture UI. Re-mounting releases the camera and resets zoom. */
export function BarcodeCamera({
  enhancedControls = true,
  frameStyle,
  onLayout,
  onReady,
  onError,
  onBarcodeScanned,
}: {
  enhancedControls?: boolean;
  frameStyle: StyleProp<ViewStyle>;
  onLayout: (event: LayoutChangeEvent) => void;
  onReady: () => void;
  onError: (code: string) => void;
  onBarcodeScanned: (event: BarcodeScanningResult) => void;
}) {
  const camera = useRef<CameraView>(null);
  const alive = useRef(true),
    revision = useRef(0),
    ready = useRef(false);
  const setup = useRef(0),
    lensDiscoveryDone = useRef(false);
  const nativeReady = useRef<number | null>(null);
  const errorRef = useRef(onError);
  useLayoutEffect(() => {
    errorRef.current = onError;
  });
  const [session, setSession] = useState(0);
  const [lens, setLens] = useState<string>();
  const [caps, setCaps] = useState<CameraCapabilities | null>(null);
  const [torch, setTorch] = useState(false);
  const [androidTorch, setAndroidTorch] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [zoom, setZoom] = useState(enhancedControls ? 1.5 : 1);
  const [androidMaximum, setAndroidMaximum] = useState<number | null>(null);
  useEffect(() => {
    alive.current = true;
    revision.current = 0;
    return () => {
      alive.current = false;
      ready.current = false;
      revision.current++;
      // Epoch counter, not a rendered node: invalidate the latest native setup.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setup.current++;
    };
  }, []);

  useEffect(() => {
    const epoch = session;
    const timer = setTimeout(() => {
      if (
        alive.current &&
        revision.current === epoch &&
        nativeReady.current !== epoch
      )
        errorRef.current("camera_unavailable");
    }, 10000);
    return () => clearTimeout(timer);
  }, [session]);
  const valid = (epoch: number) => alive.current && revision.current === epoch;
  async function configure(epoch: number, operation: number) {
    const current = () => valid(epoch) && setup.current === operation;
    const view = camera.current;
    if (!view) throw Error("camera_setup_unavailable");
    if (Platform.OS === "ios" && enhancedControls) {
      if (!lensDiscoveryDone.current && !lens) {
        const lenses = await view.getAvailableLensesAsync();
        if (!current()) return;
        lensDiscoveryDone.current = true;
        const main = lenses.find((item) => item.deviceType === mainRearLens);
        if (main) {
          // New input: re-mount/fence callbacks, rather than accepting old-lens events.
          ready.current = false;
          const next = ++revision.current;
          setLens(main.deviceType);
          setCaps(null);
          setPrepared(false);
          setSession(next);
          return;
        }
      }
      const observed = await prepareBarcodeCamera(view);
      if (!current()) return;
      if (lens && observed.deviceType !== lens)
        throw Error("camera_setup_unavailable");
      setCaps(observed);
      setTorch(
        (current) => current && observed.hasTorch && observed.isTorchAvailable,
      );
      setZoom((current) =>
        nativeZoom(current, observed) === null ? 1 : current,
      );
    }
    if (Platform.OS === "android" && enhancedControls) {
      const [maximum, supportsTorch] = await Promise.all([
        androidZoomLimit(view).catch(() => 1),
        androidTorchAvailable(view).catch(() => false),
      ]);
      if (!current()) return;
      setAndroidMaximum(maximum);
      setAndroidTorch(supportsTorch);
      setTorch((current) => current && supportsTorch);
      setZoom((level) => (androidZoom(level, maximum) === null ? 1 : level));
    }
    if (current()) {
      ready.current = true;
      setPrepared(true);
      onReady();
    }
  }
  function initialize(epoch: number) {
    if (!valid(epoch)) return;
    nativeReady.current = epoch;
    const operation = ++setup.current;
    ready.current = false;
    void bounded(configure(epoch, operation)).catch(() => {
      if (valid(epoch) && setup.current === operation) {
        ready.current = false;
        onError("camera_setup_unavailable");
      }
    });
  }
  function refresh(epoch: number) {
    if (
      !enhancedControls ||
      !valid(epoch) ||
      nativeReady.current !== epoch ||
      Platform.OS !== "ios"
    )
      return;
    const operation = ++setup.current;
    ready.current = false;
    setPrepared(false);
    void bounded(configure(epoch, operation)).catch(() => {
      if (valid(epoch) && setup.current === operation) {
        ready.current = false;
        onError("camera_setup_unavailable");
      }
    });
  }
  const cameraZoom = (level: number) =>
    Platform.OS === "android"
      ? androidZoom(level, androidMaximum)
      : nativeZoom(level, caps);
  const value = cameraZoom(zoom) ?? 0;
  const torchAvailable =
    enhancedControls &&
    prepared &&
    (Platform.OS === "android"
      ? androidTorch
      : !!caps?.hasTorch && caps.isTorchAvailable);
  return (
    <>
      {enhancedControls && (
        <View
          style={styles.controls}
          accessibilityRole="toolbar"
          accessibilityLabel="Camera controls"
        >
          {[1, 1.5, 2].map((level) => (
            <Pressable
              key={level}
              accessibilityRole="button"
              accessibilityLabel={`Zoom ${level}×`}
              accessibilityState={{
                selected: zoom === level,
                disabled: cameraZoom(level) === null,
              }}
              disabled={cameraZoom(level) === null}
              onPress={() => setZoom(level)}
              style={[
                styles.control,
                zoom === level && styles.selected,
                cameraZoom(level) === null && styles.disabled,
              ]}
            >
              <Text
                style={[styles.label, zoom === level && styles.selectedLabel]}
              >
                {level}×
              </Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torch ? "Turn torch off" : "Turn torch on"}
            accessibilityState={{ selected: torch, disabled: !torchAvailable }}
            disabled={!torchAvailable}
            onPress={() => setTorch((current) => !current)}
            style={[
              styles.control,
              torch && styles.selected,
              !torchAvailable && styles.disabled,
            ]}
          >
            <Text style={[styles.label, torch && styles.selectedLabel]}>
              Torch {torch ? "on" : "off"}
            </Text>
          </Pressable>
        </View>
      )}
      <Text accessibilityLiveRegion="polite" style={styles.status}>
        {prepared ? "Camera ready" : "Opening camera…"}
      </Text>
      <View
        testID="barcode-camera-frame"
        onLayout={onLayout}
        style={frameStyle}
      >
        <CameraView
          ref={camera}
          key={session}
          testID="product-camera"
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
          pictureSize={Platform.OS === "ios" ? "1920x1080" : undefined}
          selectedLens={lens}
          // In Expo Camera 58, 'off' means continuous AF; 'on' focuses once and locks.
          autofocus="off"
          zoom={value}
          enableTorch={torch && torchAvailable}
          barcodeScannerSettings={settings}
          onCameraReady={() => initialize(session)}
          onMountError={() => {
            if (valid(session)) {
              ready.current = false;
              onError("camera_unavailable");
            }
          }}
          responsiveOrientationWhenOrientationLocked={Platform.OS === "ios"}
          onResponsiveOrientationChanged={() => refresh(session)}
          onLayout={() => refresh(session)}
          onBarcodeScanned={(event) => {
            if (valid(session) && ready.current) onBarcodeScanned(event);
          }}
        />
        <View
          pointerEvents="none"
          testID="barcode-full-view-guide"
          style={styles.guide}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  control: {
    minHeight: 44,
    minWidth: 48,
    paddingHorizontal: 9,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: storefront.colors.electricBlue,
    borderRadius: 8,
  },
  selected: { backgroundColor: storefront.colors.actionFill },
  disabled: { opacity: 0.4 },
  label: { color: storefront.colors.accent, fontSize: 14, fontWeight: "700" },
  selectedLabel: { color: storefront.colors.white },
  status: { fontSize: 12, lineHeight: 16, color: storefront.colors.body },
  guide: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderWidth: 2,
    borderColor: storefront.colors.electricBlue,
    borderRadius: 16,
  },
});
