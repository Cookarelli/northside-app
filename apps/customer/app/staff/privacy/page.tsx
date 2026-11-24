import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StaffPrivacyAction } from "@/components/staff-privacy-action";
import { privateRequest } from "@/lib/server/http";
import {
  listStaffPrivacyRequests,
  staffPrivacyPageParams,
} from "@/lib/server/privacy-staff";
import { AccessError } from "@/lib/server/security";

export const dynamic = "force-dynamic";

const time = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Chicago",
});

function readView(params: Record<string, string | string[] | undefined>) {
  const url = new URL("https://staff.invalid/");
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value))
      value.forEach((v) => url.searchParams.append(key, v));
    else if (value !== undefined) url.searchParams.set(key, value);
  }
  try {
    return staffPrivacyPageParams(url);
  } catch (error) {
    if (error instanceof AccessError && error.status === 400) notFound();
    throw error;
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { view, page } = readView(await searchParams);
  const { requests, hasMore } = await privateRequest((db, actor) =>
    listStaffPrivacyRequests(db, actor, view, page),
  ).catch((error: unknown) => {
    if (error instanceof AccessError && error.status === 401)
      redirect("/staff/login");
    if (error instanceof AccessError && error.status === 403) notFound();
    throw error;
  });

  return (
    <section>
      <p>
        <Link href="/staff" prefetch={false}>
          Staff home
        </Link>
      </p>
      <h1>Account deletion requests</h1>
      <p>Review requests and record fulfillment and customer confirmation.</p>
      <nav aria-label="Account deletion request views">
        <Link
          href="/staff/privacy"
          prefetch={false}
          aria-current={view === "open" ? "page" : undefined}
        >
          Open requests
        </Link>
        {" · "}
        <Link
          href="/staff/privacy?view=history"
          prefetch={false}
          aria-current={view === "history" ? "page" : undefined}
        >
          Request history
        </Link>
      </nav>
      {requests.length === 0 && <p>No requests in this view.</p>}
      {requests.map((request) => (
        <section
          className="panel"
          key={request.id}
          aria-label={`Request ${request.id}`}
        >
          <h2>
            {request.status === "requested"
              ? "Requested"
              : request.status === "processing"
                ? "In review"
                : request.status === "completed"
                  ? "Completed"
                  : "Rejected"}
          </h2>
          <dl>
            <dt>Request reference</dt>
            <dd>{request.id}</dd>
            <dt>Received</dt>
            <dd>{time.format(request.created_at)} CT</dd>
            {(request.status === "requested" ||
              request.status === "processing") && (
              <>
                <dt>Northside customer reference</dt>
                <dd>{request.customer_id}</dd>
                <dt>Verified Shopify customer reference</dt>
                <dd>
                  {request.shopify_subject ??
                    "Unavailable. Confirm the owner before acting."}
                </dd>
              </>
            )}
            {request.processing_at && (
              <>
                <dt>Review started</dt>
                <dd>
                  {time.format(request.processing_at)} CT by{" "}
                  {request.processing_staff_id}
                </dd>
              </>
            )}
            {request.completed_at && (
              <>
                <dt>Completion recorded</dt>
                <dd>
                  {time.format(request.completed_at)} CT by{" "}
                  {request.completed_staff_id}
                </dd>
                <dt>Fulfillment reference</dt>
                <dd>{request.fulfillment_reference}</dd>
                <dt>Customer confirmation reference</dt>
                <dd>{request.confirmation_reference}</dd>
              </>
            )}
          </dl>
          {(request.status === "requested" ||
            request.status === "processing") && (
            <StaffPrivacyAction
              key={request.status}
              id={request.id}
              state={request.status}
            />
          )}
        </section>
      ))}
      <nav aria-label="Account deletion request pages">
        {page > 1 && (
          <Link
            href={`/staff/privacy?view=${view}&page=${page - 1}`}
            prefetch={false}
          >
            Previous page
          </Link>
        )}
        {page > 1 && hasMore && " · "}
        {hasMore && page < 9999 && (
          <Link
            href={`/staff/privacy?view=${view}&page=${page + 1}`}
            prefetch={false}
          >
            Next page
          </Link>
        )}
      </nav>
    </section>
  );
}
