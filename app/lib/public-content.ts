import type { SectionMedia } from "@/components/SectionView";
import { extractMediaIds, parseSectionContent, sectionTypes, type SectionContent, type SectionType } from "@/lib/cms-sections";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProgramRecord = { slug: string; title: string; summary: string; description: string; category: string; availability: string; featured: boolean };
export type StoryRecord = { slug: string; title: string; summary: string; body: string; category: string; featured: boolean };
export type EventRecord = { slug: string; title: string; description: string; starts_at: string | null; ends_at: string | null; timezone: string; category: string; featured: boolean };
export type ResourceRecord = { slug: string; title: string; summary: string; body: string };
export type VolunteerProfile = { id: string; name: string; role: string; image_url: string };
export type FaqRecord = { id: string; question: string; answer: string };
export type DonationTier = { id: string; label: string; amount_kobo: number; currency: string; position: number };
export type DonationPlan = { id: string; name: string; amount_kobo: number; currency: string; interval: "monthly" | "annually" };
export type PublishedPage = {
  slug: string;
  title: string;
  description: string;
  sections: { heading: string | null; body: string; section_type: string; media: { url: string; alt: string; decorative: boolean; caption: string } | null }[];
};

export async function listPrograms(): Promise<ProgramRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("programs").select("slug,title,summary,description,category,availability,featured").eq("status", "published").order("title");
  if (error) throw new Error("Published programs could not be loaded.");
  return data ?? [];
}

export async function getProgram(slug: string): Promise<ProgramRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("programs").select("slug,title,summary,description,category,availability,featured").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Program could not be loaded.");
  return data;
}

export async function listResources(): Promise<ResourceRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("resources").select("slug,title,summary,body").eq("status", "published").order("title");
  if (error) throw new Error("Published resources could not be loaded.");
  return data ?? [];
}

export async function listVolunteerProfiles(): Promise<VolunteerProfile[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("volunteer_profiles").select("id,name,role,image_url,media_asset_id")
    .eq("published", true).eq("consent_confirmed", true).order("sort_order").order("created_at");
  if (error || !data) return [];
  const assetIds = [...new Set(data.map((row) => row.media_asset_id).filter((id): id is string => Boolean(id)))];
  const signed = new Map<string, string>();
  if (assetIds.length) {
    const { data: assets } = await supabase.rpc("get_published_media", { p_media_ids: assetIds });
    for (const asset of assets ?? []) {
      const { data: url } = await supabase.storage.from("c21-media").createSignedUrl(asset.storage_path, 86400);
      if (url?.signedUrl) signed.set(asset.id, url.signedUrl);
    }
  }
  // An uploaded photo appears only once its media asset is published with consent; otherwise an explicit photo URL is used, if any.
  return data.flatMap((row) => {
    const image = (row.media_asset_id && signed.get(row.media_asset_id)) || row.image_url;
    return image ? [{ id: row.id, name: row.name, role: row.role, image_url: image }] : [];
  });
}

export async function getResource(slug: string): Promise<ResourceRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("resources").select("slug,title,summary,body").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Resource could not be loaded.");
  return data;
}

export async function getPublishedPage(slug: string): Promise<PublishedPage | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("cms_pages")
    .select("id,slug,title,description")
    .eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Published page could not be loaded.");
  if (!data) return null;
  const { data: sections, error: sectionError } = await supabase.from("cms_sections")
    .select("heading,body,section_type,position,media_asset_id").eq("page_id", data.id).order("position");
  if (sectionError) throw new Error("Published page sections could not be loaded.");
  const mediaIds = [...new Set((sections ?? []).map((section) => section.media_asset_id).filter((id): id is string => Boolean(id)))];
  const media = new Map<string, { url: string; alt: string; decorative: boolean; caption: string }>();
  if (mediaIds.length) {
    const { data: assets, error: mediaError } = await supabase.rpc("get_published_media", { p_media_ids: mediaIds });
    if (mediaError) throw new Error("Published page media could not be loaded.");
    for (const asset of assets ?? []) {
      const { data: signed, error: signedError } = await supabase.storage.from("c21-media").createSignedUrl(asset.storage_path, 86400);
      if (signedError || !signed?.signedUrl) throw new Error("A published page image could not be served.");
      media.set(asset.id, { url: signed.signedUrl, alt: asset.alt_text, decorative: asset.decorative, caption: asset.caption });
    }
  }
  return {
    slug: data.slug,
    title: data.title,
    description: data.description,
    sections: (sections ?? []).map((section) => ({ ...section, media: section.media_asset_id ? media.get(section.media_asset_id) ?? null : null })),
  };
}

export async function getPublishedSetting(key: string): Promise<unknown | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("site_settings").select("value").eq("setting_key", key).eq("status", "published").maybeSingle();
  if (error) throw new Error("Published site settings could not be loaded.");
  return data?.value ?? null;
}

