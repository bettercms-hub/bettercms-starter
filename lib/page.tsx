import type { Metadata } from "next";
import { getComponents, getForms, getPage, type SnapshotPage } from "./content";
import { BcmsBlocks } from "@bettercms-ai/next/blocks";
import { SiteChrome } from "../components/SiteChrome";
import { JsonLd } from "../components/JsonLd";
import { brandName, jsonLd, metadata as seoMetadata } from "./seo";

/** Render a CMS page (Home/About/Contact, or any page by its path) inside the site's chrome.
 *  The page's block tree is the body; a `form` block resolves against `getForms()`. */
export function CmsPage({ slug, page = getPage(slug) }: { slug: string; page?: SnapshotPage }) {
  const { forms, turnstileSiteKey } = getForms();
  return (
    <SiteChrome>
      <main id="main" className="page-body">
        {page?.blocks?.length ? (
          <>
            <JsonLd data={jsonLd({ title: page.title, metaTitle: page.metaTitle, metaDescription: page.metaDescription })} />
            <BcmsBlocks blocks={page.blocks} forms={forms} components={getComponents()} turnstileSiteKey={turnstileSiteKey ?? undefined} />
          </>
        ) : (
          <div>
            <p className="empty-note">
              This page has no published content yet — add blocks to it in BetterCMS and publish.
            </p>
          </div>
        )}
      </main>
    </SiteChrome>
  );
}

/** The route's <head>, page-over-site: per-page meta layered over the `site` global's SEO
 *  defaults (seoTitle / seoDescription / ogImage / twitterHandle), none of which the starter
 *  read before. `fallbackTitle` covers a page that isn't published yet. */
export function pageMetadata(slug: string, fallbackTitle?: string, page = getPage(slug)): Metadata {
  if (!page) return seoMetadata({ title: fallbackTitle ?? brandName() });
  return seoMetadata({ title: page.title, metaTitle: page.metaTitle, metaDescription: page.metaDescription });
}
