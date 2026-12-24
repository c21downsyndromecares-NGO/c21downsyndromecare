// Minimal Paystack REST client. The fetch implementation is injectable so flows can be unit tested.
export class PaystackError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export type PaystackTransaction = {
  status?: string;
  reference?: string;
  amount?: number;
  // Amount the merchant initialised; `amount` is higher when Paystack fees are passed to the donor.
  requested_amount?: number;
  fees?: number;
  currency?: string;
  channel?: string;
  customer?: { email?: string };
  plan?: { plan_code?: string } | null;
  plan_object?: { plan_code?: string } | null;
  subscription?: { subscription_code?: string } | null;
  subscription_code?: string;
};

export type PaystackClient = ReturnType<typeof createPaystackClient>;

export function createPaystackClient(secret: string, fetchImpl: typeof fetch = fetch) {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetchImpl(`https://api.paystack.co${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    let body: { status?: boolean; data?: T; message?: string } | null = null;
    try { body = await response.json(); } catch { body = null; }
    if (!response.ok || body?.status !== true || body.data === undefined) throw new PaystackError(body?.message ?? `Paystack request failed (${response.status}).`, response.status);
    return body.data;
  }
  return {
    initialize: (payload: Record<string, unknown>) =>
      call<{ authorization_url: string; access_code: string; reference: string }>("/transaction/initialize", { method: "POST", body: JSON.stringify(payload) }),
    createPlan: (payload: { name: string; amount: number; interval: "monthly"; currency: string }) =>
      call<{ plan_code: string }>("/plan", { method: "POST", body: JSON.stringify(payload) }),
    verify: (reference: string) => call<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`),
    manageLink: (subscriptionCode: string) => call<string>(`/subscription/${encodeURIComponent(subscriptionCode)}/manage/link`),
  };
}
