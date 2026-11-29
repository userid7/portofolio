import Link from "next/link";
import { otherProjects, projects } from "@/data/projects";
import { Section } from "./Section";

export function Work() {
  return (
    <Section
      id="work"
      label="Selected work"
      title="Things I have built"
      note="Five projects from my recent roles. Each opens a short case study."
    >
      <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {projects.map((project, index) => {
          const isFirst = index === 0;
          return (
            <li
              key={project.slug}
              className={isFirst ? "reveal md:col-span-2" : "reveal"}
            >
              <article
                className={`relative flex h-full flex-col rounded-2xl ${
                  isFirst
                    ? "bg-inverse p-7 text-on-inverse lg:p-10"
                    : "border border-transparent bg-band p-7 transition-colors duration-150 has-[a:focus-visible]:border-ink has-[a:hover]:border-ink"
                }`}
              >
                <p
                  className={`pill self-start ${
                    isFirst ? "border-on-inverse" : ""
                  }`}
                >
                  {project.category}
                </p>
                <h3 className="mt-6 text-h3 font-medium">
                  <Link
                    href={`/work/${project.slug}`}
                    className="inline-flex min-h-11 items-center after:absolute after:inset-0"
                  >
                    {project.title}
                  </Link>
                </h3>
                <p
                  className={`mt-3 max-w-[52ch] ${
                    isFirst ? "text-on-inverse/75" : "text-muted"
                  }`}
                >
                  {project.summary}
                </p>
                <div className="mt-auto flex items-end justify-between gap-4 pt-8">
                  <p
                    className={`text-small ${
                      isFirst ? "text-on-inverse/75" : "text-muted"
                    }`}
                  >
                    {project.stack.join(" / ")}
                  </p>
                  <span aria-hidden="true" className="shrink-0 text-h3">
                    ↗
                  </span>
                </div>
              </article>
            </li>
          );
        })}
      </ul>

      <div className="reveal mt-16">
        <h3 className="text-h3 font-medium">Other projects</h3>
        <ul className="mt-6">
          {otherProjects.map((item) => (
            <li
              key={item.name}
              className="grid gap-2 border-t border-rule py-5 last:border-b md:grid-cols-12 md:items-baseline md:gap-6"
            >
              <p className="font-medium md:col-span-4">{item.name}</p>
              <p className="max-w-[60ch] text-muted md:col-span-5">
                {item.summary}
              </p>
              <p className="text-small text-muted md:col-span-3 md:text-right">
                {item.stack.join(" / ")}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
