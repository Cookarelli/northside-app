import { reviewAccountTermsBefore } from "@/lib/server/account-terms-navigation";
import { LoyaltyWorkspace } from "@/components/loyalty-workspace";
import { fixturesAllowed } from "@/lib/policy.mjs";
export default async function Page() {
  await reviewAccountTermsBefore("/rewards");
  return <LoyaltyWorkspace fixture={fixturesAllowed(process.env)} />;
}
