import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { connection } from "next/server";
import { cache as perRequest } from "react";
import type { getPage as readPage, readComponents } from "@bettercms-ai/next";
import type { DeliveryForm } from "@bettercms-ai/sdk";
import type { Image } from "./cms";
import { loadSnapshot } from "./live-content";

/**
 * The site's content, in the deploy Action's snapshot shape (`bcms-content.json`: `collections`
 * keyed by model slug, depth-1 hydrated, plus pages, forms and components).
 *
 * Static export (the default): read from the build snapshot. Absent file → empty (e.g. before
 * `npm run fetch-content` locally).
 * Server mode (`BCMS_OUTPUT=server`): read at the request (lib/live-content.ts), once per request:
 * every route awaits `loadContent()` first, then the getters below read what it loaded. A publish,
 * or a page created after the build, shows on the next request with no build.
 */
export type SnapshotEntry<T> = { slug: string; data: T };
export type SnapshotPage = NonNullable<ReturnType<typeof readPage>> & {
  /** The page's folders and slug (`fr/pricing`; `pricing` at the root). Absent from an older API. */
  path?: string;
};
export interface Snapshot {
  collections?: Record<string, SnapshotEntry<unknown>[]>;
  pages?: SnapshotPage[];
  forms?: DeliveryForm[];
  /** Definitions behind `component` blocks. Absent ⇒ every placed section renders as null. */
  components?: ReturnType<typeof readComponents>;
  turnstileSiteKey?: string | null;
}

/** Baked in at build (next.config.mjs): the server's own environment never says which build it runs. */
const serverMode = process.env.BCMS_SERVER_MODE === "1";

let fileSnapshot: Snapshot | null = null;
const requestContent = perRequest((): { snapshot?: Snapshot; loading?: Promise<Snapshot> } => ({}));

/** Server mode: read this request's content (and render on request, never at build). A no-op in a static export. */
export async function loadContent(): Promise<void> {
  if (!serverMode) return;
  await connection();
  const cell = requestContent();
  cell.loading ??= loadSnapshot();
  cell.snapshot = await cell.loading;
}

function snap(): Snapshot {
  if (serverMode) {
    const loaded = requestContent().snapshot;
    if (!loaded) throw new Error("BCMS_CONTENT_NOT_LOADED: await loadContent() at the top of this route first");
    return loaded;
  }
  if (fileSnapshot) return fileSnapshot;
  try {
    fileSnapshot = JSON.parse(readFileSync(resolve(process.cwd(), "bcms-content.json"), "utf8")) as Snapshot;
  } catch {
    fileSnapshot = {};
  }
  return fileSnapshot;
}

export function listEntries<T>(model: string): SnapshotEntry<T>[] {
  return (snap().collections?.[model] ?? []) as SnapshotEntry<T>[];
}

export function getEntry<T>(model: string, slug: string): SnapshotEntry<T> | undefined {
  return listEntries<T>(model).find((e) => e.slug === slug);
}

export const getPage = (slug: string): SnapshotPage | undefined => (snap().pages ?? []).find((p) => p.slug === slug);
export const getForms = (): { forms: DeliveryForm[]; turnstileSiteKey: string | null } => ({
  forms: snap().forms ?? [],
  turnstileSiteKey: snap().turnstileSiteKey ?? null,
});
/** Component definitions for `component` blocks: pass them to every `<BcmsBlocks>`. */
export const getComponents = (): NonNullable<Snapshot["components"]> => snap().components ?? [];

/** Pages the site's own routes draw (`home` is `/`): the catch-all never answers for them. */
const ROUTED = new Set(["home", "404", "about", "contact", "blog", "case-studies"]);
/** Any other page, by its path (`fr/pricing`), for the catch-all route; an older API's pages answer by slug. */
export const getCatchAllPage = (path: string): SnapshotPage | undefined =>
  ROUTED.has(path) ? undefined : (snap().pages ?? []).find((p) => (p.path ?? p.slug) === path);

/** Singleton models (site/home/…) have exactly one entry — return its data. */
export function getSingleton<T>(model: string): T | undefined {
  return listEntries<T>(model)[0]?.data;
}

// ── Site globals (the `site` singleton: brand/nav/footer chrome, editable in the CMS) ──────────
/** Repeatable/zoned-array fields arrive as `{ repeatable: [...] }` at delivery depth ≥ 1. */
export type Repeatable<T> = { repeatable?: T[] };
export type NavLink = { label: string; href: string };
export type Social = { label: string; href: string };
/** The `site` global — brand + chrome + SEO defaults, all editable in the CMS.
 *  Every field here is seeded by the template and rendered somewhere; if you add one,
 *  render it, and if you stop rendering one, drop it from the seed. */
export type Site = {
  brandName?: string;
  navLinks?: Repeatable<NavLink>;
  footerTagline?: string;
  socials?: Repeatable<Social>;
  seoTitle?: string;
  seoDescription?: string;
  ogImage?: Image;
  twitterHandle?: string;
};
/** Unwrap a repeatable field to a plain list. */
export function items<T>(field?: Repeatable<T>): T[] {
  return Array.isArray(field?.repeatable) ? field.repeatable : [];
}
