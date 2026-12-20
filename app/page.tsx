import type { Metadata } from "next";
import { loadContent } from "../lib/content";
import { CmsPage, pageMetadata } from "../lib/page";

export async function generateMetadata(): Promise<Metadata> {
  await loadContent();
  return pageMetadata("home");
}

export default async function HomePage() {
  await loadContent();
  return <CmsPage slug="home" />;
}
