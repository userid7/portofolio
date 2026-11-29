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
    <article className="wrap py-12 lg:py-20">
      <div>
        <Link
          href="/#work"
          className="link inline-flex min-h-11 items-center text-small"
        >
          Back to work
        </Link>
      </div>

      <div className="mt-10">
        <p className="pill">{project.category}</p>
      </div>

      <h1 className="mt-5 max-w-[20ch] text-h2 font-medium tracking-[-0.03em] lg:text-[3.5rem]">
        {project.title}
      </h1>
      <p className="mt-5 max-w-[60ch] text-lead text-muted">
        {project.summary}
      </p>

      <dl className="mt-12 lg:mt-16">
        <div className="border-t border-rule py-8 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="text-small text-muted lg:col-span-3">Problem</dt>
          <dd className="mt-2 max-w-[60ch] text-lead lg:col-span-8 lg:mt-0">
            {project.problem}
          </dd>
        </div>
        <div className="border-t border-rule py-8 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="text-small text-muted lg:col-span-3">What I built</dt>
          <dd className="mt-2 max-w-[60ch] text-lead lg:col-span-8 lg:mt-0">
            {project.built}
          </dd>
        </div>
        <div className="border-t border-rule py-8 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="text-small text-muted lg:col-span-3">Stack</dt>
          <dd className="mt-2 lg:col-span-8 lg:mt-0">
            <ul className="flex flex-wrap gap-2">
              {project.stack.map((item) => (
                <li key={item}>
                  <span className="pill">{item}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="border-t border-rule py-8 lg:grid lg:grid-cols-12 lg:gap-6">
          <dt className="text-small text-muted lg:col-span-3">Outcome</dt>
          <dd className="mt-2 max-w-[60ch] text-lead lg:col-span-8 lg:mt-0">
            {project.outcome}
          </dd>
        </div>
      </dl>

      <div className="mt-12">
        <Link
          href="/#work"
          className="link inline-flex min-h-11 items-center text-small"
        >
          Back to work
        </Link>
      </div>
    </article>
  );
}
