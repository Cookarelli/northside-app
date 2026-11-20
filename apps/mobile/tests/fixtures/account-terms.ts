import type { AccountTerms } from "@northside/customer-contracts/mvp";
import { MOBILE_CONTRACT_VERSION } from "@northside/customer-contracts/mobile";

export const sampleTermsDocuments: AccountTerms["documents"] = [
  {
    kind: "general",
    id: "11111111-0000-4000-8111-111111111111",
    version: "synthetic-general-v1",
    title: "SAMPLE General terms",
    body: "Synthetic account terms for the local acceptance test.",
    pdfUrl: "/terms/general/11111111-0000-4000-8111-111111111111.pdf",
  },
  {
    kind: "grading",
    id: "22222222-0000-4000-8222-222222222222",
    version: "synthetic-grading-v1",
    title: "SAMPLE Grading terms",
    body: "Synthetic grading terms for the local acceptance test.",
    pdfUrl: "/terms/grading-site-2026-11-14.pdf",
  },
  {
    kind: "consignment",
    id: "33333333-0000-4000-8333-333333333333",
    version: "synthetic-consignment-v1",
    title: "SAMPLE Consignment terms",
    body: "Synthetic consignment terms for the local acceptance test.",
    pdfUrl: "/terms/consignment-site-2026-11-14.pdf",
  },
];

export function sampleAccountTerms(
  status: AccountTerms["status"] = "accepted",
): AccountTerms {
  return {
    contractVersion: MOBILE_CONTRACT_VERSION,
    kind: "account-terms",
    status,
    documents:
      status === "unavailable"
        ? sampleTermsDocuments.filter(({ kind }) => kind !== "general")
        : sampleTermsDocuments,
    missing: status === "unavailable" ? ["general"] : [],
    acceptedAt: status === "accepted" ? "2026-11-20T19:00:00.000Z" : null,
  };
}
