import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const testUrl = process.env.C21_RLS_TEST_URL;
const anonKey = process.env.C21_RLS_TEST_ANON_KEY;
const userEmail = process.env.C21_RLS_TEST_USER_EMAIL;
const userPassword = process.env.C21_RLS_TEST_USER_PASSWORD;
const configured = Boolean(testUrl && anonKey && userEmail && userPassword);

test("unauthorised authenticated users cannot read private C21 records or invoke service-only RPCs", {
  skip: !configured && "Set dedicated non-production C21_RLS_TEST_* values to run live RLS checks.",
}, async () => {
  const client = createClient(testUrl!, anonKey!, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email: userEmail!, password: userPassword! });
  assert.equal(signInError, null, "The dedicated low-privilege RLS test account must be able to sign in.");

  for (const table of ["admin_roles", "program_enrollments", "event_registrations", "donors", "donations", "donation_ledger", "consent_records", "webhook_events", "email_jobs"]) {
    const { data, error } = await client.from(table).select("id").limit(1);
    assert.equal(error, null, `${table} should be protected by authenticated RLS rather than a broad database error.`);
    assert.deepEqual(data, [], `${table} must not expose records to a user without an assigned C21 role.`);
  }

  const { data: formId, error: formError } = await client.rpc("record_public_form", {
    p_kind: "inquiry",
    p_name: "RLS test",
    p_email: "rls-test@example.invalid",
    p_message: "This call must be denied before any row is written.",
    p_program_slug: null,
    p_event_slug: null,
  });
  assert.ok(formError, "Public users must not call the service-role-only form RPC.");
  assert.equal(formId, null);
  await client.auth.signOut();
});
