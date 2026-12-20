/**
 * Server mode (BCMS_OUTPUT=server): the built server renders content read at the request.
 *
 *   npm run build:server && npm run test:server
 *
 * A stand-in delivery API answers the four reads live-content.ts makes; the test then asks the
 * built server for a page the CMS gained after the build, an unknown path, and a page after its
 * content changed. Node's own test runner: no dependency.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pages = [
  { slug: "home", title: "Home", blocks: [] },
  { slug: "about", title: "About", blocks: [] },
];
const entries = [{ slug: "site", data: { brandName: "Server Test" }, _meta: { modelSlug: "site" } }];
let seen = [];
const api = createServer((req, res) => {
  const url = new URL(req.url, "http://api.test");
  seen.push({ path: url.pathname, key: req.headers["x-api-key"] ?? null, projectId: url.searchParams.get("projectId") });
  const send = (data) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ data }));
  };
  if (url.pathname.endsWith("/content-entries")) {
    return send({ items: entries, totalPages: 1 });
  }
  if (url.pathname.endsWith("/pages")) return send({ items: pages, totalPages: 1 });
  if (url.pathname.endsWith("/forms")) return send({ items: [], turnstileSiteKey: null });
  if (url.pathname.endsWith("/components")) return send([]);
  res.writeHead(404).end();
});

const apps = [];
/** Start the built server with this environment; resolves to its origin once it answers. */
async function startApp(env) {
  const port = 4300 + Math.floor(Math.random() * 500) + apps.length;
  const app = spawn(process.execPath, [".next/standalone/server.js"], {
    env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: String(port), BETTERCMS_API_URL: `http://127.0.0.1:${api.address().port}`, BETTERCMS_WORKSPACE: "ws-test", BETTERCMS_API_KEY: "", BCMS_CONTENT_FILE: "", ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  apps.push(app);
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(origin);
      return origin;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error("the built server did not start");
}

let origin;
before(async () => {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  origin = await startApp({ BETTERCMS_API_KEY: "bcms_test_key" });
});
after(() => {
  for (const app of apps) app.kill();
  api.close();
});

test("a page the CMS gained after the build answers 200, read at the request", async () => {
  pages.push({ slug: "pricing", title: "Pricing plans", blocks: [] });
  seen = [];
  const res = await fetch(`${origin}/pricing`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Pricing plans/);
  assert.match(html, /Server Test/, "the site global comes from the same request-time read");
  assert.ok(seen.some((r) => r.path === "/api/v1/delivery/ws-test/pages" && r.key === "bcms_test_key"));
});

test("an entry published after the build answers at its route", async () => {
  entries.push({ slug: "fresh-post", data: { title: "A fresh post" }, _meta: { modelSlug: "blog-post" } });
  const res = await fetch(`${origin}/blog/fresh-post`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /A fresh post/);
});

test("a nested page answers by its path", async () => {
  pages.push({ slug: "pricing", path: "fr/pricing", title: "Tarifs", blocks: [] });
  const res = await fetch(`${origin}/fr/pricing`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Tarifs/);
});

test("an unknown path answers the site's 404 page with a 404", async () => {
  const res = await fetch(`${origin}/no-such-page`);
  assert.equal(res.status, 404);
  assert.match(await res.text(), /Page not found/);
});

test("the site's own routes win, and the home page has no second address", async () => {
  const about = await fetch(`${origin}/about`);
  assert.equal(about.status, 200);
  assert.equal((await fetch(`${origin}/home`)).status, 404);
  assert.equal((await fetch(`${origin}/blog/not-a-post`)).status, 404);
});

test("a publish shows on the next request: nothing is kept between requests", async () => {
  pages.find((p) => p.slug === "about").title = "About us, republished";
  const res = await fetch(`${origin}/about`);
  assert.match(await res.text(), /About us, republished/);
});

test("with no key, reads are keyless and name the project", async () => {
  const keyless = await startApp({ BCMS_PROJECT_ID: "proj-1" });
  seen = [];
  assert.equal((await fetch(`${keyless}/pricing`)).status, 200);
  assert.ok(seen.length >= 4);
  assert.ok(seen.every((r) => r.key === null && r.projectId === "proj-1"));
});

test("on BetterCMS hosting it reads the content file each publish rewrites, not the API", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bcms-server-mode-"));
  const file = join(dir, "bcms-content.json");
  const write = async (title) => {
    await writeFile(`${file}.tmp`, JSON.stringify({ collections: {}, pages: [{ slug: "pricing", title, blocks: [] }], forms: [] }));
    await rename(`${file}.tmp`, file);
  };
  await write("Pricing from the file");
  const hosted = await startApp({ BCMS_CONTENT_FILE: file });
  seen = [];
  assert.match(await (await fetch(`${hosted}/pricing`)).text(), /Pricing from the file/);
  await new Promise((r) => setTimeout(r, 20));
  await write("Pricing, published again");
  assert.match(await (await fetch(`${hosted}/pricing`)).text(), /Pricing, published again/);
  assert.equal(seen.length, 0);
});
