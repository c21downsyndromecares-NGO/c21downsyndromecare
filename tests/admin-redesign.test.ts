import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { areaForPath, buildAdminNav } from "../app/lib/admin-nav";
import { addItem, moveItem, removeItem, updateItem } from "../app/lib/repeater";
import { sectionSchemas } from "../app/lib/cms-sections";
import { FaqRows, FooterColumnRows, GalleryRows, LinkRows } from "../app/admin/RepeaterFields";

const noop = () => undefined;

test("admin navigation has four editor areas plus a separate system area", () => {
  const groups = buildAdminNav("owner");
  assert.deepEqual(groups.map((group) => group.title), ["Edit Website Pages & Stories", "Photos & Media", "Volunteers & Enquiries", "Donations & Charity Settings", "Site Health & Security"]);
  const content = groups[0];
  for (const label of ["Home", "About", "Programmes", "Stories", "Events", "Resources", "Volunteer", "Contact", "FAQ", "Donate", "Privacy policy", "Global header & footer"]) {
    assert.ok(content.items.some((item) => item.label === label), label);
  }
  assert.equal(areaForPath("/admin/sections"), "content");
  assert.equal(areaForPath("/admin/volunteer-profiles"), "people");
  assert.equal(areaForPath("/admin/consent"), "media");
  assert.equal(areaForPath("/admin/email-templates"), "giving");
});

test("repeater helpers keep the stored payload shape and respect limits", () => {
  const links = [{ label: "A", href: "/a" }, { label: "B", href: "/b" }];
  assert.deepEqual(moveItem(links, 0, 1).map((l) => l.label), ["B", "A"]);
  assert.deepEqual(moveItem(links, 0, -1), links);
  assert.deepEqual(removeItem(links, 0), [links[1]]);
  assert.deepEqual(updateItem(links, 1, { label: "C" })[1], { label: "C", href: "/b" });
  assert.equal(addItem(links, { label: "", href: "" }, 2).length, 2);
  const faq = addItem([], { question: "Q", answer: "A" }, 30);
  assert.equal(sectionSchemas.faq.safeParse({ heading: "", items: faq }).success, true);
  assert.equal(sectionSchemas.header_nav.safeParse({ links: updateItem(links, 0, { href: "javascript:alert(1)" }), ctaLabel: "", ctaHref: "" }).success, false);
});

test("structured editors never render raw JSON", () => {
  const html = [
    renderToStaticMarkup(createElement(LinkRows, { idPrefix: "n", title: "Menu links", links: [{ label: "Home", href: "/" }], onChange: noop, canEdit: true, max: 8 })),
    renderToStaticMarkup(createElement(FaqRows, { idPrefix: "f", items: [{ question: "Why?", answer: "Because." }], onChange: noop, canEdit: true, max: 30 })),
    renderToStaticMarkup(createElement(FooterColumnRows, { idPrefix: "c", columns: [{ heading: "Help", links: [{ label: "FAQ", href: "/faq" }] }], onChange: noop, canEdit: true, max: 4 })),
    renderToStaticMarkup(createElement(GalleryRows, { idPrefix: "g", items: [], assets: [], onChange: noop, canEdit: true, max: 12 })),
  ].join("");
  assert.doesNotMatch(html, /\[\{|\{&quot;|\(JSON\)|"label":/);
  for (const text of ["Label", "Destination page or web address", "Move up", "Remove", "+ Add link", "Question", "Answer", "+ Add question", "Column heading", "+ Add column"]) assert.ok(html.includes(text), text);
});

test("admin dashboard banner renders nothing without alerts and only offers incident action when incidents exist", async () => {
  const { AdminAlertBanner } = await import("../app/admin/AdminLive");
  assert.equal(renderToStaticMarkup(createElement(AdminAlertBanner, { incidentCount: 0 })), "");
  const html = renderToStaticMarkup(createElement(AdminAlertBanner, { incidentCount: 2 }));
  assert.match(html, /2 unresolved codebase incidents/);
  assert.match(html, /View Incidents/);
  assert.doesNotMatch(html, /Inspect Health/);
});

test("admin dashboard groups tools into cards and moves heavy tools to their own pages", async () => {
  const { AdminDashboard } = await import("../app/admin/AdminDashboard");
  const analytics = { configured: true, hostname: "x", range: "7d" as const, totals: { pageviews: 326, visits: 194, avgVisitDurationSeconds: 0, bounceRate: 0 }, series: [], topPages: [], referrers: [], devices: [], topCountries: [], vitals: { lcpMs: null, inpMs: null, cls: null } };
  const areas = buildAdminNav("owner").filter((group) => group.id !== "system");
  const html = renderToStaticMarkup(createElement(AdminDashboard, { areas, newsletterActive: 142, analytics, incidentCount: 0 }));
  for (const text of ["What would you like to do?", "142 active subscribers", "326 pageviews · 194 visits · 7d", "0 unresolved", "Two-step Security", "Edit Website Pages &amp; Stories"]) assert.ok(html.includes(text), text);
  for (const href of ["/admin/newsletter", "/admin/health", "/admin/analytics", "/admin/incidents", "/admin/security"]) assert.ok(html.includes(`href="${href}"`), href);
  assert.doesNotMatch(html, /Export Excel|role="alert"|Auto-refresh/);
  const editor = renderToStaticMarkup(createElement(AdminDashboard, { areas, newsletterActive: null, analytics, incidentCount: 0 }));
  assert.doesNotMatch(editor, /\/admin\/newsletter/);
});
