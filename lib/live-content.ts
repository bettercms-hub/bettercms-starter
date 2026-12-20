import { readFile, stat } from "node:fs/promises";
import type { Snapshot } from "./content";

/**
 * Server mode (`BCMS_OUTPUT=server`): content read at request time, in the build snapshot's shape, so
 * every route keeps the same getters (lib/content.ts).
 *
 *   BCMS_CONTENT_FILE set   BetterCMS hosting runs the app in its container and rewrites this file on
 *                           every publish: read it again whenever it changes, no API call per request.
 *   otherwise               the delivery API, four reads in parallel (entries, pages, forms, components),
 *                           the ones the deploy Action's snapshot is made of. BETTERCMS_API_KEY (or
 *                           BCMS_API_KEY) when set, else keyless, naming the project (BCMS_PROJECT_ID).
 *
 * Never cached between requests on the API path: a publish must show on the next request.
 */
export type Env = {
  apiUrl: string;
  workspace: string;
  projectId?: string;
  apiKey?: string;
  contentFile?: string;
};

const pick = (...values: Array<string | undefined>): string | undefined => values.find((v) => typeof v === "string" && v.trim() !== "")?.trim();

export function readEnv(env: Record<string, string | undefined> = process.env): Env {
  return {
    apiUrl: (pick(env.BETTERCMS_API_URL, env.NEXT_PUBLIC_BCMS_API_URL, env.BCMS_API_URL) ?? "https://api.bettercms.ai").replace(/\/+$/, ""),
    workspace: pick(env.BETTERCMS_WORKSPACE, env.NEXT_PUBLIC_BCMS_WORKSPACE, env.BCMS_WORKSPACE) ?? "",
    projectId: pick(env.NEXT_PUBLIC_BCMS_PROJECT_ID, env.BCMS_PROJECT_ID),
    apiKey: pick(env.BETTERCMS_API_KEY, env.BCMS_API_KEY),
    contentFile: pick(env.BCMS_CONTENT_FILE),
  };
}

export function loadSnapshot(env: Env = readEnv(), fetchImpl: typeof fetch = fetch): Promise<Snapshot> {
  return env.contentFile ? readContentFile(env.contentFile) : fetchSnapshot(env, fetchImpl);
}

let fileCopy: { file: string; mtimeMs: number; snapshot: Snapshot } | null = null;

/** The published content file, parsed again only when it changed (the platform writes a new one and renames it in place). */
async function readContentFile(file: string): Promise<Snapshot> {
  const { mtimeMs } = await stat(file);
  if (fileCopy?.file === file && fileCopy.mtimeMs === mtimeMs) return fileCopy.snapshot;
  const snapshot = JSON.parse(await readFile(file, "utf8")) as Snapshot;
  fileCopy = { file, mtimeMs, snapshot };
  return snapshot;
}

type Listed<T> = { items?: T[]; totalPages?: number; turnstileSiteKey?: string | null };

/** The snapshot from the delivery API. A refused or failed read throws: an error page is never cached, a blank page would be. */
export async function fetchSnapshot(env: Env, fetchImpl: typeof fetch = fetch): Promise<Snapshot> {
  if (!env.workspace) throw new Error("BCMS_CONFIG_MISSING: set BETTERCMS_WORKSPACE for server mode");
  if (!env.apiKey && !env.projectId) throw new Error("BCMS_CONFIG_MISSING: set BETTERCMS_API_KEY, or BCMS_PROJECT_ID for keyless reads");
  const headers: Record<string, string> = env.apiKey ? { "X-API-Key": env.apiKey } : {};
  const read = async <T>(path: string, params: Record<string, string>, optional: boolean): Promise<T | null> => {
    const url = new URL(`${env.apiUrl}/api/v1/delivery/${encodeURIComponent(env.workspace)}/${path}`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    // Keyless: every read names the project, or a workspace-wide read answers for every site in it.
    if (!env.apiKey) url.searchParams.set("projectId", env.projectId!);
    const res = await fetchImpl(url, { headers, cache: "no-store" });
    if (optional && res.status === 404) return null;
    if (!res.ok) throw new Error(`BetterCMS delivery ${path} answered ${res.status}`);
    const body = (await res.json()) as { data?: T };
    return body?.data ?? (body as T);
  };
  const all = async <T>(path: string, params: Record<string, string>, optional: boolean): Promise<T[]> => {
    const items: T[] = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
      const data = await read<Listed<T>>(path, { ...params, page: String(page), perPage: "100" }, optional);
      items.push(...(data?.items ?? []));
      pages = data?.totalPages ?? 1;
    }
    return items;
  };

  const [entries, pages, forms, components] = await Promise.all([
    all<{ slug: string; data: unknown; _meta?: { modelSlug?: string } }>("content-entries", { depth: "1", html: "1" }, false),
    all<NonNullable<Snapshot["pages"]>[number]>("pages", {}, true),
    read<Listed<NonNullable<Snapshot["forms"]>[number]>>("forms", {}, true),
    read<Listed<NonNullable<Snapshot["components"]>[number]> | NonNullable<Snapshot["components"]>>("components", {}, true),
  ]);
  const collections: NonNullable<Snapshot["collections"]> = {};
  for (const entry of entries) (collections[entry._meta?.modelSlug ?? "unknown"] ??= []).push(entry);
  return {
    collections,
    pages,
    forms: forms?.items ?? [],
    components: Array.isArray(components) ? components : (components?.items ?? []),
    turnstileSiteKey: forms?.turnstileSiteKey ?? null,
  };
}
