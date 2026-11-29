import { experience } from "@/data/experience";
import { profile } from "@/data/profile";
import { skills } from "@/data/skills";
import { Section } from "./Section";

export function Experience() {
  return (
    <Section id="experience" label="Experience" title="Where I have worked">
      <ol>
        {experience.map((role) => (
          <li
            key={`${role.company}-${role.start}`}
            className="reveal border-t border-rule py-6 transition-colors duration-150 last:border-b hover:bg-band md:grid md:grid-cols-12 md:gap-6"
          >
            <div className="md:col-span-8">
              <h3 className="text-h3 font-medium">{role.title}</h3>
              <p className="mt-1 text-body">{role.company}</p>
              {role.note && (
                <p className="mt-1 max-w-[60ch] text-small text-muted">
                  {role.note}
                </p>
              )}
              <ul className="mt-3 max-w-[60ch] list-disc space-y-1 pl-5 text-small text-muted">
                {role.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </div>
            <p className="mt-4 text-year tabular-nums tracking-[-0.02em] md:col-span-4 md:mt-0 md:text-right">
              {role.start} - {role.end}
            </p>
          </li>
        ))}
      </ol>

      <div className="reveal mt-16">
        <h3 className="text-h3 font-medium">Skills</h3>
        <div className="mt-6 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((group) => (
            <div key={group.label} className="border-t border-rule pt-4 pb-6">
              <h4 className="text-small text-muted">{group.label}</h4>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-body">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-rule pt-4 pb-6">
          <h3 className="text-small text-muted">Education</h3>
          <p className="mt-2 max-w-[60ch] text-body">{profile.education}</p>
        </div>
      </div>
    </Section>
  );
}
