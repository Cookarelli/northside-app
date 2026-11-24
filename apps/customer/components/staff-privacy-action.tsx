"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function StaffPrivacyAction({
  id,
  state,
}: {
  id: string;
  state: "requested" | "processing";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const completing = state === "processing";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const body = completing
      ? {
          id,
          action: "complete",
          verified: fields.get("verified") === "on",
          fulfillmentReference: fields.get("fulfillment"),
          confirmationReference: fields.get("confirmation"),
        }
      : { id, action: "start" };
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/private/staff/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (response.ok) {
        setMessage(completing ? "Completion recorded." : "Review started.");
        router.refresh();
        return;
      }
      setMessage(
        response.status === 409
          ? "This request changed. Refresh the queue before making another update."
          : response.status === 401 || response.status === 403
            ? "Sign in with an authorized staff account to update this request."
            : "The update could not be saved. Check the request and evidence references.",
      );
    } catch {
      setMessage(
        "Connection lost. Refresh the queue to check whether the update was recorded.",
      );
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {completing && (
          <>
            <legend>Record the completed request</legend>
            <p>
              Enter private ticket references. Leave out personal details and
              message text.
            </p>
            <p>
              <label>
                Fulfillment reference{" "}
                <input
                  name="fulfillment"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={120}
                  pattern="[A-Za-z0-9][A-Za-z0-9._\x2D]{2,119}"
                />
              </label>
            </p>
            <p>
              <label>
                Customer confirmation reference{" "}
                <input
                  name="confirmation"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={120}
                  pattern="[A-Za-z0-9][A-Za-z0-9._\x2D]{2,119}"
                />
              </label>
            </p>
            <p>
              <label>
                <input name="verified" type="checkbox" required /> I verified
                fulfillment and sent the completion confirmation to the
                customer.
              </label>
            </p>
          </>
        )}
        <button type="submit">
          {completing ? "Record completion" : "Start review"}
        </button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
