import type { MetadataRoute } from "next";
import { articles } from "@/lib/blog";
import { routes, site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages = routes.map((path) => ({
    url: new URL(path, site.url).toString(),
    lastModified: now,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  })) as MetadataRoute.Sitemap;

  const posts = articles.map((article) => ({
    url: new URL(`/blog/${article.slug}`, site.url).toString(),
    lastModified: new Date(article.date),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...pages, ...posts];
}
