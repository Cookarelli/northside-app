const version = "site-2026-11-14";

export const serviceTermsPdfs = {
  grading: {
    version,
    path: `/terms/grading-${version}.pdf`,
    label: "Read grading terms (PDF)",
  },
  consignment: {
    version,
    path: `/terms/consignment-${version}.pdf`,
    label: "Read consignment terms (PDF)",
  },
} as const;
