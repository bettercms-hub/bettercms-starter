import type { Metadata } from "next";
import { loadContent } from "../../lib/content";
import { CmsPage, pageMetadata } from "../../lib/page";
import { brandName } from "../../lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await loadContent();
  return pageMetadata("contact", `Contact — ${brandName()}`);
}

export default async function ContactPage() {
  await loadContent();
  return <CmsPage slug="contact" />;
}
