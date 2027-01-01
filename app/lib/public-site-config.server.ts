import "server-only";
import { getPublishedSetting } from "@/lib/public-content";
import { resolveContactRecipient } from "@/lib/email-routing";

export async function getSiteConfig() {
  let settings: unknown = null;
  try { settings = await getPublishedSetting("site_config"); }
  catch { console.error("[site-config] Published contact setting unavailable; using the configured default."); }
  return { contactEmail: resolveContactRecipient(process.env, settings) };
}
