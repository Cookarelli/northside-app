import type { ExpoConfig } from "expo/config";

export type AppVariant = "development" | "preview" | "production";
type Environment = Readonly<Record<string, string | undefined>>;
const variants: AppVariant[] = ["development", "preview", "production"];
const bundleId = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*){2,}$/;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function apiOrigin(
  value: string | undefined,
  variant: AppVariant,
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local =
      variant === "development" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      (variant !== "development" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    ) {
      throw new Error();
    }
    return url.origin;
  } catch {
    throw new Error(
      "Invalid mobile API origin; use a public HTTPS origin without a path or credentials.",
    );
  }
}

/** Explicit public projection. Never spread environment variables into extra. */
export function createAppConfig(env: Environment): ExpoConfig {
  const variant = env.MOBILE_APP_VARIANT ?? "development";
  if (!variants.includes(variant as AppVariant))
    throw new Error("Unknown mobile app variant.");
  const selected = variant as AppVariant;
  const buildPlatform = env.EAS_BUILD_PLATFORM;
  const easBuild = env.EAS_BUILD === "true" || env.EAS_BUILD === "1";
  const sourceCommit = env.EAS_BUILD_GIT_COMMIT_HASH;
  const easBuildId = env.EAS_BUILD_ID;
  if (sourceCommit && !/^[a-f0-9]{40}$/.test(sourceCommit))
    throw new Error("Invalid source revision.");
  if (easBuildId && !uuid.test(easBuildId))
    throw new Error("Invalid build identity.");
  const prefix = `MOBILE_${selected.toUpperCase()}`;
  const origin = apiOrigin(env[`${prefix}_API_ORIGIN`], selected);
  const shopCheckout = env[`${prefix}_SHOP_CHECKOUT`] === "true";
  const productionGuest = env.MOBILE_PRODUCTION_GUEST_ONLY === "true";
  const productionNativeAccount =
    env.MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED === "true";
  const internalGuest = env.MOBILE_INTERNAL_IOS_GUEST_ONLY === "true";
  const internalAccount = env.MOBILE_INTERNAL_IOS_NATIVE_ACCOUNT === "true";
  const testFlightCounterQa = env.MOBILE_TESTFLIGHT_COUNTER_QA === "true";
  const androidCounterQa = env.MOBILE_INTERNAL_ANDROID_COUNTER_QA === "true";
  if (androidCounterQa && (
    (buildPlatform && buildPlatform !== "android") ||
    selected !== "production" || !productionGuest || !productionNativeAccount ||
    env.MOBILE_PRODUCTION_ANDROID_PACKAGE !== "com.northsidecollectibles.customer.preview" ||
    env.MOBILE_EXPO_OWNER !== "northside-collectibles" ||
    env.MOBILE_EAS_PROJECT_ID !== "ecfde92e-a01e-4158-b0ce-13908afa39ab" ||
    internalAccount || shopCheckout
  )) throw new Error("Android counter QA requires the Northside internal Android identity.");
  const internalWalletQa = androidCounterQa || env.MOBILE_INTERNAL_IOS_WALLET_QA === "true";
  const internalCounterQa = androidCounterQa || env.MOBILE_INTERNAL_IOS_COUNTER_QA === "true";
  if (internalCounterQa && !internalWalletQa) {
    throw new Error("Internal counter rehearsal requires the iOS Wallet QA profile.");
  }
  const walletQaOrigin = apiOrigin(env.MOBILE_WALLET_QA_API_ORIGIN, "preview");
  const nativeQaOrigin =
    "https://northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app";
  if (
    (internalWalletQa || walletQaOrigin) &&
    (!internalWalletQa ||
      (!internalAccount && !androidCounterQa) ||
      walletQaOrigin !== nativeQaOrigin)
  ) {
    throw new Error(
      "Internal Wallet QA requires the dedicated native QA API and iOS preview profile.",
    );
  }
  const guestRelease = productionGuest || internalGuest;
  const previewDeviceIdentity =
    env.MOBILE_PRODUCTION_SCHEME === "northside-collectibles-preview" &&
    env.MOBILE_PRODUCTION_ANDROID_PACKAGE === "com.northsidecollectibles.customer.preview" &&
    env.MOBILE_PRODUCTION_IOS_BUNDLE_ID === "com.northsidecollectibles.customer.preview" &&
    env.MOBILE_EAS_PROJECT_ID === "ecfde92e-a01e-4158-b0ce-13908afa39ab";
  const productionAndroidGuest =
    productionGuest && buildPlatform === "android" &&
    (productionNativeAccount || (
      origin === "https://api.northsidecollectibles.com" &&
      (env.MOBILE_PRODUCTION_SCHEME === "northside-collectibles" || previewDeviceIdentity) &&
      env.MOBILE_IDENTIFIERS_APPROVED === "true"
    ));
  if (
    guestRelease &&
    (selected !== (internalGuest ? "preview" : "production") ||
      !origin ||
      shopCheckout ||
      (internalGuest &&
        (productionGuest || origin !== "https://api.northsidecollectibles.com")) ||
      ((easBuild || buildPlatform) &&
        buildPlatform !== "ios" &&
        !productionAndroidGuest))
  )
    throw new Error("Guest release requires an approved platform, API origin and disabled checkout.");
  if (shopCheckout && !origin)
    throw new Error("Shop checkout requires a connected customer API.");
  const breaksUrl = env[`${prefix}_BREAKS_URL`];
  if (breaksUrl) {
    const url = new URL(breaksUrl);
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Error("Breaks requires a public HTTPS URL without credentials.");
  }
  const releaseCandidate = env.MOBILE_RELEASE_CANDIDATE === "true";
  const iosBuildNumber = env.MOBILE_IOS_BUILD_NUMBER;
  if (internalGuest && !iosBuildNumber)
    throw new Error("Internal iOS guest release requires an explicit build number.");
  if (iosBuildNumber && !/^[1-9][0-9]{0,17}$/.test(iosBuildNumber))
    throw new Error("Invalid iOS build number.");
  const interfacePreview = env.MOBILE_IOS_INTERFACE_PREVIEW === "true";
  const publicCatalogPreview = env.MOBILE_PUBLIC_CATALOG_PREVIEW === "true";
  const scanCart = env.MOBILE_NATIVE_SCAN_CART === "true";
  const commerceOrigin = apiOrigin(
    env[`${prefix}_COMMERCE_API_ORIGIN`],
    selected,
  );
  if (
    (scanCart || commerceOrigin) &&
    (!scanCart ||
      !commerceOrigin ||
      selected !== "preview" ||
      !publicCatalogPreview ||
      origin)
  )
    throw new Error(
      "Native scan/cart requires a separate approved preview commerce origin and public catalog mode.",
    );
  const privateCatalogPreview = env.MOBILE_PRIVATE_CATALOG_PREVIEW === "true";
  if (
    publicCatalogPreview &&
    (selected !== "preview" ||
      origin ||
      interfacePreview ||
      privateCatalogPreview ||
      (env.EAS_BUILD === "true" && env.EAS_BUILD_PLATFORM !== "ios"))
  )
    throw new Error(
      "Public catalog is an isolated preview with no customer API; EAS requires iOS.",
    );
  const scanRehearsal = env.MOBILE_SCAN_REHEARSAL === "true";
  if (
    scanRehearsal &&
    (selected !== "development" ||
      !origin ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname) ||
      env.EAS_BUILD === "true")
  )
    throw new Error(
      "Scan rehearsal requires a loopback development API and cannot be built with EAS.",
    );
  if (
    privateCatalogPreview &&
    (selected !== "preview" ||
      origin ||
      interfacePreview ||
      env.EAS_BUILD === "true")
  )
    throw new Error("Private catalog is a disconnected browser preview only.");
  if (
    interfacePreview &&
    (selected !== "preview" || env.EAS_BUILD_PLATFORM !== "ios" || origin)
  )
    throw new Error(
      "Interface preview is iOS preview only and must have no connected API origin.",
    );
  if (
    releaseCandidate &&
    env.EAS_BUILD === "true" &&
    env.EAS_BUILD_PLATFORM !== "ios"
  )
    throw new Error(
      "Release candidate requires an explicit physical iOS build.",
    );
  if (
    releaseCandidate &&
    (selected !== "preview" ||
      !origin ||
      publicCatalogPreview ||
      scanCart ||
      commerceOrigin ||
      interfacePreview ||
      privateCatalogPreview ||
      scanRehearsal ||
      guestRelease ||
      !iosBuildNumber)
  )
    throw new Error(
      "Release candidate requires a connected internal preview with an explicit new iOS build number.",
    );
  if (
    selected === "production" &&
    easBuild &&
    buildPlatform === "ios" &&
    !iosBuildNumber
  )
    throw new Error("Production iOS requires an explicit App Store build number.");
  const iosId = env[`${prefix}_IOS_BUNDLE_ID`];
  const appleTeamId = env[`${prefix}_APPLE_TEAM_ID`];
  const androidId = env[`${prefix}_ANDROID_PACKAGE`];
  const scheme = env[`${prefix}_SCHEME`];
  if (
    productionNativeAccount &&
    (selected !== "production" ||
      !productionGuest ||
      origin !== "https://api.northsidecollectibles.com" ||
      scheme !== "northside-collectibles")
  )
    throw new Error(
      "Native Account requires the production guest profile, API origin and return scheme.",
    );
  if (appleTeamId && !/^[A-Z0-9]{10}$/.test(appleTeamId))
    throw new Error("Invalid Apple Developer team identifier.");
  for (const id of [iosId, androidId]) {
    if (id && !bundleId.test(id))
      throw new Error("Invalid mobile application identifier.");
  }
  if (
    scheme &&
    (!/^[a-z][a-z0-9+.-]{2,80}$/.test(scheme) ||
      ["http", "https", "javascript", "data", "file", "ftp"].includes(scheme))
  )
    throw new Error("Invalid mobile URL scheme.");
  for (const other of variants.filter((v) => v !== selected)) {
    const otherPrefix = `MOBILE_${other.toUpperCase()}`;
    if (
      (iosId && iosId === env[`${otherPrefix}_IOS_BUNDLE_ID`]) ||
      (androidId && androidId === env[`${otherPrefix}_ANDROID_PACKAGE`]) ||
      (scheme && scheme === env[`${otherPrefix}_SCHEME`])
    ) {
      throw new Error(
        "Mobile variants must use separate identifiers and URL schemes.",
      );
    }
    if (
      origin &&
      env[`${otherPrefix}_API_ORIGIN`] &&
      origin === apiOrigin(env[`${otherPrefix}_API_ORIGIN`], other)
    ) {
      throw new Error("Mobile variants must use separate API origins.");
    }
  }
  const projectId = env.MOBILE_EAS_PROJECT_ID;
  const owner = env.MOBILE_EXPO_OWNER;
  if (
    testFlightCounterQa &&
    (!internalAccount || !internalCounterQa || androidCounterQa ||
      env.MOBILE_IDENTIFIERS_APPROVED !== "true" ||
      (env.EAS_BUILD_PROFILE && env.EAS_BUILD_PROFILE !== "testflight-counter-qa"))
  ) {
    throw new Error("TestFlight counter QA requires the designated iOS profile with Wallet and counter enabled.");
  }
  const internalAccountBundle = testFlightCounterQa
    ? "com.northsidecollectibles.customer"
    : "com.northsidecollectibles.customer.preview";
  if (
    internalAccount &&
    (selected !== "production" ||
      !productionNativeAccount ||
      !iosBuildNumber ||
      (buildPlatform !== undefined && buildPlatform !== "ios") ||
      iosId !== internalAccountBundle ||
      appleTeamId !== "NF42JBZCBW" ||
      owner !== "northside-collectibles" ||
      projectId !== "ecfde92e-a01e-4158-b0ce-13908afa39ab" ||
      (!testFlightCounterQa && env.MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED !== "true"))
  ) {
    throw new Error("Internal Account requires the verified Northside iOS preview identity and an explicit build number.");
  }
  if (
    easBuild &&
    buildPlatform &&
    buildPlatform !== "ios" &&
    buildPlatform !== "android"
  )
    throw new Error("Unsupported EAS build platform.");
  const androidBuildNumber =
    selected === "production" ? env.MOBILE_ANDROID_VERSION_CODE : undefined;
  if (
    androidBuildNumber !== undefined &&
    (!/^[1-9][0-9]{0,9}$/.test(androidBuildNumber) ||
      Number(androidBuildNumber) > 2_100_000_000)
  ) {
    throw new Error("Invalid production Android version code.");
  }
  if (
    selected === "production" &&
    buildPlatform === "android" &&
    !androidBuildNumber
  )
    throw new Error("Production Android requires an explicit Play version code.");
  const androidVersion = androidBuildNumber
    ? Number(androidBuildNumber)
    : selected === "production"
      ? undefined
      : 1;
  if (projectId && !uuid.test(projectId))
    throw new Error("Invalid EAS project identifier.");
  if (owner && !/^[a-z0-9][a-z0-9-]{1,38}$/.test(owner))
    throw new Error("Invalid Expo organization name.");
  if (
    env.EAS_BUILD === "true" &&
    (publicCatalogPreview || releaseCandidate || internalGuest)
  ) {
    if (
      iosId !== "com.northsidecollectibles.customer.preview" ||
      appleTeamId !== "NF42JBZCBW" ||
      scheme !== "northside-collectibles-preview" ||
      owner !== "northside-collectibles" ||
      projectId !== "ecfde92e-a01e-4158-b0ce-13908afa39ab" ||
      env.MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED !== "true"
    )
      throw new Error(
        "iOS preview requires the verified Northside team, identifiers and Expo project.",
      );
  } else if (env.EAS_BUILD === "true" && interfacePreview) {
    if (
      !iosId ||
      !scheme ||
      !projectId ||
      !owner ||
      env.MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED !== "true"
    )
      throw new Error(
        "iOS interface preview requires approved iOS identifiers, company Expo owner and project ID.",
      );
  } else if (
    (env.EAS_BUILD === "true" ||
      (selected === "production" && (easBuild || buildPlatform === "android"))) &&
    ((buildPlatform !== "android" && !iosId) ||
      (buildPlatform !== "ios" && !androidId) ||
      !scheme ||
      !origin ||
      !projectId ||
      !owner ||
      env.MOBILE_IDENTIFIERS_APPROVED !== "true")
  ) {
    throw new Error(
      "EAS build requires approved variant identifiers, scheme, API origin, company Expo owner and project ID.",
    );
  }
  const nativeStore = env.MOBILE_NATIVE_STORE === "true" &&
    (!env.EAS_BUILD_PROFILE || env.EAS_BUILD_PROFILE === "production") &&
    !internalAccount && !internalWalletQa && !androidCounterQa;
  if (env.EAS_BUILD_PROFILE === "production" && env.MOBILE_NATIVE_STORE === "true" &&
      (!nativeStore || !productionNativeAccount || internalCounterQa || testFlightCounterQa ||
       shopCheckout || env.MOBILE_IDENTIFIERS_APPROVED !== "true" ||
       (buildPlatform === "ios" && iosId !== "com.northsidecollectibles.customer") ||
       (buildPlatform === "android" && androidId !== "com.northsidecollectibles.customer"))) {
    throw new Error("The native store requires production identity, sign-in and no QA or online checkout.");
  }
  const appScheme = internalWalletQa ? "northside-collectibles-preview" : scheme;
  return {
    name:
      internalWalletQa
        ? "Northside QA"
        : selected === "production" && !internalAccount
          ? "Northside Collectibles"
          : `Northside ${selected === "preview" || internalAccount ? "Preview" : "Dev"}`,
    slug: "northside-customer",
    version: "1.0.0",
    orientation: "default",
    userInterfaceStyle: "light",
    icon: "./assets/icon.png",
    ...(appScheme ? { scheme: appScheme } : {}),
    ...(owner ? { owner } : {}),
    ios: {
      supportsTablet: false,
      ...(iosId ? { bundleIdentifier: iosId } : {}),
      ...(appleTeamId ? { appleTeamId } : {}),
      buildNumber:
        iosBuildNumber ?? (scanCart ? "10" : publicCatalogPreview ? "2" : "1"),
    },
    android: {
      ...(androidId ? { package: androidId } : {}),
      ...(androidVersion !== undefined ? { versionCode: androidVersion } : {}),
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#FFFFFF",
      },
      blockedPermissions: [
        ...(selected === "production" && !previewDeviceIdentity
          ? ["android.permission.SYSTEM_ALERT_WINDOW"]
          : []),
        "android.permission.RECORD_AUDIO",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.READ_CONTACTS",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
      ],
    },
    web: {
      bundler: "metro",
      output: "single",
      name: "Northside Collectibles",
      favicon: "./assets/icon.png",
    },
    plugins: [
      ...(internalGuest || internalAccount || androidCounterQa ? [] : ["./plugins/withNorthsideBarcodeCamera.cjs"]),
      "expo-router",
      [
        "expo-camera",
        {
          cameraPermission: guestRelease
            ? "Allow Northside to scan product barcodes and slab QR codes to look up merchandise and prices."
            : "Allow Northside to scan product barcodes and take item photos for your service requests. Audio is not recorded.",
          recordAudioAndroid: false,
          microphonePermission: false,
        },
      ],
      [
        "expo-secure-store",
        { configureAndroidBackup: true, faceIDPermission: false },
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/splash.png",
          imageWidth: 260,
          resizeMode: "contain",
          backgroundColor: "#FFFFFF",
        },
      ],
      [
        "expo-build-properties",
        {
          ios: { deploymentTarget: "16.4" },
          android: {
            minSdkVersion: 28,
            compileSdkVersion: 37,
            targetSdkVersion: 36,
          },
        },
      ],
    ],
    updates: { enabled: false },
    extra: {
      mobile: {
        variant: selected,
        buildIdentity: {
          sourceCommit: sourceCommit ?? null,
          easBuildId: easBuildId ?? null,
        },
        ...(origin ? { apiOrigin: origin } : {}),
        ...(shopCheckout ? { shopCheckout: true } : {}),
        ...(breaksUrl ? { breaksUrl } : {}),
        ...(guestRelease ? { guestRelease: true } : {}),
        ...(nativeStore && productionNativeAccount ? { nativeStore: true } : {}),
        ...(internalGuest || internalAccount || androidCounterQa ? { guestScanStockCamera: true } : {}),
        ...(internalWalletQa
          ? { internalWalletQa: true, authApiOrigin: walletQaOrigin }
          : {}),
        ...(internalCounterQa ? { internalCounterQa: true } : {}),
        ...(appScheme &&
        (productionNativeAccount || (selected !== "production" && !guestRelease))
          ? { authReturnUri: `${appScheme}://auth/return` }
          : {}),
        apiBasePath: "/api/mobile/v1",
        catalogContractVersion: "northside.catalog.v1",
        servicesConnected: false,
        ...(releaseCandidate ? { releaseCandidate: true } : {}),
        ...(publicCatalogPreview ? { publicCatalogPreview: true } : {}),
        ...(scanCart
          ? { scanCart: true, commerceApiOrigin: commerceOrigin }
          : {}),
        ...(interfacePreview ? { interfacePreview: true } : {}),
        ...(privateCatalogPreview ? { privateCatalogPreview: true } : {}),
        ...(scanRehearsal ? { scanRehearsal: true } : {}),
      },
      ...(projectId ? { eas: { projectId } } : {}),
    },
  };
}
