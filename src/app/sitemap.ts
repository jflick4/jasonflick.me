import type { MetadataRoute } from "next";
import site from "../../content/site.json";
import { getProjects, getEssays } from "@/lib/content";
import { projectHref } from "@/components/ProjectCard";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = site.url;
  const fixed = ["", "/wonder", "/experiment", "/all-of-it", "/all-of-it/media", "/about", "/press", "/now", "/contact", "/simulation-clock", "/parking-lot-fc", "/midnight-lot", "/hostile-takeover", "/window-watch"];
  return [
    ...fixed.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...getProjects().map((p) => ({ url: `${base}${projectHref(p.meta)}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...getEssays().map((e) => ({ url: `${base}/wonder/${e.meta.slug}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
