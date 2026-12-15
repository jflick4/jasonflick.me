import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProject, getProjects } from "@/lib/content";
import { ProjectDetail, projectMetadata } from "@/components/ProjectDetail";

// Projects filed under Wonder live at /wonder/[slug]; next.config redirects their old URLs.
const here = (p: { meta: { door?: string } }) => p.meta.door !== "wonder";

export function generateStaticParams() {
  return getProjects().filter(here).map((p) => ({ slug: p.meta.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug);
  return p && here(p) ? projectMetadata(p.meta) : {};
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project || !here(project)) notFound();
  return <ProjectDetail project={project} />;
}
