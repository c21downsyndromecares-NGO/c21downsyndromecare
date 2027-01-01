export type AdminRole = "owner" | "admin" | "editor" | "reviewer" | "finance" | "safeguarding";
export type AdminModuleId =
  | "pages" | "page-sections" | "programs" | "stories" | "events" | "resources" | "site-settings"
  | "media" | "donation-tiers" | "donation-plans" | "enrollments" | "registrations" | "volunteers"
  | "volunteer-profiles" | "inquiries" | "donors" | "donations" | "subscriptions" | "consent" | "email-jobs" | "email-templates" | "audit";

export type AdminField = {
  name: string;
  label: string;
  type?: "text" | "email" | "textarea" | "number" | "datetime-local" | "checkbox" | "select" | "json" | "media";
  required?: boolean;
  options?: readonly string[];
  help?: string;
};

export type AdminModule = {
  id: AdminModuleId;
  title: string;
  table: string;
  columns: readonly string[];
  displayColumns: readonly string[];
  readRoles: readonly AdminRole[];
  writeRoles?: readonly AdminRole[];
  canArchive?: boolean;
  canDelete?: boolean;
  orderColumn?: string;
  searchColumn?: string;
  fields?: readonly AdminField[];
  workflowStatuses?: readonly string[];
};

const contentRoles: readonly AdminRole[] = ["owner", "admin", "editor"];
const reviewRoles: readonly AdminRole[] = ["owner", "admin", "editor", "reviewer"];
const financeRoles: readonly AdminRole[] = ["owner", "admin", "finance"];
const safeguardingRoles: readonly AdminRole[] = ["owner", "admin", "safeguarding"];

