import { createAppConfig } from "../config/app";
import { readFileSync } from "node:fs";
import { join } from "node:path";

try {
  const variant = process.argv[2] ?? "development";
  const platform = process.argv[3] ?? process.env.EAS_BUILD_PLATFORM;
  const profile = process.argv[4] ?? variant;
  if (
    profile !== variant &&
    !((profile === "testflight-v1" || profile === "testflight-counter-qa") && variant === "production" && platform === "ios") &&
    !(profile === "device-v1" && variant === "production" && (platform === "ios" || platform === "android")) &&
    !(profile === "android-counter-qa" && variant === "production" && platform === "android") &&
    !(
      (profile === "internal-rc" || profile === "internal-guest") &&
      variant === "preview" &&
      platform === "ios"
    ) &&
    !(
      (profile === "internal-account" ||
        profile === "internal-wallet-qa" ||
        profile === "internal-counter-qa") &&
      variant === "production" &&
      platform === "ios"
    )
  )
    throw new Error("The profile must match the variant and platform. Internal Account, Wallet and counter QA use production iOS.");
  const eas = JSON.parse(readFileSync(join(process.cwd(), "eas.json"), "utf8"));
  const profileEnvironment = (
    name: string,
    seen = new Set<string>(),
  ): Record<string, string> => {
    const selected = eas.build[name];
    if (!selected || seen.has(name))
      throw new Error("Invalid build profile inheritance.");
    seen.add(name);
    return {
      ...(selected.extends ? profileEnvironment(selected.extends, seen) : {}),
      ...selected.env,
      ...(platform === "ios" || platform === "android" ? selected[platform]?.env : {}),
    };
  };
  const profileEnv: Record<string, string> =
    (variant === "preview" || variant === "production") &&
    (platform === "ios" || platform === "android")
      ? profileEnvironment(profile)
      : {};
  const config = createAppConfig({
    ...process.env,
    ...profileEnv,
    EAS_BUILD: "true",
    EAS_BUILD_PROFILE: profile,
    MOBILE_APP_VARIANT: variant,
    ...(platform ? { EAS_BUILD_PLATFORM: platform } : {}),
  });
  console.log(
    `Build configuration ready for ${config.extra?.mobile.variant}. No build was started.`,
  );
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "Build configuration is incomplete.",
  );
  process.exitCode = 1;
}
