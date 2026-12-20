import type { Metadata } from "next";
import { loadContent } from "../../lib/content";
import { CmsPage, pageMetadata } from "../../lib/page";
import { brandName } from "../../lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await loadContent();
  return pageMetadata("about", `About — ${brandName()}`);
}

export default async function AboutPage() {
  await loadContent();
  return <CmsPage slug="about" />;
}
