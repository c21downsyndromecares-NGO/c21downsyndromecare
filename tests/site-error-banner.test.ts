import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ERROR_DURATION_MS, emptySiteErrorState, normalizeSiteError, remainingMs, siteErrorReducer, type SiteErrorInput, type SiteErrorState } from "../app/lib/site-error";
import { describeInvalidControl, describeSubmitFailure, emailLooksValid, validateDonationInput } from "../app/lib/form-feedback";
import { networkMessage } from "../app/lib/action-result";

let id = 0;
const show = (state: SiteErrorState, input: Partial<SiteErrorInput> & { title?: string } = {}) => {
  const error = normalizeSiteError({ title: "Title", message: "Message", ...input }, ++id)!;
  return siteErrorReducer(state, { type: "show", error });
};

test("banner defaults to 8000ms, clamps durations and rejects empty copy", () => {
  assert.equal(normalizeSiteError({ title: "A", message: "B" }, 1)!.durationMs, DEFAULT_ERROR_DURATION_MS);
  assert.equal(DEFAULT_ERROR_DURATION_MS, 8000);
  assert.equal(normalizeSiteError({ title: "A", message: "B", durationMs: 1 }, 1)!.durationMs, 2000);
  assert.equal(normalizeSiteError({ title: "A", message: "B", durationMs: 9e9 }, 1)!.durationMs, 60_000);
  assert.equal(normalizeSiteError({ title: " ", message: "B" }, 1), null);
  assert.equal(normalizeSiteError({ title: "A", message: "" }, 1), null);
});

test("banner queue shows one error at a time and advances on dismiss", () => {
  let state = show(emptySiteErrorState, { title: "First" });
  state = show(state, { title: "Second" });
  state = show(state, { title: "Third" });
  assert.equal(state.current!.title, "First");
  assert.deepEqual(state.queue.map((e) => e.title), ["Second", "Third"]);
  state = siteErrorReducer(state, { type: "dismiss" });
  assert.equal(state.current!.title, "Second");
  state = siteErrorReducer(state, { type: "dismiss" });
  state = siteErrorReducer(state, { type: "dismiss" });
  assert.equal(state.current, null);
  assert.equal(siteErrorReducer(state, { type: "dismiss" }), state);
});

test("a stale timer cannot dismiss a newer error, and the queue is capped", () => {
  let state = show(emptySiteErrorState, { title: "Old" });
  const oldId = state.current!.id;
  state = show(state, { title: "Other", key: "k" });
  state = show(state, { title: "Old", key: undefined });
  assert.notEqual(state.current!.id, oldId, "same error restarts its countdown with a new id");
  assert.equal(siteErrorReducer(state, { type: "dismiss", id: oldId }), state);
  for (let i = 0; i < 6; i++) state = show(state, { title: `E${i}` });
  assert.equal(state.queue.length, 3);
});

test("errors with the same key replace each other instead of queueing", () => {
  let state = show(emptySiteErrorState, { title: "Email required", key: "donate-form" });
  state = show(state, { title: "Amount needed", key: "donate-form" });
  assert.equal(state.current!.title, "Amount needed");
  assert.equal(state.queue.length, 0);
});

test("countdown pauses on hover and resumes with the time left", () => {
  assert.equal(remainingMs(8000, 1000, 4000), 5000);
  assert.equal(remainingMs(5000, null, 99999), 5000);
  assert.equal(remainingMs(1000, 0, 5000), 0);
});

test("donate submit without an email explains what to fix and targets the email field", () => {
  const issue = validateDonationInput({ amountValid: true, amountMessage: "", email: "  ", turnstileToken: "t" })!;
  assert.equal(issue.fieldId, "donor-email");
  assert.equal(issue.title, "Email required");
  assert.match(issue.message, /enter an email address so we can send your donation receipt/i);
  assert.ok(issue.actionHint);
});

test("donate validation runs amount, email, then spam check in page order", () => {
  assert.equal(validateDonationInput({ amountValid: false, amountMessage: "The minimum gift is ₦100.", email: "", turnstileToken: "" })!.fieldId, "custom-amount");
  assert.equal(validateDonationInput({ amountValid: true, amountMessage: "", email: "nope", turnstileToken: "" })!.title, "Check your email address");
  assert.equal(validateDonationInput({ amountValid: true, amountMessage: "", email: "a@b.org", turnstileToken: "" })!.fieldId, "turnstile-field");
  assert.equal(validateDonationInput({ amountValid: true, amountMessage: "", email: "a@b.org", turnstileToken: "" , turnstileAvailable: false })!.actionHint.includes("Reload"), true);
  assert.equal(validateDonationInput({ amountValid: true, amountMessage: "", email: "a@b.org", turnstileToken: "tok" }), null);
  assert.equal(emailLooksValid("a@b.org"), true);
  assert.equal(emailLooksValid("a@b"), false);
});

test("generic form feedback names the field and the fix, and classifies failures", () => {
  assert.deepEqual(describeInvalidControl({ label: "Your name *", type: "text", valueMissing: true, typeMismatch: false }).title, "Your name required");
  assert.match(describeInvalidControl({ label: "Email", type: "email", valueMissing: false, typeMismatch: true }).message, /name@example\.com/);
  assert.equal(describeInvalidControl({ label: "I agree", type: "checkbox", valueMissing: true, typeMismatch: false }).title, "Please confirm to continue");
  assert.equal(describeSubmitFailure(networkMessage).title, "You appear to be offline");
  assert.equal(describeSubmitFailure("Spam protection check failed.").title, "Spam check needs attention");
  assert.equal(describeSubmitFailure("Boom").title, "We couldn’t complete that");
});
