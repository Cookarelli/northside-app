import { reviewAccountTermsBefore } from "@/lib/server/account-terms-navigation";
import { BreakWorkspace } from "@/components/break-workspace";
import { fixturesAllowed } from "@/lib/policy.mjs";
export default async function Page() {
  await reviewAccountTermsBefore("/account/breaks");
  return <BreakWorkspace personal fixture={fixturesAllowed(process.env)} />;
}
