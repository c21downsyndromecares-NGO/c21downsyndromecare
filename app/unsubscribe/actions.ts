"use server";

import { redirect } from "next/navigation";
import { isUnsubscribeToken } from "@/lib/newsletter";
import { setSubscriptionByToken } from "@/lib/newsletter-service.server";

export async function resubscribe(formData: FormData) {
  const token = formData.get("token");
  const consent = formData.get("consent") === "on";
  if (!isUnsubscribeToken(token)) redirect("/unsubscribe");
  const ok = consent && await setSubscriptionByToken(token, "subscribed");
  redirect(`/unsubscribe?token=${encodeURIComponent(token)}&state=${ok ? "resubscribed" : "failed"}`);
}
