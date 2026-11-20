import { EngagementStaff } from "@/components/engagement-workspace";
import { fixturesAllowed } from "@/lib/policy.mjs";
export default function Page() {
  const sample = fixturesAllowed(process.env);
  return (
    <EngagementStaff
      sample={sample}
      review={sample && process.env.NORTHSIDE_EVENT_REVIEW === "1"}
    />
  );
}
