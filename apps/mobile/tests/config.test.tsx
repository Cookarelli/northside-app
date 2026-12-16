import { describe, expect, it } from "@jest/globals";
import { apiOrigin, createAppConfig } from "../config/app";
import easConfig from "../eas.json";

describe("public native configuration boundary", () => {
  it("enables Shop checkout only for the configured connected app variant", () => {
    const settings = {
      MOBILE_DEVELOPMENT_SHOP_CHECKOUT: "true",
      MOBILE_DEVELOPMENT_API_ORIGIN: "http://127.0.0.1:3100",
    };
    expect(createAppConfig(settings).extra?.mobile.shopCheckout).toBe(true);
    expect(createAppConfig({ ...settings, MOBILE_APP_VARIANT: "preview" }).extra?.mobile.shopCheckout).toBeUndefined();
    expect(() => createAppConfig({ MOBILE_PREVIEW_SHOP_CHECKOUT: "true", MOBILE_APP_VARIANT: "preview" })).toThrow(/connected customer API/);
  });
  it("configures production iOS guest browsing with no login or checkout", () => {
    const settings = {
      MOBILE_APP_VARIANT: "production",
      MOBILE_PRODUCTION_API_ORIGIN: "https://api.northsidecollectibles.com",
      MOBILE_PRODUCTION_SCHEME: "northside-collectibles",
      MOBILE_PRODUCTION_GUEST_ONLY: "true",
    };
    const config = createAppConfig(settings);
    expect(config.extra?.mobile).toMatchObject({
      variant: "production",
      guestRelease: true,
      apiOrigin: "https://api.northsidecollectibles.com",
    });
    expect(config.extra?.mobile.authReturnUri).toBeUndefined();
    expect(config.extra?.mobile.shopCheckout).toBeUndefined();
    expect(config.extra?.mobile.guestScanStockCamera).toBeUndefined();
    expect(config.scheme).toBe("northside-collectibles");
    expect(config.plugins).toContain("./plugins/withNorthsideBarcodeCamera.cjs");
    for (const override of [
      { MOBILE_APP_VARIANT: "preview" },
      { MOBILE_PRODUCTION_API_ORIGIN: "" },
      { MOBILE_PRODUCTION_SHOP_CHECKOUT: "true" },
      { EAS_BUILD: "true", EAS_BUILD_PLATFORM: "android" },
    ]) {
      expect(() => createAppConfig({ ...settings, ...override })).toThrow(/Guest release/);
    }
  });

  it("uses the Store bundle with the dedicated QA Wallet and callback only in the counter TestFlight profile", () => {
    const eas = easConfig.build;
    const profile = eas["testflight-counter-qa"];
    const settings = {
      ...eas.production.env, ...eas.production.ios.env,
      ...profile.env, ...profile.ios.env,
      EAS_BUILD: "true", EAS_BUILD_PLATFORM: "ios", EAS_BUILD_PROFILE: "testflight-counter-qa",
    };
    const config = createAppConfig(settings);
    expect(profile.extends).toBe("testflight-v1");
    expect(profile.environment).toBe("preview");
    expect(config.ios?.bundleIdentifier).toBe("com.northsidecollectibles.customer");
    expect(config.ios?.buildNumber).toBe("26");
    expect(config.extra?.mobile).toMatchObject({
      guestRelease: true, internalCounterQa: true, internalWalletQa: true,
      authApiOrigin: "https://northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app",
      authReturnUri: "northside-collectibles-preview://auth/return",
    });
    expect(config.scheme).toBe("northside-collectibles-preview");
    expect(config.extra?.mobile.shopCheckout).toBeUndefined();
    for (const override of [
      { EAS_BUILD_PLATFORM: "android" }, { EAS_BUILD_PROFILE: "production" },
      { MOBILE_TESTFLIGHT_COUNTER_QA: "false" }, { MOBILE_INTERNAL_IOS_COUNTER_QA: "false" },
      { MOBILE_INTERNAL_IOS_WALLET_QA: "false" }, { MOBILE_IDENTIFIERS_APPROVED: "false" },
      { MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.northsidecollectibles.customer.preview" },
      { MOBILE_WALLET_QA_API_ORIGIN: "https://api.northsidecollectibles.com" },
      { MOBILE_PRODUCTION_SHOP_CHECKOUT: "true" },
    ]) {
      expect(() => createAppConfig({ ...settings, ...override })).toThrow();
    }
  });

  it("uses the verified preview identity for internal iOS guest browsing", () => {
    const settings = {
      MOBILE_APP_VARIANT: "preview",
      MOBILE_INTERNAL_IOS_GUEST_ONLY: "true",
      MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED: "true",
      MOBILE_PREVIEW_IOS_BUNDLE_ID: "com.northsidecollectibles.customer.preview",
      MOBILE_PREVIEW_APPLE_TEAM_ID: "NF42JBZCBW",
      MOBILE_PREVIEW_SCHEME: "northside-collectibles-preview",
      MOBILE_EXPO_OWNER: "northside-collectibles",
      MOBILE_EAS_PROJECT_ID: "ecfde92e-a01e-4158-b0ce-13908afa39ab",
      MOBILE_PREVIEW_API_ORIGIN: "https://api.northsidecollectibles.com",
      MOBILE_IOS_BUILD_NUMBER: "17",
      EAS_BUILD: "true",
      EAS_BUILD_PLATFORM: "ios",
    };
    const config = createAppConfig(settings);
    expect(config.extra?.mobile).toMatchObject({
      variant: "preview",
      guestRelease: true,
      guestScanStockCamera: true,
      apiOrigin: "https://api.northsidecollectibles.com",
    });
    expect(config.ios).toMatchObject({
      bundleIdentifier: "com.northsidecollectibles.customer.preview",
      buildNumber: "17",
    });
    expect(config.plugins).not.toContain("./plugins/withNorthsideBarcodeCamera.cjs");
    const connectedPreview = createAppConfig({
      ...settings,
      MOBILE_INTERNAL_IOS_GUEST_ONLY: "false",
      MOBILE_RELEASE_CANDIDATE: "true",
      MOBILE_PREVIEW_API_ORIGIN: "https://preview.example.test",
    });
    expect(connectedPreview.plugins).toContain("./plugins/withNorthsideBarcodeCamera.cjs");
    expect(config.extra?.mobile.authReturnUri).toBeUndefined();
    expect(config.extra?.mobile.shopCheckout).toBeUndefined();
    for (const override of [
      { MOBILE_PREVIEW_API_ORIGIN: "https://elsewhere.example.test" },
      { MOBILE_PREVIEW_IOS_BUNDLE_ID: "com.northsidecollectibles.customer" },
      { MOBILE_IOS_BUILD_NUMBER: "" },
      { MOBILE_RELEASE_CANDIDATE: "true" },
      { MOBILE_PREVIEW_SHOP_CHECKOUT: "true" },
      { EAS_BUILD_PLATFORM: "android" },
    ]) {
      expect(() => createAppConfig({ ...settings, ...override })).toThrow();
    }
  });

  it("enables the exact production Account return only through explicit opt-in while retaining guest protections", () => {
    const settings = {
      MOBILE_APP_VARIANT: "production",
      MOBILE_PRODUCTION_API_ORIGIN: "https://api.northsidecollectibles.com",
      MOBILE_PRODUCTION_SCHEME: "northside-collectibles",
      MOBILE_PRODUCTION_GUEST_ONLY: "true",
    };
    const optedIn = { ...settings, MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED: "true" };
    expect(createAppConfig(settings).extra?.mobile.authReturnUri).toBeUndefined();
    expect(createAppConfig({ ...settings, MOBILE_PRODUCTION_GUEST_ONLY: "false" }).extra?.mobile.authReturnUri).toBeUndefined();
    expect(createAppConfig(optedIn).extra?.mobile).toMatchObject({
      guestRelease: true,
      authReturnUri: "northside-collectibles://auth/return",
    });
    expect(createAppConfig(optedIn).extra?.mobile.shopCheckout).toBeUndefined();
    for (const override of [
      { MOBILE_APP_VARIANT: "preview", MOBILE_PRODUCTION_GUEST_ONLY: "false" },
      { MOBILE_PRODUCTION_API_ORIGIN: "https://other.example.test" },
      { MOBILE_PRODUCTION_SCHEME: "northside-collectibles-preview" },
      { MOBILE_PRODUCTION_GUEST_ONLY: "false" },
    ]) {
      expect(() => createAppConfig({ ...optedIn, ...override })).toThrow(/Native Account/);
    }
  });

  it("uses the approved ad hoc identity and exact production callback for internal Account", () => {
    const settings = {
      EAS_BUILD: "true",
      EAS_BUILD_PLATFORM: "ios",
      MOBILE_APP_VARIANT: "production",
      MOBILE_PRODUCTION_API_ORIGIN: "https://api.northsidecollectibles.com",
      MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.northsidecollectibles.customer.preview",
      MOBILE_PRODUCTION_APPLE_TEAM_ID: "NF42JBZCBW",
      MOBILE_PRODUCTION_SCHEME: "northside-collectibles",
      MOBILE_PRODUCTION_GUEST_ONLY: "true",
      MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED: "true",
      MOBILE_INTERNAL_IOS_NATIVE_ACCOUNT: "true",
      MOBILE_IOS_PREVIEW_IDENTIFIERS_APPROVED: "true",
      MOBILE_IDENTIFIERS_APPROVED: "true",
      MOBILE_EXPO_OWNER: "northside-collectibles",
      MOBILE_EAS_PROJECT_ID: "ecfde92e-a01e-4158-b0ce-13908afa39ab",
      MOBILE_IOS_BUILD_NUMBER: "18",
    };
    const config = createAppConfig(settings);
    expect(config.ios?.bundleIdentifier).toBe(settings.MOBILE_PRODUCTION_IOS_BUNDLE_ID);
    expect(config.ios?.buildNumber).toBe("18");
    expect(config.extra?.mobile).toMatchObject({
      variant: "production",
      apiOrigin: settings.MOBILE_PRODUCTION_API_ORIGIN,
      authReturnUri: "northside-collectibles://auth/return",
      guestRelease: true,
      guestScanStockCamera: true,
    });
    expect(config.extra?.mobile.shopCheckout).toBeUndefined();
    expect(config.plugins).not.toContain("./plugins/withNorthsideBarcodeCamera.cjs");
    expect(() => createAppConfig({ ...settings, MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.northsidecollectibles.customer" })).toThrow(/verified Northside iOS preview identity/);
    expect(() => createAppConfig({ ...settings, EAS_BUILD_PLATFORM: "android" })).toThrow(/verified Northside iOS preview identity/);
    const nativeQaOrigin =
      "https://northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app";
    const qa = {
      ...settings,
      MOBILE_IOS_BUILD_NUMBER: "22",
      MOBILE_INTERNAL_IOS_WALLET_QA: "true",
      MOBILE_WALLET_QA_API_ORIGIN: nativeQaOrigin,
    };
    const qaConfig = createAppConfig(qa);
    expect(qaConfig.name).toBe("Northside QA");
    expect(qaConfig.ios?.buildNumber).toBe("22");
    expect(qaConfig.scheme).toBe("northside-collectibles-preview");
    expect(qaConfig.extra?.mobile).toMatchObject({
      internalWalletQa: true,
      guestRelease: true,
      guestScanStockCamera: true,
      apiOrigin: settings.MOBILE_PRODUCTION_API_ORIGIN,
      authApiOrigin: nativeQaOrigin,
      authReturnUri: "northside-collectibles-preview://auth/return",
    });
    expect(qaConfig.extra?.mobile.shopCheckout).toBeUndefined();
    expect(qaConfig.extra?.mobile.internalCounterQa).toBeUndefined();
    const counterConfig = createAppConfig({
      ...qa,
      MOBILE_INTERNAL_IOS_COUNTER_QA: "true",
      MOBILE_IOS_BUILD_NUMBER: "23",
    });
    expect(counterConfig.ios?.buildNumber).toBe("23");
    expect(counterConfig.extra?.mobile).toMatchObject({
      internalCounterQa: true,
      internalWalletQa: true,
      authApiOrigin: nativeQaOrigin,
      guestRelease: true,
      guestScanStockCamera: true,
    });
    expect(counterConfig.extra?.mobile.shopCheckout).toBeUndefined();
    expect(() => createAppConfig({
      ...settings,
      MOBILE_INTERNAL_IOS_COUNTER_QA: "true",
    })).toThrow(/requires the iOS Wallet QA profile/);
    expect(config.extra?.mobile.authApiOrigin).toBeUndefined();
    for (const override of [
      { MOBILE_INTERNAL_IOS_NATIVE_ACCOUNT: "false" },
      { MOBILE_WALLET_QA_API_ORIGIN: settings.MOBILE_PRODUCTION_API_ORIGIN },
      { MOBILE_WALLET_QA_API_ORIGIN: "" },
      { MOBILE_WALLET_QA_API_ORIGIN: "https://northside-customer-pilot-git-in-a7ee5f-steves-projects-e37a4ef4.vercel.app" },
      { MOBILE_INTERNAL_IOS_WALLET_QA: "false" },
    ]) {
      expect(() => createAppConfig({ ...qa, ...override })).toThrow(/dedicated native QA API/);
    }
  });

  it("requires explicit production build numbers on iOS and Android", () => {
    const settings = {
      EAS_BUILD: "true",
      MOBILE_APP_VARIANT: "production",
      MOBILE_PRODUCTION_API_ORIGIN: "https://api.northsidecollectibles.com",
      MOBILE_PRODUCTION_ANDROID_PACKAGE: "com.example.syntheticcustomer",
      MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.example.syntheticcustomer",
      MOBILE_PRODUCTION_SCHEME: "northside-collectibles",
      MOBILE_PRODUCTION_GUEST_ONLY: "true",
      MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED: "true",
      MOBILE_IDENTIFIERS_APPROVED: "true",
      MOBILE_EXPO_OWNER: "example-company",
      MOBILE_EAS_PROJECT_ID: "11111111-1111-4111-8111-111111111111",
    };
    const ios = { ...settings, EAS_BUILD_PLATFORM: "ios" };
    const android = { ...settings, EAS_BUILD_PLATFORM: "android" };
    expect(() => createAppConfig(ios)).toThrow(/explicit App Store build number/);
    expect(createAppConfig({ ...ios, MOBILE_IOS_BUILD_NUMBER: "19" }).ios?.buildNumber).toBe("19");
    expect(() => createAppConfig(android)).toThrow(/explicit Play version code/);
    const numbered = { ...android, MOBILE_ANDROID_VERSION_CODE: "2100000000" };
    expect(createAppConfig(numbered).android).toMatchObject({
      package: "com.example.syntheticcustomer",
      versionCode: 2_100_000_000,
    });
    expect(createAppConfig(numbered).extra?.mobile).toMatchObject({
      guestRelease: true,
      authReturnUri: "northside-collectibles://auth/return",
    });
    for (const version of ["", "0", "0002", "2.5", "2100000001", "99999999999"]) {
      expect(() => createAppConfig({ ...android, MOBILE_ANDROID_VERSION_CODE: version })).toThrow(/Invalid production Android version code/);
    }
    for (const override of [
      { MOBILE_PRODUCTION_ANDROID_PACKAGE: "" },
      { MOBILE_IDENTIFIERS_APPROVED: "false" },
    ]) {
      expect(() => createAppConfig({ ...numbered, EAS_BUILD: "1", ...override })).toThrow(/approved variant identifiers/);
    }
    const guestAndroid = { ...numbered, MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED: "false" };
    expect(createAppConfig(guestAndroid).extra?.mobile.authReturnUri).toBeUndefined();
    expect(createAppConfig(guestAndroid).extra?.mobile.shopCheckout).toBeUndefined();
    expect(() => createAppConfig({ ...guestAndroid, MOBILE_PRODUCTION_API_ORIGIN: "https://other.example.test" })).toThrow(/Guest release/);
    expect(createAppConfig({ MOBILE_APP_VARIANT: "production" }).android?.versionCode).toBeUndefined();
    for (const variant of ["development", "preview"]) {
      expect(createAppConfig({ MOBILE_APP_VARIANT: variant, MOBILE_ANDROID_VERSION_CODE: "15" }).android?.versionCode).toBe(1);
    }
  });

  it("keeps sample scan rehearsal confined to local development and out of EAS builds", () => {
    const local = { MOBILE_SCAN_REHEARSAL: "true", MOBILE_DEVELOPMENT_API_ORIGIN: "http://127.0.0.1:8098" };
    expect(createAppConfig(local).extra?.mobile.scanRehearsal).toBe(true);
    expect(createAppConfig({}).extra?.mobile.scanRehearsal).toBeUndefined();
    for (const env of [{ MOBILE_SCAN_REHEARSAL: "true" }, { ...local, EAS_BUILD: "true" }, { ...local, MOBILE_APP_VARIANT: "preview" }, { ...local, MOBILE_DEVELOPMENT_API_ORIGIN: "https://stage.example.test" }]) expect(() => createAppConfig(env)).toThrow(/rehearsal/);
  });
  it("runs locally without inventing registered production identities or a backend", () => {
    const config = createAppConfig({});
    expect(config.ios?.bundleIdentifier).toBeUndefined();
    expect(config.android?.package).toBeUndefined();
    expect(config.scheme).toBeUndefined();
    expect(config.extra?.mobile.apiOrigin).toBeUndefined();
    expect(config.extra?.mobile.servicesConnected).toBe(false);
    expect(config.extra?.mobile.apiBasePath).toBe("/api/mobile/v1");
  });

  it.each(["development", "preview", "production"])(
    "selects only the %s API origin and identifier",
    (variant) => {
      const config = createAppConfig({
        MOBILE_APP_VARIANT: variant,
        MOBILE_DEVELOPMENT_API_ORIGIN: "http://127.0.0.1:3000",
        MOBILE_PREVIEW_API_ORIGIN: "https://preview.example.test",
        MOBILE_PRODUCTION_API_ORIGIN: "https://production.example.test",
        MOBILE_DEVELOPMENT_IOS_BUNDLE_ID: "com.example.northside.dev",
        MOBILE_PREVIEW_IOS_BUNDLE_ID: "com.example.northside.preview",
        MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.example.northside.customer",
      });
      const origins = {
        development: "http://127.0.0.1:3000",
        preview: "https://preview.example.test",
        production: "https://production.example.test",
      };
      expect(config.extra?.mobile.apiOrigin).toBe(
        origins[variant as keyof typeof origins],
      );
      expect(config.extra?.mobile.variant).toBe(variant);
    },
  );

  it.each([
    "http://production.example.test",
    "https://user:password@example.test",
    "https://example.test/api",
    "https://example.test?token=private",
    "https://example.test#private",
    "https://localhost",
    "not-a-url",
  ])("rejects unsafe production origin %s", (value) => {
    expect(() => apiOrigin(value, "production")).toThrow();
  });

  it("allows cleartext loopback only for development", () => {
    expect(apiOrigin("http://localhost:3000", "development")).toBe(
      "http://localhost:3000",
    );
    expect(() => apiOrigin("http://localhost:3000", "preview")).toThrow();
    expect(() => apiOrigin("http://192.168.1.5:3000", "development")).toThrow();
  });

  it("does not fall back from missing production origin to development", () => {
    expect(
      createAppConfig({
        MOBILE_APP_VARIANT: "production",
        MOBILE_DEVELOPMENT_API_ORIGIN: "http://localhost:3000",
      }).extra?.mobile.apiOrigin,
    ).toBeUndefined();
  });

  it("rejects accidental variant identity and origin collisions", () => {
    expect(() =>
      createAppConfig({
        MOBILE_DEVELOPMENT_IOS_BUNDLE_ID: "com.example.same",
        MOBILE_PRODUCTION_IOS_BUNDLE_ID: "com.example.same",
      }),
    ).toThrow(/separate identifiers/);
    expect(() =>
      createAppConfig({
        MOBILE_DEVELOPMENT_API_ORIGIN: "https://same.example.test",
        MOBILE_PRODUCTION_API_ORIGIN: "https://same.example.test/",
      }),
    ).toThrow(/separate API origins/);
  });

  it("projects no provider tokens, private identities or unrelated environment data", () => {
    const config = createAppConfig({
      SHOPIFY_ADMIN_TOKEN: "private-token-synthetic",
      DATABASE_URL: "private-db-synthetic",
      EXPO_PUBLIC_ACCIDENTAL_SECRET: "private-public-synthetic",
      CUSTOMER_ID: "private-customer-synthetic",
    });
    const serialized = JSON.stringify(config);
    expect(serialized).not.toContain("synthetic");
    expect(serialized).not.toContain("SHOPIFY");
    expect(serialized).not.toContain("DATABASE");
    expect(config.updates?.enabled).toBe(false);
  });

  it.each([
    { MOBILE_APP_VARIANT: "unknown" },
    { MOBILE_DEVELOPMENT_IOS_BUNDLE_ID: "invalid id" },
    { MOBILE_DEVELOPMENT_ANDROID_PACKAGE: "invalid" },
    { MOBILE_DEVELOPMENT_SCHEME: "https://example.test" },
    { MOBILE_DEVELOPMENT_SCHEME: "javascript" },
    { MOBILE_DEVELOPMENT_SCHEME: "https" },
    { MOBILE_EAS_PROJECT_ID: "made-up" },
  ])("rejects malformed build settings %j", (env) => {
    expect(() => createAppConfig(env)).toThrow();
  });

  it("blocks EAS until approval and actual organization/project inputs are supplied", () => {
    expect(() => createAppConfig({ EAS_BUILD: "true" })).toThrow(
      /requires approved/,
    );
    const settings = {
      EAS_BUILD: "true",
      MOBILE_IDENTIFIERS_APPROVED: "true",
      MOBILE_EXPO_OWNER: "example-company",
      MOBILE_EAS_PROJECT_ID: "11111111-1111-4111-8111-111111111111",
      MOBILE_DEVELOPMENT_IOS_BUNDLE_ID: "com.example.northside.dev",
      MOBILE_DEVELOPMENT_ANDROID_PACKAGE: "com.example.northside.dev",
      MOBILE_DEVELOPMENT_SCHEME: "example-northside-dev",
      MOBILE_DEVELOPMENT_API_ORIGIN: "https://dev.example.test",
    };
    expect(createAppConfig(settings).ios?.bundleIdentifier).toBe(
      "com.example.northside.dev",
    );
    expect(() =>
      createAppConfig({ ...settings, MOBILE_IDENTIFIERS_APPROVED: "false" }),
    ).toThrow();
  });

  it.each(["ios", "android"])(
    "requires the selected %s identifier without inventing another platform registration",
    (platform) => {
      const settings = {
        EAS_BUILD: "true",
        EAS_BUILD_PLATFORM: platform,
        MOBILE_IDENTIFIERS_APPROVED: "true",
        MOBILE_EXPO_OWNER: "example-company",
        MOBILE_EAS_PROJECT_ID: "11111111-1111-4111-8111-111111111111",
        MOBILE_PREVIEW_SCHEME: "example-northside-preview",
        MOBILE_PREVIEW_API_ORIGIN: "https://stage.example.test",
        MOBILE_APP_VARIANT: "preview",
        [platform === "ios"
          ? "MOBILE_PREVIEW_IOS_BUNDLE_ID"
          : "MOBILE_PREVIEW_ANDROID_PACKAGE"]: "com.example.northside.preview",
      };
      const config = createAppConfig(settings);
      expect(config.extra?.mobile.apiOrigin).toBe("https://stage.example.test");
      expect(config.extra?.mobile.interfacePreview).toBeUndefined();
      expect(
        platform === "ios" ? config.android?.package : config.ios?.bundleIdentifier,
      ).toBeUndefined();
      const selectedKey = platform === "ios"
        ? "MOBILE_PREVIEW_IOS_BUNDLE_ID"
        : "MOBILE_PREVIEW_ANDROID_PACKAGE";
      expect(() => createAppConfig({ ...settings, [selectedKey]: undefined })).toThrow(/requires approved/);
      expect(() => createAppConfig({ ...settings, EAS_BUILD_PLATFORM: undefined })).toThrow(/requires approved/);
      expect(() => createAppConfig({ ...settings, EAS_BUILD_PLATFORM: "web" })).toThrow(/Unsupported EAS/);
      for (const key of ["MOBILE_IDENTIFIERS_APPROVED", "MOBILE_PREVIEW_SCHEME", "MOBILE_PREVIEW_API_ORIGIN", "MOBILE_EXPO_OWNER", "MOBILE_EAS_PROJECT_ID"]) {
        expect(() => createAppConfig({ ...settings, [key]: undefined })).toThrow(/requires approved/);
      }
      expect(() => createAppConfig({
        ...settings,
        [platform === "ios" ? "MOBILE_PREVIEW_ANDROID_PACKAGE" : "MOBILE_PREVIEW_IOS_BUNDLE_ID"]: "invalid id",
      })).toThrow(/Invalid mobile application identifier/);
    },
  );

  it("pins supported OS targets and requests camera-only scanning permission", () => {
    const config = createAppConfig({});
    expect(config.plugins).toContainEqual([
      "expo-build-properties",
      {
        ios: { deploymentTarget: "16.4" },
        android: {
          minSdkVersion: 28,
          compileSdkVersion: 37,
          targetSdkVersion: 36,
        },
      },
    ]);
    expect(config.android?.blockedPermissions).not.toContain(
      "android.permission.CAMERA",
    );
    expect(config.plugins).toContainEqual([
      "expo-camera",
      {
        cameraPermission:
          "Allow Northside to scan product barcodes and take item photos for your service requests. Audio is not recorded.",
        recordAudioAndroid: false,
        microphonePermission: false,
      },
    ]);
    expect(config.android?.blockedPermissions).toContain(
      "android.permission.RECORD_AUDIO",
    );
    expect(config.android?.blockedPermissions).toContain(
      "android.permission.READ_EXTERNAL_STORAGE",
    );
    expect(config.android?.blockedPermissions).toContain(
      "android.permission.WRITE_EXTERNAL_STORAGE",
    );
    expect(config.ios?.infoPlist?.NSCameraUsageDescription).toBeUndefined();
  });
});

describe("Northside store candidates", () => {
  it.each(["ios", "android"] as const)("ships the approved %s identity without QA or preview services", platform => {
    const profile = easConfig.build.production;
    const env = {
      ...profile.env, ...profile[platform].env,
      EAS_BUILD: "true", EAS_BUILD_PROFILE: "production", EAS_BUILD_PLATFORM: platform,
    };
    const config = createAppConfig(env);
    expect(profile.distribution).toBe("store");
    expect(profile.android.buildType).toBe("app-bundle");
    expect(platform === "ios" ? config.ios?.bundleIdentifier : config.android?.package)
      .toBe("com.northsidecollectibles.customer");
    expect(config.extra?.mobile).toMatchObject({
      variant: "production", nativeStore: true, guestRelease: true,
      apiOrigin: "https://api.northsidecollectibles.com",
      authReturnUri: "northside-collectibles://auth/return",
    });
    for (const key of ["internalCounterQa", "internalWalletQa", "authApiOrigin", "shopCheckout", "scanRehearsal"])
      expect(config.extra?.mobile[key]).toBeUndefined();
    expect(config.android?.blockedPermissions).toContain("android.permission.SYSTEM_ALERT_WINDOW");
    expect(() => createAppConfig({ ...env, MOBILE_PRODUCTION_NATIVE_ACCOUNT_ENABLED: "false" })).toThrow();
    expect(() => createAppConfig({ ...env, MOBILE_INTERNAL_IOS_WALLET_QA: "true" })).toThrow();
  });
});
