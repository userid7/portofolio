import { profile } from "@/data/profile";
import { Section } from "./Section";

export function About() {
  return (
    <Section id="about" label="About me" title={profile.aboutTitle}>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-6">
        <p className="reveal max-w-[60ch] text-lead lg:col-span-7">
          {profile.about}
        </p>
        <div className="reveal lg:col-span-4 lg:col-start-9">
          <h3 className="text-small text-muted">Focus</h3>
          <ul className="mt-3">
            {profile.focus.map((item) => (
              <li
                key={item}
                className="border-t border-rule py-4 text-body last:border-b"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