export async function listStories(): Promise<StoryRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("stories").select("slug,title,summary,body,featured").eq("status", "published").order("featured", { ascending: false }).order("published_at", { ascending: false });
  if (error) throw new Error("Published stories could not be loaded.");
  return (data ?? []).map((story) => ({ ...story, category: "Community" }));
}

export async function listFeaturedStories(): Promise<StoryRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("stories").select("slug,title,summary,body,featured")
    .eq("status", "published").eq("featured", true).order("published_at", { ascending: false }).limit(3);
  if (error) throw new Error("Featured stories could not be loaded.");
  return (data ?? []).map((story) => ({ ...story, category: "Community" }));
}

export async function getStory(slug: string): Promise<StoryRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("stories").select("slug,title,summary,body,featured").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error) throw new Error("Story could not be loaded.");
  return data ? { ...data, category: "Community" } : null;
}

export async function listEvents(): Promise<EventRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("events").select("slug,title,description,starts_at,ends_at,timezone,featured").eq("status", "published").gte("starts_at", new Date().toISOString()).order("starts_at");
  if (error) throw new Error("Published events could not be loaded.");
  return (data ?? []).map((event) => ({ ...event, category: "Community" }));
}

export async function listFeaturedEvents(): Promise<EventRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("events").select("slug,title,description,starts_at,ends_at,timezone,featured")
    .eq("status", "published").eq("featured", true).gte("starts_at", new Date().toISOString()).order("starts_at").limit(3);
  if (error) throw new Error("Featured events could not be loaded.");
  return (data ?? []).map((event) => ({ ...event, category: "Community" }));
}

export async function getEvent(slug: string): Promise<EventRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("events").select("slug,title,description,starts_at,ends_at,timezone,featured").eq("slug", slug).eq("status", "published").gte("starts_at", new Date().toISOString()).maybeSingle();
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

export async function listMonthlyPlans(): Promise<DonationPlan[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("donation_plans").select("id,name,amount_kobo,currency,interval")
    .eq("enabled", true).eq("interval", "monthly").order("amount_kobo");
  if (error) throw new Error("Monthly giving plans could not be loaded.");
  return (data ?? []).map((plan) => ({ ...plan, interval: "monthly" }));
}

export type PublishedSection = { key: string; type: SectionType; content: SectionContent; media: Record<string, SectionMedia> };

// Returns validated published sections for a route plus the global header/footer. Invalid or unavailable content
// is skipped so built-in defaults render instead; unconsented images never resolve through get_published_media.
export async function getPublishedSections(route: string): Promise<PublishedSection[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("cms_published_sections")
    .select("section_key,section_type,content,position").in("route", [route, "*"]).order("position");
  if (error || !data) return [];
  const sections: PublishedSection[] = [];
  for (const row of data) {
    const type = row.section_type as SectionType;
    if (!sectionTypes.includes(type)) continue;
    const parsed = parseSectionContent(type, row.content);
    if (parsed.usedFallback) continue;
    sections.push({ key: row.section_key, type, content: parsed.content, media: {} });
  }
  const ids = [...new Set(sections.flatMap((section) => extractMediaIds(section.content)))];
  if (ids.length) {
    const { data: assets } = await supabase.rpc("get_published_media", { p_media_ids: ids });
    const resolved = new Map<string, SectionMedia>();
    for (const asset of assets ?? []) {
      const { data: signed } = await supabase.storage.from("c21-media").createSignedUrl(asset.storage_path, 86400);
      if (signed?.signedUrl) resolved.set(asset.id, { url: signed.signedUrl, alt: asset.alt_text, decorative: asset.decorative, caption: asset.caption });
    }
    for (const section of sections) {
      for (const id of extractMediaIds(section.content)) { const media = resolved.get(id); if (media) section.media[id] = media; }
    }
  }
  return sections;
}

// Published hero overrides for page templates; empty fields keep the built-in copy.
export async function getHeroOverride(route: string): Promise<{ title: string; description: string }> {
  const hero = (await getPublishedSections(route)).find((section) => section.key === "hero" && section.type === "hero")?.content as { title?: string; description?: string } | undefined;
  return { title: hero?.title ?? "", description: hero?.description ?? "" };
}

type StagedFaqRow = {
  external_id: string;
  payload: { question?: unknown; answer?: unknown } | null;
};

export async function listFaqs(): Promise<FaqRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("content_import_entries" as never)
    .select("external_id,payload")
    .eq("content_type", "faq")
    .eq("source_status", "published")
    .order("external_id");
  if (error) throw new Error("Published FAQs could not be loaded.");
  const rows = (data ?? []) as StagedFaqRow[];
  return rows
    .map((row) => {
      const payload = row.payload ?? {};
      const question = typeof payload.question === "string" ? payload.question.trim() : "";
      const answer = typeof payload.answer === "string" ? payload.answer.replace(/\s+/g, " ").trim() : "";
      return question && answer ? { id: row.external_id, question, answer } : null;
    })
    .filter((item): item is FaqRecord => item !== null);
}