export const adminModules: readonly AdminModule[] = [
  { id: "pages", title: "Pages", table: "cms_pages", columns: ["id", "slug", "title", "description", "status"], displayColumns: ["title", "slug", "status"], readRoles: contentRoles, writeRoles: contentRoles, canArchive: true, searchColumn: "title", fields: [
    { name: "slug", label: "Web link (URL)", required: true }, { name: "title", label: "Page title", required: true },
    { name: "description", label: "Description", type: "textarea" }, { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "archived"], required: true },
  ] },
  { id: "page-sections", title: "Page sections", table: "cms_sections", columns: ["id", "page_id", "position", "section_type", "heading", "body", "media_asset_id"], displayColumns: ["page_id", "position", "section_type", "heading"], readRoles: contentRoles, writeRoles: contentRoles, searchColumn: "heading", fields: [
    { name: "page_id", label: "Page record ID", required: true }, { name: "position", label: "Position", type: "number", required: true },
    { name: "section_type", label: "Section type", required: true }, { name: "heading", label: "Heading" },
    { name: "body", label: "Section text", type: "textarea", required: true }, { name: "media_asset_id", label: "Optional media asset ID" },
  ] },
  { id: "programs", title: "Programmes", table: "programs", columns: ["id", "slug", "title", "summary", "description", "category", "availability", "featured", "status"], displayColumns: ["title", "category", "availability", "featured", "status"], readRoles: contentRoles, writeRoles: contentRoles, canArchive: true, searchColumn: "title", fields: [
    { name: "slug", label: "Web link (URL)", required: true }, { name: "title", label: "Programme title", required: true },
    { name: "summary", label: "Summary", type: "textarea", required: true }, { name: "description", label: "Description", type: "textarea" },
    { name: "category", label: "Category", required: true }, { name: "availability", label: "Availability", type: "select", options: ["open", "limited", "closed", "enquiries_open"], required: true },
    { name: "featured", label: "Feature on homepage", type: "checkbox" },
    { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "archived"], required: true },
  ] },
  { id: "stories", title: "Stories", table: "stories", columns: ["id", "slug", "title", "summary", "body", "consent_record_id", "featured", "status"], displayColumns: ["title", "status", "featured"], readRoles: ["owner", "admin", "editor", "safeguarding"], writeRoles: ["owner", "admin", "editor", "safeguarding"], canArchive: true, searchColumn: "title", fields: [
    { name: "slug", label: "Web link (URL)", required: true }, { name: "title", label: "Story title", required: true },
    { name: "summary", label: "Summary", type: "textarea" }, { name: "body", label: "Story body", type: "textarea", required: true },
    { name: "consent_record_id", label: "Publication consent record ID", help: "Required before publishing identifiable or consent-controlled stories." },
    { name: "featured", label: "Feature on homepage", type: "checkbox" },
    { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "archived"], required: true },
  ] },
  { id: "events", title: "Events", table: "events", columns: ["id", "slug", "title", "description", "starts_at", "ends_at", "capacity", "featured", "status"], displayColumns: ["title", "starts_at", "featured", "status"], readRoles: contentRoles, writeRoles: contentRoles, canArchive: true, searchColumn: "title", fields: [
    { name: "slug", label: "Web link (URL)", required: true }, { name: "title", label: "Event title", required: true },
    { name: "description", label: "Description", type: "textarea" }, { name: "starts_at", label: "Start time (Africa/Lagos)", type: "datetime-local", required: true },
    { name: "ends_at", label: "End time (Africa/Lagos)", type: "datetime-local" }, { name: "capacity", label: "Capacity", type: "number", help: "Leave blank for no published capacity limit." },
    { name: "featured", label: "Feature on homepage", type: "checkbox" }, { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "cancelled", "archived"], required: true },
  ] },
  { id: "resources", title: "Resources", table: "resources", columns: ["id", "slug", "title", "summary", "body", "featured", "status"], displayColumns: ["title", "slug", "featured", "status"], readRoles: contentRoles, writeRoles: contentRoles, canArchive: true, searchColumn: "title", fields: [
    { name: "slug", label: "Web link (URL)", required: true }, { name: "title", label: "Resource title", required: true },
    { name: "summary", label: "Summary", type: "textarea" }, { name: "body", label: "Resource content", type: "textarea", required: true },
    { name: "featured", label: "Feature on homepage", type: "checkbox" },
    { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "archived"], required: true },
  ] },
  { id: "site-settings", title: "Site settings", table: "site_settings", columns: ["id", "setting_key", "value", "status"], displayColumns: ["setting_key", "status"], readRoles: contentRoles, writeRoles: contentRoles, canArchive: true, searchColumn: "setting_key", fields: [
    { name: "setting_key", label: "Setting key", required: true, help: "Use keys such as homepage or site_config. To set the public contact address, publish site_config with {\"contactEmail\":\"contact@c21downsyndromecare.org\"}; only reviewed settings are shown publicly." },
    { name: "value", label: "Setting values", type: "json", required: true },
    { name: "status", label: "Status", type: "select", options: ["draft", "review", "published", "archived"], required: true },
  ] },
  { id: "media", title: "Media library", table: "media_assets", columns: ["id", "storage_path", "alt_text", "caption", "mime_type", "decorative", "published", "consent_record_id", "archived_at", "created_at"], displayColumns: ["storage_path", "alt_text", "mime_type", "published"], readRoles: contentRoles, writeRoles: contentRoles },
  { id: "donation-tiers", title: "Donation tiers", table: "donation_tiers", columns: ["id", "label", "amount_kobo", "currency", "position", "enabled"], displayColumns: ["label", "amount_kobo", "currency", "enabled"], readRoles: financeRoles, writeRoles: financeRoles, canArchive: true, searchColumn: "label", fields: [
    { name: "label", label: "Tier label", required: true }, { name: "amount_ngn", label: "Amount (NGN)", type: "number", required: true },
    { name: "position", label: "Display order", type: "number", required: true }, { name: "enabled", label: "Published for donors", type: "checkbox" },
  ] },
  { id: "donation-plans", title: "Monthly giving plans", table: "donation_plans", columns: ["id", "name", "amount_kobo", "currency", "interval", "provider_plan_code", "enabled"], displayColumns: ["name", "amount_kobo", "currency", "interval", "enabled"], readRoles: financeRoles, writeRoles: financeRoles, canArchive: true, searchColumn: "name", fields: [
    { name: "name", label: "Plan name", required: true }, { name: "amount_ngn", label: "Amount per billing period (NGN)", type: "number", required: true },
    { name: "interval", label: "Billing interval", type: "select", options: ["monthly", "annually"], required: true },
    { name: "provider_plan_code", label: "Paystack plan code", help: "Create in the Chromosome 21 Down Syndrome Care Foundation Paystack environment; keep monthly enabled until test-mode verification is complete." },
    { name: "enabled", label: "Make available to donors", type: "checkbox" },
  ] },
  { id: "enrollments", title: "Enrolments", table: "program_enrollments", columns: ["id", "program_id", "full_name", "email", "notes", "status", "created_at"], displayColumns: ["full_name", "email", "status", "created_at"], readRoles: reviewRoles, workflowStatuses: ["pending", "reviewing", "contacted", "accepted", "waitlisted", "declined", "withdrawn"] },
  { id: "registrations", title: "Event registrations", table: "event_registrations", columns: ["id", "event_id", "full_name", "email", "status", "created_at"], displayColumns: ["full_name", "email", "status", "created_at"], readRoles: reviewRoles, workflowStatuses: ["pending", "confirmed", "cancelled", "waitlisted"] },
  { id: "volunteers", title: "Volunteer applications", table: "volunteer_applications", columns: ["id", "full_name", "email", "message", "status", "created_at"], displayColumns: ["full_name", "email", "status", "created_at"], readRoles: reviewRoles, workflowStatuses: ["pending", "reviewing", "contacted", "accepted", "declined", "withdrawn"] },
  { id: "volunteer-profiles", title: "Volunteer carousel", table: "volunteer_profiles", columns: ["id", "name", "role", "image_url", "media_asset_id", "sort_order", "consent_confirmed", "published"], displayColumns: ["name", "role", "sort_order", "published"], readRoles: reviewRoles, writeRoles: contentRoles, canDelete: true, orderColumn: "sort_order", searchColumn: "name", fields: [
    { name: "name", label: "Volunteer name", required: true }, { name: "role", label: "Role", required: true },
    { name: "media_asset_id", label: "Photo (upload from this device)", type: "media", help: "Choose a photo and click Save. With documented consent ticked, consent is recorded and the photo is published with the volunteer in the same step." },
    { name: "image_url", label: "Or photo URL", help: "Optional when a photo is uploaded. Use a https://*.supabase.co storage URL or a /path on this site." },
    { name: "sort_order", label: "Display order", type: "number", required: true, help: "Lower numbers appear first. Use the Up/Down buttons to reorder." },
    { name: "consent_confirmed", label: "Documented consent to publish this person's name and photo is on file", type: "checkbox" },
    { name: "published", label: "Show in the public carousel", type: "checkbox" },
  ] },
  { id: "inquiries", title: "Inquiries", table: "inquiries", columns: ["id", "name", "email", "message", "category", "status", "created_at"], displayColumns: ["name", "email", "category", "status", "created_at"], readRoles: reviewRoles, workflowStatuses: ["new", "reviewing", "replied", "closed"] },
  { id: "donors", title: "Donors", table: "donors", columns: ["id", "email", "full_name", "created_at"], displayColumns: ["full_name", "email", "created_at"], readRoles: financeRoles },
  { id: "donations", title: "Donations", table: "donations", columns: ["id", "reference", "frequency", "amount_kobo", "currency", "channel", "status", "public_anonymous", "paid_at", "reconciled_at", "created_at", "donors(email,full_name)"], displayColumns: ["reference", "frequency", "amount_kobo", "currency", "channel", "status", "donors.full_name", "donors.email", "public_anonymous", "reconciled_at"], readRoles: financeRoles, searchColumn: "reference" },
  { id: "subscriptions", title: "Monthly subscriptions", table: "donor_subscriptions", columns: ["id", "provider_subscription_code", "status", "next_payment_at", "cancelled_at", "public_anonymous", "created_at", "donors(email,full_name)", "donation_plans(amount_kobo,currency)"], displayColumns: ["provider_subscription_code", "status", "donation_plans.amount_kobo", "donation_plans.currency", "donors.full_name", "donors.email", "public_anonymous", "next_payment_at", "cancelled_at"], readRoles: financeRoles, searchColumn: "provider_subscription_code" },
  { id: "consent", title: "Consent records", table: "consent_records", columns: ["id", "subject_type", "subject_id", "consent_type", "email", "granted", "guardian_confirmed", "recorded_at", "withdrawn_at"], displayColumns: ["subject_type", "consent_type", "granted", "guardian_confirmed", "recorded_at", "withdrawn_at"], readRoles: safeguardingRoles },
  { id: "email-jobs", title: "Email jobs", table: "email_jobs", columns: ["id", "entity_type", "entity_id", "donation_id", "job_type", "recipient", "status", "attempts", "max_attempts", "last_error", "created_at"], displayColumns: ["entity_type", "job_type", "recipient", "status", "attempts", "created_at"], readRoles: ["owner", "admin", "finance"] },
  { id: "email-templates", title: "Email templates", table: "email_templates", columns: ["id", "template_key", "subject", "body", "enabled", "updated_at"], displayColumns: ["template_key", "enabled"], readRoles: ["owner", "admin", "editor", "finance"], writeRoles: ["owner", "admin"] },
  { id: "audit", title: "Audit log", table: "audit_logs", columns: ["id", "actor_id", "action", "table_name", "record_id", "created_at"], displayColumns: ["action", "table_name", "record_id", "actor_id", "created_at"], readRoles: ["owner", "admin"] },
];

export const mediaManageRoles: readonly AdminRole[] = contentRoles;

export function getAdminModule(id: string): AdminModule | undefined {
  return adminModules.find((module) => module.id === id);
}

export function roleCanAccess(role: string, roles: readonly AdminRole[]): boolean {
  return roles.includes(role as AdminRole);
}
