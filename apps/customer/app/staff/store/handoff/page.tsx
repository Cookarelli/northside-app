import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { counterQaOrigin } from "@/lib/counter-qa-host";
import { fixturesAllowed, publicFlags } from "@/lib/policy.mjs";
import { StaffShoppingHandoff } from "@/components/shopping-workspace";
export default async function Page() {
  const origin = counterQaOrigin("staff");
  if (origin) {
    const host = (await headers()).get("host");
    if (host !== new URL(origin).host) notFound();
    return <StaffShoppingHandoff sample counterQa />;
  }
  const sample = fixturesAllowed(process.env);
  if (!sample && !publicFlags.barcodeScanning) notFound();
  return <StaffShoppingHandoff sample={sample} />;
}
