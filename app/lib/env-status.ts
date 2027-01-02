// Pure environment status for the admin banner. Secret values are never returned; only non-secret settings expose a value.
export type EnvItem = { name: string; configured: boolean; value?: string; note?: string };
export type EnvGroup = { id: "required" | "flow" | "optional"; title: string; description: string; items: EnvItem[] };

const set = (env: Record<string, string | undefined>, name: string) => Boolean(env[name]?.trim());

export function envStatusGroups(env: Record<string, string | undefined>): EnvGroup[] {
  const item = (name: string, extra: Partial<EnvItem> = {}): EnvItem => ({ name, configured: set(env, name), ...extra });
  const siteUrl = set(env, "NEXT_PUBLIC_SITE_URL");
  return [
    {
      id: "required", title: "Required to start a payment", description: "Checkout cannot begin while any of these is missing.",
      items: [
        item("NEXT_PUBLIC_SUPABASE_URL"), item("SUPABASE_SERVICE_ROLE_KEY"), item("PAYSTACK_SECRET_KEY"),
        item("NEXT_PUBLIC_TURNSTILE_SITE_KEY"), item("TURNSTILE_SECRET_KEY"),
      ],
    },
    {
      id: "flow", title: "Required for the full donation flow", description: "Payments can start without these, but callbacks, renewals or receipts will not work properly.",
      items: [
        item("NEXT_PUBLIC_SITE_URL", { note: siteUrl ? undefined : "not set: falling back to a platform or testing URL" }),
        item("NEXT_PUBLIC_SUPABASE_ANON_KEY"), item("RESEND_API_KEY"),
      ],
    },
    {
      id: "optional", title: "Optional settings", description: "Safe defaults apply when unset.",
      items: [
        item("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY", { note: set(env, "NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY") ? undefined : "not set: hosted checkout is used instead of the popup" }),
        item("CONTACT_TO_EMAIL", { value: env.CONTACT_TO_EMAIL?.trim() || "contact@c21downsyndromecare.org (default)" }),
        item("RESEND_FROM_CONTACT", { value: env.RESEND_FROM_CONTACT?.trim() || "contact@c21downsyndromecare.org (default)" }),
        item("RESEND_FROM_INFO", { value: env.RESEND_FROM_INFO?.trim() || "info@c21downsyndromecare.org (default)" }),
        item("RESEND_FROM_NEWSLETTER", { value: env.RESEND_FROM_NEWSLETTER?.trim() || "newsletter@c21downsyndromecare.org (default)" }),
        item("RESEND_FROM_DONATIONS", { value: env.RESEND_FROM_DONATIONS?.trim() || "donations@c21downsyndromecare.org (default)" }),
        item("C21_RECEIPT_FROM", { value: env.C21_RECEIPT_FROM?.trim() || "info@c21downsyndromecare.org (default)" }),
        item("PAYSTACK_SUPPORTED_CURRENCIES", { value: env.PAYSTACK_SUPPORTED_CURRENCIES?.trim() || "NGN,USD (default)" }),
        item("PAYSTACK_ENABLED_CHANNELS", { value: env.PAYSTACK_ENABLED_CHANNELS?.trim() || "card (default)" }),
        item("PAYSTACK_RESTRICT_CHANNELS", { value: env.PAYSTACK_RESTRICT_CHANNELS?.trim() || "false (default: Paystack chooses channels)" }),
        item("PAYSTACK_RECURRING_ENABLED", { value: env.PAYSTACK_RECURRING_ENABLED?.trim() || "false (default: monthly giving hidden)" }),
        item("TURNSTILE_ALLOWED_HOSTNAMES", { value: env.TURNSTILE_ALLOWED_HOSTNAMES?.trim() || "site hostname only (default)" }),
      ],
    },
  ];
}

export const requiredEnvMissing = (groups: EnvGroup[]) => groups.filter((group) => group.id === "required").flatMap((group) => group.items).filter((entry) => !entry.configured).map((entry) => entry.name);
