"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { cancelSubscriptionForCurrentUser } from "@/lib/subscription-cancellation.server";

export type SubscriptionActionState = { error?: string; success?: string };

export async function cancelSubscriptionAdmin(_previous: SubscriptionActionState, formData: FormData): Promise<SubscriptionActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Select a valid subscription." };
  const result = await cancelSubscriptionForCurrentUser(id.data);
  revalidatePath("/admin/subscriptions");
  if (!result.ok) return { error: result.error };
  return { success: result.alreadyCancelled ? "This subscription was already cancelled." : "Subscription cancelled." };
}
