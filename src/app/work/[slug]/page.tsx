import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { projects } from "@/data/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((project) => ({ slug: project.slug }));
}

interface CaseStudyPageProps {
  params: Promise<{ slug: string }>;
}

function findProject(slug: string) {
  return projects.find((project) => project.slug === slug);
}

export async function generateMetadata({
  params,
}: CaseStudyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();

  return {
    title: project.title,
    description: project.summary,
    alternates: { canonical: `/work/${project.slug}` },
  };
}

export default async function CaseStudyPage({ params }: CaseStudyPageProps) {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();

  return (
    <article className="wrap py-12 md:py-20">
      <Link
        href="/#work"
        className="link inline-flex min-h-11 items-center text-small"
      >
        Back to selected work
      </Link>

      <div className="label mt-8 flex flex-wrap justify-between gap-4 border-t border-ink pt-4 text-muted">
        <p>
          <span className="text-accent">02</span> / Case study
        </p>
        <p className="text-accent">{project.category}</p>
      </div>

      <h1 className="mt-6 max-w-[22ch] font-serif text-h2-sm md:text-h2">
        {project.title}
      </h1>
      <p className="mt-4 max-w-[62ch] text-lead-sm text-muted md:text-lead">
        {project.summary}
      </p>

      <dl className="mt-10 md:mt-12">
        <div className="border-t border-rule py-6 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="label text-muted lg:col-span-3">Problem</dt>
          <dd className="mt-2 max-w-[62ch] lg:col-span-7 lg:mt-0">
            {project.problem}
          </dd>
        </div>
        <div className="border-t border-rule py-6 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="label text-muted lg:col-span-3">What I built</dt>
          <dd className="mt-2 max-w-[62ch] lg:col-span-7 lg:mt-0">
            {project.built}
          </dd>
        </div>
        <div className="border-t border-rule py-6 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="label text-muted lg:col-span-3">Stack</dt>
          <dd className="mt-2 max-w-[62ch] lg:col-span-7 lg:mt-0">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-small">
              {project.stack.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="border-t border-rule py-6 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="label text-muted lg:col-span-3">Outcome</dt>
          <dd className="mt-2 max-w-[62ch] lg:col-span-7 lg:mt-0">
            {project.outcome}
          </dd>
        </div>
      </dl>

      <div className="mt-12">
        <Link
          href="/#work"
          className="link inline-flex min-h-11 items-center text-small"
        >
          Back to selected work
        </Link>
      </div>
    </article>
  );
}
