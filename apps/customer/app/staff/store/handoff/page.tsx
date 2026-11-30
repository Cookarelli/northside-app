import { notFound } from "next/navigation";
import { headers } from "next/headers";
import {
  counterQaLocalEnabled,
  fixturesAllowed,
  publicFlags,
} from "@/lib/policy.mjs";
import { StaffShoppingHandoff } from "@/components/shopping-workspace";
export default async function Page() {
  if (counterQaLocalEnabled(process.env)) {
    const host = (await headers()).get("host");
    if (host !== new URL(process.env.APP_ORIGIN!).host) notFound();
    return <StaffShoppingHandoff sample counterQa />;
  }
  const sample = fixturesAllowed(process.env);
  if (!sample && !publicFlags.barcodeScanning) notFound();
  return <StaffShoppingHandoff sample={sample} />;
}
