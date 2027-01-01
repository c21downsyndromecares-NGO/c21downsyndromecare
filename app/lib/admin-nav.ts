import { adminModules, roleCanAccess, type AdminModuleId, type AdminRole } from "./admin-cms";
import { globalRoute, publicRoutes } from "./cms-sections";

export type AdminNavItem = { href: string; label: string; hint?: string };
export type AdminAreaId = "content" | "media" | "people" | "giving" | "system";
export type AdminNavGroup = { id: AdminAreaId; title: string; description: string; href: string; items: AdminNavItem[]; records: AdminNavItem[] };

// Plain-English names for every editable page; the route stays the identifier.
export const pageLabels: Record<string, string> = {
  "/": "Home", "/about": "About", "/programs": "Programmes", "/donate": "Donate", "/stories": "Stories", "/events": "Events",
  "/resources": "Resources", "/get-involved": "Get involved", "/volunteer": "Volunteer", "/partner": "Partner with us", "/contact": "Contact",
  "/faq": "FAQ", "/privacy": "Privacy policy", "/terms": "Terms & conditions", "/accessibility": "Accessibility", "/safeguarding": "Safeguarding policy",
  [globalRoute]: "Global header & footer",
};

export const pageHref = (route: string) => `/admin/sections?route=${encodeURIComponent(route)}`;

const areaDefinitions: { id: AdminAreaId; title: string; description: string; pages?: boolean; modules: readonly AdminModuleId[]; extra?: AdminNavItem[] }[] = [
  { id: "content", title: "Edit Website Pages & Stories", description: "Change the words and pictures on every page, and add events, programmes, stories and resources.", pages: true, modules: ["programs", "stories", "events", "resources"] },
  { id: "media", title: "Photos & Media", description: "Upload photos, describe them for visitors who use screen readers and record permission to show them.", modules: ["media", "consent"] },
  { id: "people", title: "Volunteers & Enquiries", description: "Volunteer photos, applications, sign-ups, event registrations and messages from visitors.", modules: ["volunteer-profiles", "volunteers", "enrollments", "registrations", "inquiries"] },
  { id: "giving", title: "Donations & Charity Settings", description: "Donations, donors, giving options, contact details and the emails people receive.", modules: ["donations", "donors", "donation-plans", "donation-tiers", "subscriptions", "site-settings"], extra: [{ href: "/admin/email-templates", label: "Email templates" }] },
  { id: "system", title: "Site Health & Security", description: "Email delivery, activity history and account security. Most editors will not need this.", modules: ["email-jobs", "audit"] },
];

const sectionRoles: readonly AdminRole[] = ["owner", "admin", "editor", "reviewer"];

const moduleItems = (role: string, ids: readonly AdminModuleId[]): AdminNavItem[] => ids.flatMap((id) => {
  const entry = adminModules.find((candidate) => candidate.id === id);
  return entry && roleCanAccess(role, entry.readRoles) ? [{ href: `/admin/${entry.id}`, label: entry.title }] : [];
});

// Role-filtered areas shared by the sidebar, mobile drawer and dashboard. The four editor-facing areas come first and
// "system" last. Hiding a link is a convenience only: pages, server actions and RLS enforce access.
export function buildAdminNav(role: string): AdminNavGroup[] {
  const groups: AdminNavGroup[] = [];
  for (const area of areaDefinitions) {
    const pages: AdminNavItem[] = area.pages && roleCanAccess(role, sectionRoles)
      ? [...publicRoutes, globalRoute].map((route) => ({ href: pageHref(route), label: pageLabels[route] ?? route })) : [];
    const records = [...moduleItems(role, area.modules), ...(area.extra && roleCanAccess(role, sectionRoles) ? area.extra : [])];
    if (pages.length || records.length) groups.push({ id: area.id, title: area.title, description: area.description, href: `/admin/area/${area.id}`, items: pages, records });
  }
  return groups;
}

export type AdminQuickTask = { href: string; label: string; hint: string };

// Everyday jobs shown at the top of the dashboard. Only tasks the role can open are returned.
export function buildQuickTasks(role: string): AdminQuickTask[] {
  const allowed = new Set(buildAdminNav(role).flatMap((group) => [...group.items, ...group.records].map((item) => item.href)));
  const tasks: AdminQuickTask[] = [
    { href: pageHref("/"), label: "Edit the Home page", hint: "Headline, welcome text and buttons" },
    { href: "/admin/events?create=1", label: "Add an event", hint: "Date, place and description" },
    { href: "/admin/media", label: "Upload a photo", hint: "Add a picture to the photo library" },
    { href: "/admin/donation-tiers", label: "Change donation options", hint: "Suggested gift amounts" },
    { href: pageHref("/contact"), label: "Update contact details", hint: "Phone, email and address text" },
    { href: "/admin/stories?create=1", label: "Add a story", hint: "Share news once consent is recorded" },
  ];
  return tasks.filter((task) => allowed.has(task.href.split("?create")[0]));
}

// Which area a path belongs to, for highlighting the active tab.
export function areaForPath(pathname: string): AdminAreaId | null {
  if (pathname.startsWith("/admin/sections") || pathname.startsWith("/admin/area/content")) return "content";
  if (pathname.startsWith("/admin/email-templates")) return "giving";
  const match = /^\/admin\/(?:area\/)?([a-z-]+)/.exec(pathname);
  if (!match) return null;
  const id = match[1];
  const area = areaDefinitions.find((definition) => definition.id === id || definition.modules.includes(id as AdminModuleId));
  return area?.id ?? null;
}
