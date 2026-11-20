// Metro loads this .cjs configuration with Node's CommonJS loader.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDefaultConfig } = require("expo/metro-config");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("node:path");
const config = getDefaultConfig(__dirname);
const contracts = path.resolve(__dirname, "../../packages/customer-contracts");
const portableZod = require.resolve("zod", {
  paths: [path.dirname(require.resolve("@northside/customer-contracts/mvp"))],
});
// Metro needs the resolved pnpm store directory to hash the contract dependency.
config.watchFolders = [
  ...config.watchFolders,
  contracts,
  path.dirname(portableZod),
];
const contractModules = {
  "@northside/customer-contracts/mvp": "mvp.ts",
  "@northside/customer-contracts/service-requests": "service-requests.ts",
  "@northside/customer-contracts/tracking": "tracking.ts",
  "@northside/customer-contracts/shopping": "shopping.ts",
};
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === "zod" &&
    context.originModulePath.startsWith(contracts + path.sep)
  )
    return { type: "sourceFile", filePath: portableZod };
  const source =
    Object.hasOwn(contractModules, moduleName) && contractModules[moduleName];
  const target = source ? path.join(contracts, "src", source) : moduleName;
  return context.resolveRequest(context, target, platform);
};
module.exports = config;
