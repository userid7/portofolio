import type { CSSProperties } from "react";
import { experience } from "@/data/experience";
import { profile } from "@/data/profile";
import { skills } from "@/data/skills";
import { Section } from "./Section";

export function Experience() {
  return (
    <Section id="experience" label="Experience" title="Experience and skills">
      <div className="lg:grid lg:grid-cols-12 lg:gap-6">
        <ol className="ml-1 border-l border-rule lg:col-span-7">
          {experience.map((role, index) => (
            <li
              key={`${role.company}-${role.start}`}
              className="reveal relative pb-10 pl-6 last:pb-0"
              style={{ "--i": index } as CSSProperties}
            >
              <span
                aria-hidden="true"
                className={`absolute top-1 -left-[5px] h-[9px] w-[9px] ${
                  index === 0 ? "bg-ink" : "border border-ink bg-paper"
                }`}
              />
              <p className="label text-muted">
                {role.start} - {role.end}
              </p>
              <h3 className="mt-1 font-serif text-h3-sm md:text-h3">
                {role.title}
              </h3>
              <p className="mt-1 text-body font-medium">{role.company}</p>
              {role.note && (
                <p className="mt-1 max-w-[62ch] text-small text-muted">
                  {role.note}
                </p>
              )}
              <ul className="mt-3 max-w-[62ch] list-disc space-y-1 pl-5 text-small marker:text-muted md:text-body">
                {role.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>

        <div className="reveal mt-12 lg:col-span-4 lg:col-start-9 lg:mt-0">
          {skills.map((group) => (
            <div key={group.label} className="border-t border-rule py-4">
              <h3 className="label text-muted">{group.label}</h3>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-small">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="border-t border-rule py-4">
            <h3 className="label text-muted">Education</h3>
            <p className="mt-2 text-small">{profile.education}</p>
          </div>
        </div>
      </div>
    </Section>
  );
}
