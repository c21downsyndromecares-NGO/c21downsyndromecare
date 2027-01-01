import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSearchIndex, matchesSearchFilter, onlyPublished, searchIndex, type SearchEntry } from "../app/lib/search";

test("donate and its support keywords lead directly to the donation page", () => {
  const index = buildSearchIndex();
  for (const query of ["donate", "support", "give", "fundraise", "contribution"]) {
    assert.equal(searchIndex(index, query)[0]?.href, "/donate", query);
  }
});

test("core routes and excerpts remain searchable without CMS content", () => {
  const index = buildSearchIndex();
  for (const [query, href] of [["about", "/about"], ["volunteer", "/volunteer"], ["projects", "/programs"], ["articles", "/stories"], ["faq", "/faq"], ["contact", "/contact"]]) {
    const result = searchIndex(index, query).find((item) => item.href === href);
    assert.ok(result?.excerpt, query);
  }
});

test("FAQ synonyms link directly to the FAQ page", () => {
  for (const query of ["faq", "faqs", "questions", "help", "answers"]) {
    assert.ok(searchIndex(buildSearchIndex(), query).some((item) => item.href === "/faq"), query);
  }
});

test("core routes appear in Pages as well as their specific categories", () => {
  const index = buildSearchIndex([{ title: "Individual answer", description: "faq", href: "/faq", category: "FAQ" }]);
  for (const [query, href] of [["faq", "/faq"], ["faqs", "/faq"], ["questions", "/faq"], ["donate", "/donate"], ["volunteer", "/volunteer"], ["projects", "/programs"], ["articles", "/stories"], ["contact", "/contact"], ["about", "/about"]]) {
    const result = searchIndex(index, query).find((item) => item.href === href && item.isCorePage);
    assert.ok(result && matchesSearchFilter(result, "all") && matchesSearchFilter(result, "pages"), query);
  }
  const faq = searchIndex(index, "faq");
  assert.equal(faq.filter((item) => matchesSearchFilter(item, "pages")).length, 1);
  assert.equal(faq.filter((item) => matchesSearchFilter(item, "faqs")).length, 2);
});

test("search matches published route paths as well as headings and body", () => {
  const index = buildSearchIndex([{ title: "A resource", heading: "Heading needle", description: "Summary text", href: "/resources/unique-slug", category: "Page" }]);
  for (const query of ["unique-slug", "heading needle", "summary text"]) {
    assert.ok(searchIndex(index, query).some((item) => item.href === "/resources/unique-slug"), query);
  }
});

test("published content ranks by title, heading, then body and excludes admin routes", () => {
  const records = onlyPublished([
    { status: "draft", title: "Hidden draft", href: "/hidden", description: "secret phrase", category: "Page" as const },
    { status: "published", title: "Live page", href: "/live", description: "secret phrase", category: "Page" as const },
    { status: "published", title: "Admin secret", href: "/admin/private", description: "secret phrase", category: "Page" as const },
  ]);
  const entries: SearchEntry[] = [...records,
    { title: "Needle", description: "A title match", href: "/title", category: "Page" },
    { title: "Heading match", heading: "Needle", description: "A heading", href: "/heading", category: "Page" },
    { title: "Body match", description: "A needle in text", href: "/body", category: "Page" },
  ];
  const index = buildSearchIndex(entries);
  assert.deepEqual(searchIndex(index, "secret phrase").map((item) => item.href), ["/live"]);
  assert.deepEqual(searchIndex(index, "needle").map((item) => item.href), ["/title", "/heading", "/body"]);
});
