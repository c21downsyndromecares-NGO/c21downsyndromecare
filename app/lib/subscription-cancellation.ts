export type CancelActor =
  | { kind: "admin"; userId: string; role: string }
  | { kind: "donor"; userId: string; email: string | null; emailVerified: boolean };

export type SubscriptionRecord = { id: string; code: string; status: string; donorEmail: string };

export type PaystackSubscription = { status: string; emailToken: string };

export type CancelDeps = {
  loadSubscription(id: string): Promise<SubscriptionRecord | null>;
  fetchProviderSubscription(code: string): Promise<PaystackSubscription | null>;
  disableProviderSubscription(code: string, token: string): Promise<boolean>;
  finalize(id: string, actorId: string, actorKind: "admin" | "donor"): Promise<{ changed: boolean; jobEnqueued: boolean } | null>;
};

export type CancelResult =
  | { ok: true; alreadyCancelled: boolean; emailQueued: boolean }
  | { ok: false; status: 400 | 403 | 404 | 502; error: string };

export const cancelAdminRoles = ["owner", "admin", "finance"] as const;
const terminalStatuses = ["cancelled", "completed"];
const providerInactive = ["cancelled", "complete", "completed"];

export function actorOwnsSubscription(actor: CancelActor, subscription: SubscriptionRecord): boolean {
  if (actor.kind === "admin") return (cancelAdminRoles as readonly string[]).includes(actor.role);
  return actor.emailVerified && Boolean(actor.email) && actor.email!.trim().toLowerCase() === subscription.donorEmail.trim().toLowerCase();
}

export async function cancelSubscription(deps: CancelDeps, actor: CancelActor, subscriptionId: string): Promise<CancelResult> {
  const subscription = await deps.loadSubscription(subscriptionId);
  // Unauthorised callers receive the same response as for a missing record so ids cannot be probed.
  if (!subscription || !actorOwnsSubscription(actor, subscription)) return { ok: false, status: 404, error: "Subscription not found." };
  if (terminalStatuses.includes(subscription.status)) return { ok: true, alreadyCancelled: true, emailQueued: false };

  const provider = await deps.fetchProviderSubscription(subscription.code);
  if (!provider) return { ok: false, status: 502, error: "The payment provider could not be reached. Nothing was changed; please try again." };
  if (!providerInactive.includes(provider.status)) {
    if (!(await deps.disableProviderSubscription(subscription.code, provider.emailToken))) {
      return { ok: false, status: 502, error: "The payment provider did not confirm the cancellation. Please try again." };
    }
  }
  const result = await deps.finalize(subscription.id, actor.userId, actor.kind);
  if (!result) return { ok: false, status: 502, error: "The cancellation was sent to the provider but could not be recorded. Retry to finish it safely." };
  return { ok: true, alreadyCancelled: false, emailQueued: result.jobEnqueued };
}

type Fetcher = typeof fetch;

export function createPaystackSubscriptionClient(secret: string, fetcher: Fetcher = fetch) {
  const headers = { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  return {
    async fetchSubscription(code: string): Promise<PaystackSubscription | null> {
      const response = await fetcher(`https://api.paystack.co/subscription/${encodeURIComponent(code)}`, {
        headers, cache: "no-store", signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return null;
      const body = await response.json().catch(() => null) as { status?: boolean; data?: { status?: string; email_token?: string } } | null;
      if (!body?.status || typeof body.data?.status !== "string" || typeof body.data.email_token !== "string") return null;
      return { status: body.data.status, emailToken: body.data.email_token };
    },
    async disableSubscription(code: string, token: string): Promise<boolean> {
      const response = await fetcher("https://api.paystack.co/subscription/disable", {
        method: "POST", headers, body: JSON.stringify({ code, token }), cache: "no-store", signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return false;
      const body = await response.json().catch(() => null) as { status?: boolean } | null;
      return body?.status === true;
    },
  };
}
