import { createSupabaseServerClient } from "@/lib/supabase/server";
import { designSheetPrograms } from "@/lib/content";

export type ProgramRecord = { slug: string; title: string; summary: string; description: string; category: string; availability: string };
export type StoryRecord = { slug: string; title: string; summary: string; body: string; category: string };
export type EventRecord = { slug: string; title: string; description: string; starts_at: string | null; ends_at: string | null; timezone: string; category: string };
export type DonationTier = { id: string; label: string; amount_kobo: number; currency: "NGN"; position: number };

export async function listPrograms(): Promise<ProgramRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return designSheetPrograms;
  const { data, error } = await supabase.from("programs").select("slug,title,summary,description,category,availability").eq("status", "published").order("title");
  if (error) throw new Error("Published programs could not be loaded.");
  return data ?? [];
}

export async function getProgram(slug: string): Promise<ProgramRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("programs").select("slug,title,summary,description,category,availability").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Program could not be loaded.");
  return data;
}

export async function listStories(): Promise<StoryRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("stories").select("slug,title,summary,body").eq("status", "published").order("published_at", { ascending: false });
  if (error) throw new Error("Published stories could not be loaded.");
  return (data ?? []).map((story) => ({ ...story, category: "Community" }));
}

export async function getStory(slug: string): Promise<StoryRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("stories").select("slug,title,summary,body").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Story could not be loaded.");
  return data ? { ...data, category: "Community" } : null;
}

export async function listEvents(): Promise<EventRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("events").select("slug,title,description,starts_at,ends_at,timezone").eq("status", "published").gte("starts_at", new Date().toISOString()).order("starts_at");
  if (error) throw new Error("Published events could not be loaded.");
  return (data ?? []).map((event) => ({ ...event, category: "Community" }));
}

export async function getEvent(slug: string): Promise<EventRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("events").select("slug,title,description,starts_at,ends_at,timezone").eq("slug", slug).eq("status", "published").gte("starts_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Event could not be loaded.");
  return data ? { ...data, category: "Community" } : null;
}

export async function listDonationTiers(): Promise<DonationTier[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("donation_tiers").select("id,label,amount_kobo,currency,position").eq("enabled", true).order("position");
  if (error) throw new Error("Donation amounts could not be loaded.");
  return data ?? [];
}
