import type { CSSProperties } from "react";
import Link from "next/link";
import { projects } from "@/data/projects";
import { Section } from "./Section";

export function Work() {
  return (
    <Section
      id="work"
      label="Selected work"
      title="Selected work"
      note={`${projects.length} case studies`}
    >
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((project, index) => (
          <li
            key={project.slug}
            className={
              index === 0 ? "reveal flex md:col-span-2" : "reveal flex"
            }
            style={{ "--i": index } as CSSProperties}
          >
            <article className="relative flex w-full flex-col border border-rule bg-surface p-6 transition-colors has-[a:focus-visible]:border-ink has-[a:hover]:border-ink">
              <p className="label text-accent">{project.category}</p>
              <h3 className="mt-3 font-serif text-h3-sm md:text-h3">
                <Link
                  href={`/work/${project.slug}`}
                  className="transition-colors hover:text-accent after:absolute after:inset-0"
                >
                  {project.title}
                </Link>
              </h3>
              <p className="mt-3 max-w-[62ch] text-muted">{project.summary}</p>
              <p className="mt-auto pt-6 font-mono text-label text-muted">
                {project.stack.join(" / ")}
              </p>
            </article>
          </li>
        ))}
      </ul>
    </Section>
  );
}
