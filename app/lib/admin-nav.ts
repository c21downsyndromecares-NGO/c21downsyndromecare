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
  { id: "content", title: "Pages & Content", description: "Edit the words and pictures on every page, plus programmes, stories, events and resources.", pages: true, modules: ["programs", "stories", "events", "resources"] },
  { id: "media", title: "Media & Consent", description: "Upload images, add descriptions for screen readers and record publication consent.", modules: ["media", "consent"] },
  { id: "people", title: "People & Enquiries", description: "Volunteer carousel, applications, enrolments, event registrations and enquiries.", modules: ["volunteer-profiles", "volunteers", "enrollments", "registrations", "inquiries"] },
  { id: "giving", title: "Donations & Settings", description: "Donations, donors, giving plans, site settings and email templates.", modules: ["donations", "donors", "donation-plans", "donation-tiers", "subscriptions", "site-settings"], extra: [{ href: "/admin/email-templates", label: "Email templates" }] },
  { id: "system", title: "System / Diagnostics", description: "Technical information for administrators. Editors do not need this.", modules: ["email-jobs", "audit"] },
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
