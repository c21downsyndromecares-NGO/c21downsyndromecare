"use client";

import { useActionState } from "react";
import { cancelSubscriptionAdmin, type SubscriptionActionState } from "./subscription-actions";
import { buttonClass } from "@/lib/button-classes";
import { formStatus, formStatusError } from "@/lib/ui-classes";

const initialState: SubscriptionActionState = {};

export function AdminSubscriptionCancelButton({ id, status }: { id: string; status: string }) {
  const [state, action, pending] = useActionState(cancelSubscriptionAdmin, initialState);
  const cancellable = status === "active" || status === "non-renewing" || status === "attention";
  return <form action={action} className="admin-archive-form">
    <input type="hidden" name="id" value={id} />
    <button type="submit" className={buttonClass("outline")} disabled={!cancellable || pending}>{pending ? "Cancelling…" : "Cancel subscription"}</button>
    {state.error && <span role="alert" className={formStatusError}>{state.error}</span>}
    {state.success && <span role="status" className={formStatus}>{state.success}</span>}
  </form>;
}
