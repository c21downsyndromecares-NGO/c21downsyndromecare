import { z } from "zod";
import type { AdminField, AdminModule } from "./admin-cms";

type ValidationResult = { ok: true; values: Record<string, unknown> } | { ok: false; error: string };

function readField(field: AdminField, formData: FormData): unknown {
  const value = formData.get(field.name);
  if (field.type === "checkbox") return value === "on";
  if (typeof value !== "string") return field.required ? undefined : "";
  if (field.type === "number") {
    if (!value.trim()) return field.required ? Number.NaN : null;
    const number = Number(value);
    return Number.isFinite(number) ? number : Number.NaN;
  }
  if (field.type === "json") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
    } catch { return undefined; }
  }
  if (field.type === "datetime-local") {
    if (!value) return field.required ? undefined : null;
    const parsed = new Date(`${value}:00+01:00`);
    return Number.isNaN(parsed.valueOf()) ? undefined : parsed.toISOString();
  }
  if (field.type === "select" && field.options && !field.options.includes(value)) return undefined;
  const trimmed = value.trim();
  if (!trimmed && ["consent_record_id", "media_asset_id", "provider_plan_code", "image_url"].includes(field.name)) return null;
  return trimmed;
}

// Matches the volunteer_profiles.image_url check constraint and the img-src CSP.
export function isValidVolunteerImageUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= 500
    && /^(https:\/\/[A-Za-z0-9-]+\.supabase\.co\/[^\s<>"']*|\/[A-Za-z0-9._~-][A-Za-z0-9._~/-]*)$/.test(value) && !value.includes("..");
}

export function validateAdminRecord(cmsModule: AdminModule, formData: FormData): ValidationResult {
  if (!cmsModule.fields) return { ok: false, error: "This content type cannot be edited here." };
  const candidate: Record<string, unknown> = {};
  for (const field of cmsModule.fields) candidate[field.name] = readField(field, formData);
  if (cmsModule.fields.some((field) => field.name === "slug")
    && (typeof candidate.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate.slug))) {
    return { ok: false, error: "Use a lowercase URL slug with letters, numbers and hyphens." };
  }

  const schemaShape: Record<string, z.ZodType> = {};
  for (const field of cmsModule.fields) {
    let schema: z.ZodType;
    if (field.type === "checkbox") schema = z.boolean();
    else if (field.type === "number") schema = z.number().int().min(0).nullable();
    else if (field.type === "json") schema = z.record(z.string(), z.unknown());
    else if (field.type === "datetime-local") schema = z.string().datetime().nullable();
    else if (field.type === "select" && field.options) schema = z.enum(field.options as [string, ...string[]]);
    else if (["consent_record_id", "media_asset_id", "provider_plan_code", "image_url"].includes(field.name)) schema = z.string().max(160).nullable();
    else schema = z.string().max(field.name === "body" || field.name === "description" ? 20000 : 500);
    if (field.required && (field.type === "text" || field.type === "email" || field.type === "textarea" || !field.type)) {
      schema = z.string().trim().min(1).max(field.name === "body" || field.name === "description" ? 20000 : 500);
    }
    if (!field.required && field.type !== "checkbox") schema = schema.optional();
    schemaShape[field.name] = schema;
  }

  if (cmsModule.id === "volunteer-profiles") {
    for (const key of ["name", "role"] as const) {
      const text = typeof candidate[key] === "string" ? candidate[key].trim() : "";
      if (text.length < 1 || text.length > 120) return { ok: false, error: `${key === "name" ? "Name" : "Role"} must be between 1 and 120 characters.` };
      candidate[key] = text;
    }
    if (candidate.sort_order == null || Number.isNaN(candidate.sort_order)) {
      if (String(formData.get("sort_order") ?? "").trim() === "") candidate.sort_order = 0;
    }
    if (typeof candidate.sort_order === "number" && !(Number.isInteger(candidate.sort_order) && candidate.sort_order >= 0)) {
      return { ok: false, error: "Display order must be a whole number, 0 or higher." };
    }
    const hasAsset = typeof candidate.media_asset_id === "string" && candidate.media_asset_id.trim() !== "";
    if (!hasAsset && !isValidVolunteerImageUrl(candidate.image_url)) {
      return { ok: false, error: "Upload a photo, or use a https://*.supabase.co image URL or a /path on this site." };
    }
    if (typeof candidate.image_url === "string" && candidate.image_url.trim() !== "" && !isValidVolunteerImageUrl(candidate.image_url)) {
      return { ok: false, error: "Use a https://*.supabase.co image URL or a /path on this site." };
    }
    if (candidate.published === true && candidate.consent_confirmed !== true) {
      return { ok: false, error: "Confirm documented consent before publishing a volunteer's name and photo." };
    }
  }

  const parsed = z.object(schemaShape).safeParse(candidate);
  if (!parsed.success) return { ok: false, error: "Check required fields and use valid values." };
  const values = { ...parsed.data } as Record<string, unknown>;
  if (cmsModule.id === "volunteer-profiles") {
    // Blank strings would fail the image_url check or collide on the unique external_id.
    for (const key of ["image_url", "external_id", "media_asset_id"]) {
      if (typeof values[key] === "string" && values[key].trim() === "") values[key] = null;
    }
    if (values.consent_confirmed !== true) values.published = false;
  }
  if (cmsModule.id === "donation-tiers" || cmsModule.id === "donation-plans") {
    const amount = values.amount_ngn;
    if (typeof amount !== "number" || amount < 100 || amount > 100_000_000) {
      return { ok: false, error: "Donation amounts must be between NGN 100 and NGN 100,000,000." };
    }
    values.amount_kobo = amount * 100;
    delete values.amount_ngn;
  }
  if (cmsModule.id === "donation-plans" && values.enabled === true
    && (typeof values.provider_plan_code !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(values.provider_plan_code))) {
    return { ok: false, error: "Add a valid Paystack plan code before enabling this plan." };
  }
  if (cmsModule.id === "site-settings" && typeof values.setting_key === "string"
    && !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(values.setting_key)) {
    return { ok: false, error: "Use a short lowercase key with letters, numbers, underscores or hyphens." };
  }
  return { ok: true, values };
}

const databaseMessages: Record<string, string> = {
  volunteer_profiles_has_image: "Add a photo before saving: upload one or enter a valid image URL.",
  volunteer_profiles_image_url_check: "The photo URL is not valid. Use a https://*.supabase.co image URL or a /path on this site.",
  volunteer_profiles_publish_requires_consent: "Confirm documented consent before showing this volunteer in the public carousel.",
  volunteer_profiles_external_id_key: "A volunteer with this import ID already exists.",
  volunteer_profiles_name_check: "Name must be between 1 and 120 characters.",
  volunteer_profiles_role_check: "Role must be between 1 and 120 characters.",
  volunteer_profiles_sort_order_check: "Display order must be 0 or higher.",
};

// Turns a Postgres/PostgREST error into plain English without exposing SQL details.
export function describeDatabaseError(error: { message?: string; details?: string | null; code?: string } | null | undefined): string {
  const text = `${error?.message ?? ""} ${error?.details ?? ""}`;
  for (const [name, message] of Object.entries(databaseMessages)) if (text.includes(name)) return message;
  if (error?.code === "42501" || /row-level security/i.test(text)) return "Your role is not allowed to save this record.";
  if (error?.code === "23505") return "A record with these details already exists.";
  return "The record was not saved. Check the entry and your role, then try again.";
}
