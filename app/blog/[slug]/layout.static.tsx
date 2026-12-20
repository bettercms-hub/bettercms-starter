import type { ReactNode } from "react";
import { listEntries } from "../../../lib/content";
import type { BlogPostFields } from "../../../lib/cms";

/**
 * Static export only (the `.static.tsx` extension, next.config.mjs): the slugs to build. Server mode
 * has no such list: every slug renders on request, so one published after the build answers too.
 */
export function generateStaticParams() {
  return listEntries<BlogPostFields>("blog-post").map((e) => ({ slug: e.slug }));
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
