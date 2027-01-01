import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../app/llms.txt/route";

test("llms.txt serves structured Markdown with links on the configured site", async () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.org";
  try {
    const response = GET();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
    const text = await response.text();
    assert.match(text, /^# Chromosome 21 Down Syndrome Care Foundation\n/);
    assert.equal((text.match(/^# /gm) ?? []).length, 1);
    assert.match(text, /^> .+Lagos, Nigeria.+\+234 803 9518 058.+\[contact page\]\(https:\/\/example\.org\/contact\)/m);
    assert.match(text, /^## .+/m);
    const links = [...text.matchAll(/^- \[([^\]]+)\]\((https:\/\/example\.org\/[^)]*)\): .+$/gm)];
    const paths = links.map(([, , url]) => new URL(url).pathname);
    for (const path of ["/", "/about", "/projects", "/articles", "/volunteer", "/donate", "/faq", "/contact", "/search"]) {
      assert.ok(paths.includes(path), `Missing link to ${path}`);
    }
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});
