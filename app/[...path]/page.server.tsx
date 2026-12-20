import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatchAllPage, loadContent } from "../../lib/content";
import { CmsPage, pageMetadata } from "../../lib/page";

/**
 * Any other page of the CMS, by its path (`/pricing`, `/fr/pricing`), drawn like Home/About/Contact.
 * Server mode only (the `.server.tsx` page extension, next.config.mjs): a page created after the build
 * answers at once; an unknown path answers the site's 404 page. The site's own routes always win.
 */
export const dynamic = "force-dynamic";

const pathOf = async (params: Promise<{ path: string[] }>): Promise<string> => (await params).path.map(decodeURIComponent).join("/");

export async function generateMetadata({ params }: { params: Promise<{ path: string[] }> }): Promise<Metadata> {
  const path = await pathOf(params);
  await loadContent();
  const page = getCatchAllPage(path);
  return page ? pageMetadata(page.slug, undefined, page) : {};
}

export default async function CatchAllPage({ params }: { params: Promise<{ path: string[] }> }) {
  const path = await pathOf(params);
  await loadContent();
  const page = getCatchAllPage(path);
  if (!page) notFound();
  return <CmsPage slug={page.slug} page={page} />;
}
