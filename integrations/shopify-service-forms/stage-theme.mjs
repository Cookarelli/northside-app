import { readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const [themeDirectory, candidate] = process.argv.slice(2);
if (!themeDirectory || !candidate || process.argv.length !== 4) {
  throw new Error(
    "Usage: node integrations/shopify-service-forms/stage-theme.mjs <local theme copy> <https://candidate-host>",
  );
}
const candidateUrl = new URL(candidate);
if (
  candidateUrl.protocol !== "https:" ||
  candidateUrl.href !== candidateUrl.origin + "/"
) {
  throw new Error("Use only the approved HTTPS candidate origin.");
}

const root = resolve(themeDirectory);
if (!(await stat(join(root, "layout/theme.liquid"))).isFile()) {
  throw new Error(
    "Expected a full local copy of the Northside storefront theme.",
  );
}
const sectionPath = join(root, "sections/northside-service-email-form.liquid");
let section = await readFile(sectionPath, "utf8");
const formHeading =
  '        <h2 id="{{ form_id }}-heading">{{ heading_key | t }}</h2>';
const pdfRender =
  "        {% render 'northside-service-terms-pdf', url: section.settings.terms_pdf_url, service: program %}";
if (
  !section.includes(formHeading) ||
  !section.includes('id="service-request"')
) {
  throw new Error("Expected the existing Northside service form section.");
}
if (!section.includes(pdfRender)) {
  section = section.replace(formHeading, formHeading + "\n" + pdfRender);
}
const schema = /({% schema %}\s*)([\s\S]*?)(\s*{% endschema %})/.exec(section);
if (!schema)
  throw new Error("The existing service section must have a schema.");
const settings = JSON.parse(schema[2]);
if (!settings.settings.some(({ id }) => id === "request_api_url")) {
  throw new Error("Expected the original service form endpoint setting.");
}
if (!settings.settings.some(({ id }) => id === "terms_pdf_url")) {
  settings.settings.push({
    type: "url",
    id: "terms_pdf_url",
    label: "Approved agreement PDF",
  });
}
section = section.replace(
  schema[0],
  schema[1] + JSON.stringify(settings, null, 2) + schema[3],
);

const templates = await Promise.all(
  ["grading", "consignment"].map(async (service) => {
    const path = join(root, `templates/page.northside-${service}.json`);
    const raw = await readFile(path, "utf8");
    const header = raw.match(/^\s*\/\*[\s\S]*?\*\/\s*/)?.[0] ?? "";
    const template = JSON.parse(raw.slice(header.length));
    const form = template.sections?.service_request;
    if (
      form?.type !== "northside-service-email-form" ||
      form.settings?.service !== service ||
      !template.order?.includes("service_request")
    ) {
      throw new Error(
        `Expected the original Northside ${service} service request section.`,
      );
    }
    form.settings.request_api_url = new URL(
      "/api/shopify/service-email",
      candidateUrl,
    ).href;
    form.settings.terms_pdf_url = new URL(
      `/terms/${service}-site-2026-11-14.pdf`,
      candidateUrl,
    ).href;
    return { path, content: header + JSON.stringify(template, null, 2) + "\n" };
  }),
);

const snippet = await readFile(
  new URL(
    "./theme/snippets/northside-service-terms-pdf.liquid",
    import.meta.url,
  ),
  "utf8",
);
await Promise.all([
  writeFile(join(root, "snippets/northside-service-terms-pdf.liquid"), snippet),
  writeFile(sectionPath, section),
  ...templates.map(({ path, content }) => writeFile(path, content)),
]);
console.log(
  "Staged the existing grading and consignment forms with their approved PDF links.",
);
