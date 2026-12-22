import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cancelSubscription, createPaystackSubscriptionClient, type CancelActor, type CancelDeps,
} from "../app/lib/subscription-cancellation";

const donor: CancelActor = { kind: "donor", userId: "u1", email: "Donor@Example.org", emailVerified: true };

// In-memory stand-in for the database RPC plus Paystack, mirroring finalize_subscription_cancellation semantics.
function harness(status = "active", providerStatus = "active") {
  const state = { status, providerStatus, disableCalls: 0, fetchCalls: 0, emailJobs: new Set<string>(), audits: 0, failFinalize: false, failDisable: false };
  const deps: CancelDeps = {
    loadSubscription: async (id) => id === "s1" ? { id: "s1", code: "SUB_1", status: state.status, donorEmail: "donor@example.org" } : null,
    fetchProviderSubscription: async () => { state.fetchCalls += 1; return { status: state.providerStatus, emailToken: "tok" }; },
    disableProviderSubscription: async () => { state.disableCalls += 1; if (state.failDisable) return false; state.providerStatus = "cancelled"; return true; },
    finalize: async (id) => {
      if (state.failFinalize) return null;
      const changed = !["cancelled", "completed"].includes(state.status);
      state.status = "cancelled";
      const before = state.emailJobs.size;
      state.emailJobs.add(`subscription_cancellation:${id}`);
      const jobEnqueued = state.emailJobs.size > before;
      if (changed || jobEnqueued) state.audits += 1;
      return { changed, jobEnqueued };
    },
  };
  return { state, deps };
}

test("a donor cancels their own subscription once; repeats are no-ops", async () => {
  const { state, deps } = harness();
  const first = await cancelSubscription(deps, donor, "s1");
  assert.deepEqual(first, { ok: true, alreadyCancelled: false, emailQueued: true });
  const second = await cancelSubscription(deps, donor, "s1");
  assert.deepEqual(second, { ok: true, alreadyCancelled: true, emailQueued: false });
  assert.equal(state.disableCalls, 1);
  assert.equal(state.emailJobs.size, 1);
  assert.equal(state.audits, 1);
  assert.equal(state.status, "cancelled");
});

test("retry after a recording failure does not disable twice and still enqueues one email", async () => {
  const { state, deps } = harness();
  state.failFinalize = true;
  assert.equal((await cancelSubscription(deps, donor, "s1")).ok, false);
  state.failFinalize = false;
  const retry = await cancelSubscription(deps, donor, "s1");
  assert.deepEqual(retry, { ok: true, alreadyCancelled: false, emailQueued: true });
  assert.equal(state.disableCalls, 1);
  assert.equal(state.emailJobs.size, 1);
});

test("cross-donor, unverified-email and non-finance admin callers cannot cancel", async () => {
  const actors: CancelActor[] = [
    { kind: "donor", userId: "u2", email: "other@example.org", emailVerified: true },
    { kind: "donor", userId: "u1", email: "donor@example.org", emailVerified: false },
    { kind: "donor", userId: "u3", email: null, emailVerified: true },
    { kind: "admin", userId: "u4", role: "editor" },
  ];
  for (const actor of actors) {
    const { state, deps } = harness();
    const result = await cancelSubscription(deps, actor, "s1");
    assert.deepEqual(result, { ok: false, status: 404, error: "Subscription not found." });
    assert.equal(state.disableCalls + state.fetchCalls, 0);
    assert.equal(state.status, "active");
  }
});

test("finance admins can cancel; a provider failure leaves the subscription active", async () => {
  const { state, deps } = harness();
  state.failDisable = true;
  const failed = await cancelSubscription(deps, { kind: "admin", userId: "a1", role: "finance" }, "s1");
  assert.equal(failed.ok, false);
  assert.equal(state.status, "active");
  state.failDisable = false;
  assert.equal((await cancelSubscription(deps, { kind: "admin", userId: "a1", role: "owner" }, "s1")).ok, true);
});

test("Paystack client posts code and token to /subscription/disable with server-side auth", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const body = init?.method === "POST" ? { status: true } : { status: true, data: { status: "active", email_token: "tok_1" } };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  const client = createPaystackSubscriptionClient("sk_test_secret", fetcher);
  assert.deepEqual(await client.fetchSubscription("SUB 1"), { status: "active", emailToken: "tok_1" });
  assert.equal(await client.disableSubscription("SUB 1", "tok_1"), true);
  assert.equal(calls[0].url, "https://api.paystack.co/subscription/SUB%201");
  assert.equal(calls[1].url, "https://api.paystack.co/subscription/disable");
  assert.equal(calls[1].init?.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { code: "SUB 1", token: "tok_1" });
  assert.equal((calls[1].init?.headers as Record<string, string>).Authorization, "Bearer sk_test_secret");
});
