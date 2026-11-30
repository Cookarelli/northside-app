"use client";

import { useState, type FormEvent } from "react";
import type {
  AccountTerms,
  AccountTermsAcceptance,
} from "../../../packages/customer-contracts/src/mvp";

const names = {
  general: "General account terms",
  grading: "Grading terms",
  consignment: "Consignment terms",
} as const;

export function AccountTermsReview({
  terms,
  continueToWallet = false,
}: {
  terms: AccountTerms;
  continueToWallet?: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked || busy || terms.status !== "required") return;
    const [general, grading, consignment] = (
      ["general", "grading", "consignment"] as const
    ).map(
      (kind) => terms.documents.find((document) => document.kind === kind)?.id,
    );
    if (!general || !grading || !consignment) return;
    const acceptance: AccountTermsAcceptance = {
      accepted: true,
      versions: { general, grading, consignment },
    };

    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/private/account-terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(acceptance),
      });
      if (response.ok) {
        if (continueToWallet) window.location.replace("/wallet");
        else window.location.reload();
        return;
      }
      if (response.status === 409 || response.status === 403) {
        setChecked(false);
        setNotice(
          "The terms changed. Refresh the page to review the latest versions.",
        );
      } else {
        setNotice("Your acceptance couldn’t be saved. Please try again.");
      }
    } catch {
      setNotice("Your acceptance couldn’t be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="account-terms-review">
      <h3 id="account-terms-review">Review the account terms</h3>
      {terms.status === "unavailable" && (
        <p role="status">
          Account access is waiting for an approved document. Currently
          unavailable: {terms.missing.map((kind) => names[kind]).join(", ")}.
        </p>
      )}
      <p>Service submissions and quotes have their own approval steps.</p>
      {terms.documents.map((document) => (
        <details key={document.id}>
          <summary>
            {document.title} · {document.version}
          </summary>
          <p>
            <a href={document.pdfUrl} target="_blank" rel="noopener noreferrer">
              Open or download {names[document.kind]} (PDF)
            </a>
          </p>
          <p style={{ whiteSpace: "pre-line" }}>{document.body}</p>
        </details>
      ))}
      {terms.status === "required" && (
        <form onSubmit={accept}>
          <p>
            <label>
              <input
                type="checkbox"
                checked={checked}
                required
                onChange={(event) => setChecked(event.target.checked)}
              />{" "}
              I have reviewed and agree to the listed versions.
            </label>
          </p>
          <button className="button" disabled={!checked || busy}>
            {busy ? "Saving acceptance…" : "Accept account terms"}
          </button>
        </form>
      )}
      {notice && <p role="alert">{notice}</p>}
    </section>
  );
}
