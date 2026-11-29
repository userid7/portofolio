import { profile } from "@/data/profile";
import { FactStrip } from "./FactStrip";
import { Section } from "./Section";

export function About() {
  return (
    <Section id="about" label="About me" title={profile.aboutTitle}>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-6">
        <p className="reveal max-w-[62ch] text-lead-sm md:text-lead lg:col-span-7">
          {profile.about}
        </p>
        <div className="reveal lg:col-span-4 lg:col-start-9">
          <h3 className="label text-muted">Focus</h3>
          <ol className="mt-3">
            {profile.focus.map((item, i) => (
              <li key={item} className="flex gap-4 border-t border-rule py-3">
                <span className="label pt-1 text-accent">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </div>
        {/* The hero hides its fact strip below lg, so it is repeated here (DESIGN.md 4). */}
        <FactStrip className="grid gap-x-6 sm:grid-cols-2 lg:hidden" />
      </div>
    </Section>
  );
}
