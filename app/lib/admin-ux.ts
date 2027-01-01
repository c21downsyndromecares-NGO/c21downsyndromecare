import { globalRoute } from "./cms-sections";

// Turns a title into the lowercase, hyphenated web address the server accepts (letters, numbers, single hyphens).
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export type SectionStatus = "live" | "unpublished-changes" | "draft-only" | "original";

export type SectionStatusInfo = { status: SectionStatus; label: string; hint: string };

// `published` is the live copy (null when never published); `saved` is the stored draft (null when nothing was saved).
export function sectionStatus(input: { published: unknown | null; saved: unknown | null; editing: unknown }): SectionStatusInfo {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (input.published != null) {
    return same(input.published, input.editing)
      ? { status: "live", label: "Live on website", hint: "Visitors see exactly what is shown here." }
      : { status: "unpublished-changes", label: "Unpublished changes", hint: "Visitors still see the older live version until you press Publish." };
  }
  if (input.saved != null) return { status: "draft-only", label: "Unpublished changes", hint: "This has not been published yet, so visitors cannot see it." };
  return { status: "original", label: "Original website text", hint: "Visitors see the text that came with the website. Save a draft to change it." };
}

// The public page an editable route appears on (the shared header and footer appear on every page).
export const publicPathForRoute = (route: string) => (route === globalRoute ? "/" : route);

export const sectionMessages = {
  saved: "Saved as draft — click Publish when you’re ready for visitors to see it.",
  published: "Published! Your changes are now live on the website.",
  discarded: "Your unsaved changes were discarded.",
} as const;

export function formatUpdated(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return null;
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(date);
}

// One plain-English sentence per record type: what changes here affects on the public website.
export const moduleEffects: Record<string, string> = {
  programs: "Programmes you publish here appear on the Programmes page.",
  stories: "Published stories appear on the Stories page. Only publish a story once the family has agreed.",
  events: "Published events appear on the Events page, where visitors can register.",
  resources: "Published resources appear on the Resources page.",
  media: "Photos you upload here can be chosen for any page once consent is recorded.",
  consent: "Consent records decide which photos and stories may be shown publicly.",
  "volunteer-profiles": "These people appear in the volunteer carousel on the website.",
  volunteers: "People who applied to volunteer. Nothing here is shown publicly.",
  enrollments: "Programme sign-ups from families. Nothing here is shown publicly.",
  registrations: "People who registered for events. Nothing here is shown publicly.",
  inquiries: "Messages sent through the contact form. Nothing here is shown publicly.",
  donations: "A record of gifts received. Nothing here is shown publicly.",
  donors: "People who have given. Nothing here is shown publicly.",
  "donation-plans": "Regular giving options shown on the Donate page.",
  "donation-tiers": "Suggested gift amounts shown on the Donate page.",
  subscriptions: "Monthly supporters. Nothing here is shown publicly.",
  "site-settings": "Contact details and other website-wide information shown to visitors.",
  "email-jobs": "Emails waiting to be sent or that could not be sent.",
  audit: "A private history of who changed what.",
};
