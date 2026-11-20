import { ServiceTermsPdfLink } from "@/components/service-terms-pdf-link";
import { ConsignmentWorkspace } from "@/components/consignment-workspace";
import { fixturesAllowed } from "@/lib/policy.mjs";
export default function Page() {
  return (
    <>
      <p>
        <ServiceTermsPdfLink service="consignment" />
      </p>
      <ConsignmentWorkspace
        fixture={fixturesAllowed(process.env)}
        staff={false}
      />
    </>
  );
}
