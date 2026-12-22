"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminAuthState = { error?: string };
const credentialsSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });

export async function signInAdmin(_previous: AdminAuthState, formData: FormData): Promise<AdminAuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a valid email address and password." };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Supabase authentication is not configured." };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Sign-in failed. Check your credentials or contact the C21 administrator." };
  redirect("/admin");
}

export async function signOutAdmin(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Could not sign out. Please close this browser session and contact C21 support.");
  }
  redirect("/");
}
