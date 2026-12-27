import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type CodebaseErrorInput = {
  route?: string;
  message?: string;
  digest?: string;
  source?: "client" | "server";
  stack?: string;
  alertTo?: string;
};

export async function reportAppError(input: CodebaseErrorInput): Promise<void> {
  await reportCodebaseError({ ...input, alertTo: "c21downsyndromecares@gmail.com" });
}

function normalize(value: string | undefined, fallback: string, limit: number): string {
  return (value?.trim() || fallback).slice(0, limit);
}

export async function reportCodebaseError(input: CodebaseErrorInput): Promise<void> {
  const digest = normalize(input.digest, "", 128);
  const message = normalize(input.message, digest || "Unknown codebase error", 2000);
  if (message.includes("NEXT_NOT_FOUND") || message.includes("NEXT_REDIRECT")) return;
  if (digest === "NEXT_NOT_FOUND" || digest === "NEXT_REDIRECT") return;

  const route = normalize(input.route, "unknown", 500);
  const now = new Date();
  const windowStart = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const service = createSupabaseAdminClient();
  if (!service) return;

  const { data: existing } = await service
    .from("codebase_error_incidents")
    .select("id,occurrence_count,last_seen_at")
    .is("resolved_at", null)
    .eq("route", route)
    .eq("message", message)
    .gte("last_seen_at", windowStart)
    .order("last_seen_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    await service.from("codebase_error_incidents").update({
      occurrence_count: existing.occurrence_count + 1,
      last_seen_at: now.toISOString(),
      digest: digest || null,
      source: input.source ?? "client",
      stack: normalize(input.stack, "", 10000) || null,
    }).eq("id", existing.id);
    return;
  }

  const { data: incident, error } = await service.from("codebase_error_incidents").insert({
    route,
    message,
    digest: digest || null,
    source: input.source ?? "client",
    stack: normalize(input.stack, "", 10000) || null,
    occurrence_count: 1,
    first_seen_at: now.toISOString(),
    last_seen_at: now.toISOString(),
  }).select("id").single();

  if (error || !incident) return;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "C21 Alert <info@c21downsyndromecare.org>",
      to: [input.alertTo?.trim() || process.env.ERROR_ALERT_TO?.trim() || "c21downsyndromecares@gmail.com"],
      subject: `C21 codebase error: ${message.slice(0, 80)}`,
      text: `A codebase error was reported.\n\nRoute: ${route}\nSource: ${input.source ?? "client"}\nDigest: ${digest || "none"}\n\n${message}\n\nIncident ID: ${incident.id}`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}
