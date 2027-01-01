import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { GET } from "../app/api/media/[id]/route";

test("media delivery checks publication for every request and never permits shared caching", async () => {
  const id = "20000000-0000-4000-8000-000000000001";
  let published = true;
  let downloads = 0;
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url ?? "");
    if (request.url?.startsWith("/rest/v1/rpc/get_published_media_variants")) {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(published ? [{
        id, storage_path: "u/main.webp", mime_type: "image/webp", width: 960, height: 480,
        derivatives: [{ path: "u/main.webp.480.webp", width: 480, height: 240, byte_size: 4 }],
      }] : []));
    } else if (request.url?.includes("/storage/v1/object/c21-media/u/main.webp.480.webp")) {
      downloads++;
      response.setHeader("Content-Type", "image/webp");
      response.end("test");
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not start test server");
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-test-key";
  try {
    const request = () => new Request(`http://localhost/api/media/${id}?width=480`);
    const params = () => ({ params: Promise.resolve({ id }) });
    const response = await GET(request(), params());
    assert.equal(response.status, 200, requests.join(", "));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(await response.text(), "test");
    assert.equal(downloads, 1);
    published = false;
    const withdrawn = await GET(request(), params());
    assert.equal(withdrawn.status, 404);
    assert.equal(withdrawn.headers.get("cache-control"), "private, no-store");
    assert.equal(downloads, 1);
  } finally {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousKey;
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
