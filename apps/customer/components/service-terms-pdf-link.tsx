import { serviceTermsPdfs } from "../../../packages/customer-contracts/src/service-terms-documents";

export function ServiceTermsPdfLink({
  service,
}: {
  service: keyof typeof serviceTermsPdfs;
}) {
  const document = serviceTermsPdfs[service];
  return (
    <a href={document.path} type="application/pdf">
      {document.label}
    </a>
  );
}
