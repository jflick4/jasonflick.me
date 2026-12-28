import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import type { Doc, ProjectMeta } from "@/lib/content";
import { Container, Eyebrow } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { projectHref, statusLabel } from "@/components/ProjectCard";
import site from "../../content/site.json";

export function projectMetadata(meta: ProjectMeta): Metadata {
  const url = projectHref(meta);
  return {
    title: meta.title,
    description: meta.summary,
    alternates: { canonical: url },
    openGraph: {
      siteName: site.name,
      type: "website",
      title: meta.title,
      description: meta.summary,
      url,
      ...(meta.image ? { images: [{ url: meta.image, alt: meta.imageAlt ?? meta.title }] } : {}),
    },
  };
}

/** A project's page. Shared by /experiment/[slug] and /wonder/[slug]. */
export function ProjectDetail({ project }: { project: Doc<ProjectMeta> }) {
  const { meta, content } = project;
  const live = meta.status === "active" || meta.status === "ongoing";
  const wonder = meta.door === "wonder";

  return (
    <>
      <Container className="flex flex-col gap-4 pb-8 pt-8 md:pt-12">
        <Link href={wonder ? "/wonder" : "/experiment"} className="text-sm text-muted hover:text-accent">
          ← {wonder ? "Wonder" : "Experiment"}
        </Link>
        <div className="flex items-center gap-2.5">
          <Eyebrow tone={live ? "accent" : "muted"}>{statusLabel(meta.status)}</Eyebrow>
          <Eyebrow tone="muted">· {meta.tags.join(" · ")}</Eyebrow>
          {meta.year ? <Eyebrow tone="muted">· {meta.year}</Eyebrow> : null}
        </div>
        <h1 className="max-w-[820px] font-display text-[40px] font-light leading-[1.08] tracking-[-0.02em] md:text-[56px]">
          {meta.title}
        </h1>
        <p className="max-w-[680px] text-lg leading-relaxed text-muted">{meta.summary}</p>
      </Container>

      <Container className="grid grid-cols-1 gap-8 pb-20 md:grid-cols-12">
        <div className="md:col-span-8">
          {meta.image ? (
            <figure className="mb-8">
              <div className={`relative overflow-hidden rounded-md ${meta.video ? "aspect-video" : "aspect-[16/10]"}`}>
                {meta.video ? (
                  <video
                    src={meta.video}
                    poster={meta.image}
                    aria-label={meta.imageAlt ?? meta.title}
                    autoPlay
                    muted
                    loop
                    playsInline
                    controls
                    preload="metadata"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <Image src={meta.image} alt={meta.imageAlt ?? meta.title} fill priority sizes="(max-width: 768px) 100vw, 66vw" className="object-cover" />
                )}
              </div>
              {meta.imageAlt ? <figcaption className="mt-2 text-[13px] text-muted">{meta.imageAlt}</figcaption> : null}
            </figure>
          ) : null}
          <Markdown source={content} />
        </div>
        {meta.links?.length ? (
          <aside className="flex flex-col gap-3 md:col-span-3 md:col-start-10">
            <Eyebrow tone="muted">Links</Eyebrow>
            <ul className="flex flex-col gap-2 text-[15px]">
              {meta.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="border-b border-accent text-accent hover:text-accent-deep">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </Container>
    </>
  );
}
