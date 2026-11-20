import { transaction } from "@/lib/server/db";
import { liveOnly, TENANT } from "@/lib/server/providers";
import { uuid } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  if (!file.endsWith(".pdf")) return new Response(null, { status: 404 });
  let id: string;
  try {
    id = uuid(file.slice(0, -4));
  } catch {
    return new Response(null, { status: 404 });
  }
  try {
    liveOnly();
    const { rows } = await transaction("runtime", (db) =>
      db.query<{ pdf: Uint8Array | null }>(
        "select ns.public_general_terms_pdf($1,$2) as pdf",
        [TENANT, id],
      ),
    );
    const pdf = rows[0]?.pdf;
    if (!pdf) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition":
          'inline; filename="northside-general-account-terms.pdf"',
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
