import { adminModules, roleCanAccess, type AdminModuleId, type AdminRole } from "./admin-cms";

export type AdminNavItem = { href: string; label: string };
export type AdminNavGroup = { title: string; items: AdminNavItem[] };

const groupDefinitions: { title: string; modules: readonly AdminModuleId[]; sections?: boolean }[] = [
  { title: "Website content", sections: true, modules: ["pages", "page-sections", "programs", "stories", "events", "resources", "site-settings"] },
  { title: "Media and safeguarding", modules: ["media", "consent"] },
  { title: "Supporters", modules: ["donors", "donations", "subscriptions", "donation-tiers", "donation-plans"] },
  { title: "People and enquiries", modules: ["enrollments", "registrations", "volunteers", "volunteer-profiles", "inquiries"] },
  { title: "System", modules: ["email-templates", "email-jobs", "audit"] },
];

const sectionRoles: readonly AdminRole[] = ["owner", "admin", "editor", "reviewer"];

// Role-filtered, grouped admin navigation shared by the sidebar, mobile drawer and dashboard.
// Hiding a link is a convenience only: pages, server actions and RLS enforce access.
export function buildAdminNav(role: string): AdminNavGroup[] {
  const groups: AdminNavGroup[] = [];
  for (const definition of groupDefinitions) {
    const items: AdminNavItem[] = [];
    if (definition.sections && roleCanAccess(role, sectionRoles)) items.push({ href: "/admin/sections", label: "Site sections" });
    for (const id of definition.modules) {
      const entry = adminModules.find((candidate) => candidate.id === id);
      if (entry && roleCanAccess(role, entry.readRoles)) items.push({ href: `/admin/${entry.id}`, label: entry.title });
    }
    if (items.length) groups.push({ title: definition.title, items });
  }
  return groups;
}
