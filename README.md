# BetterCMS Marketing Starter (Next.js)

The **Next.js** starter for the BetterCMS *Marketing Starter* template: a polished marketing
site rendered entirely from a BetterCMS project.

- **Home / About / Contact** — CMS pages rendered from their block tree with `<BcmsBlocks>`.
  The Contact page carries a real **form block**, so submissions land in your project's inbox.
- **Blog** and **Case Studies** — content collections, listed and rendered from the Delivery API.

Create a site from this template in the BetterCMS dashboard (pick *Marketing Starter* →
*Next.js*) and it's deployed and wired automatically. Or run it locally below.

## The slug contract

This site reads these slugs from the CMS — they match the template's seeded content. Keep them in
sync if you rename models/pages (and mirror changes in `bettercms-starter-astro`):

| Kind  | Slugs |
|-------|-------|
| Pages | `home`, `about`, `contact` |
| Models| `blog-post`, `case-study`, `author` |

## Run locally

```bash
cp .env.example .env.local        # set BETTERCMS_WORKSPACE + BETTERCMS_API_KEY (content:read)
npm install
npm run fetch-content             # writes bcms-content.json (pages, forms, entries)
npm run dev                       # http://localhost:3000
```

This is a **static** site (`output: "export"`): every page, entry, and the contact form render
from `bcms-content.json`. Regenerate it with `npm run fetch-content` after editing content. On
BetterCMS hosting the deploy Action generates `bcms-content.json` for you before each build, then
serves the static `out/`.

## Server mode (opt in)

Set `BCMS_OUTPUT=server` to build a standalone Node server (`output: "standalone"`) that renders
every page on request, reading the published content at that moment, so a publish — or a page
created after the last build — shows on the next request with no build:

- **Any CMS page by its path.** `app/[...path]/page.server.tsx` draws every page the site's own
  routes don't (`/pricing`, `/fr/pricing`) with `<BcmsBlocks>`; an unknown path answers the 404
  page. Files ending `.server.tsx` are built only in server mode and `.static.tsx` only in the
  static export (`pageExtensions` in `next.config.mjs`).
- **Where content comes from** (`lib/live-content.ts`): on BetterCMS hosting, the content file the
  platform rewrites on every publish (`BCMS_CONTENT_FILE`); anywhere else, the delivery API with
  `BETTERCMS_API_KEY` (or keyless, with `BCMS_PROJECT_ID`). Every route awaits `loadContent()`
  first; the getters in `lib/content.ts` then read what it loaded.
- **On BetterCMS hosting:** set the build command to `npm run build:server` and the site's render
  mode to *server app*.

```bash
npm run build:server && npm run test:server   # builds the server and checks it against a stand-in API
```

## Integration test

`test/chain.integration.test.ts` provisions its own model/entries via the Management API,
publishes, fetches through the live Delivery API, asserts reference hydration at `depth=1`, then
tears everything down.

```bash
BETTERCMS_API_URL=https://api.bettercms.ai \
BETTERCMS_WORKSPACE=<slug> \
BETTERCMS_MGMT_KEY=bcms_xxx \
npm run test:integration
```
