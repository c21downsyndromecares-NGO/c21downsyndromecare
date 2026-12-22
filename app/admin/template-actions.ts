"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import { getAdminModule, roleCanAccess } from "@/lib/admin-cms";
import { isEmailTemplateKey, validateEmailTemplate } from "@/lib/email-templates";

export type TemplateActionState = { error?: string; success?: string };

async function templateWriter() {
  const writeRoles = getAdminModule("email-templates")?.writeRoles ?? [];
  const session = await getAdminSession();
  return session && roleCanAccess(session.role, writeRoles) ? session : null;
}

export async function saveEmailTemplate(_previous: TemplateActionState, formData: FormData): Promise<TemplateActionState> {
  const session = await templateWriter();
  if (!session) return { error: "Only owners and administrators can edit email templates." };
  const key = formData.get("template_key");
  if (!isEmailTemplateKey(key)) return { error: "Choose a valid template." };
  const checked = validateEmailTemplate(key, formData.get("subject"), formData.get("body"));
  if (!checked.ok) return { error: checked.error };
  const { error } = await session.supabase.from("email_templates").upsert({
    template_key: key, subject: checked.subject, body: checked.body, enabled: formData.get("enabled") === "on",
    updated_by: session.user.id,
  }, { onConflict: "template_key" });
  if (error) return { error: "The template was not saved. Confirm the migration is applied and your role permits this change." };
  revalidatePath("/admin/email-templates");
  return { success: "Template saved. The change was recorded in the audit log." };
}

export async function resetEmailTemplate(_previous: TemplateActionState, formData: FormData): Promise<TemplateActionState> {
  const session = await templateWriter();
  if (!session) return { error: "Only owners and administrators can edit email templates." };
  const key = formData.get("template_key");
  if (!isEmailTemplateKey(key)) return { error: "Choose a valid template." };
  const { error } = await session.supabase.from("email_templates").delete().eq("template_key", key);
  if (error) return { error: "The template could not be reset." };
  revalidatePath("/admin/email-templates");
  return { success: "Custom template removed; the built-in wording is in use." };
}
