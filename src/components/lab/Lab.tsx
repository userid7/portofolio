import { Section } from "@/components/Section";
import { lab } from "@/data/lab";
import { LabDemo } from "./LabDemo";

/** 03 The Lab: a dark panel in both themes (color-scheme dark resolves the dark tokens inside). */
export function Lab() {
  return (
    <Section
      id="lab"
      number="03"
      title="The Lab"
      note="Simulated data"
      className="bg-surface text-ink [color-scheme:dark]"
    >
      <p className="max-w-[62ch] text-lead-sm md:text-lead">{lab.intro}</p>
      <div className="mt-10">
        <LabDemo description={lab.diagramDescription} />
      </div>
      <div className="mt-10 grid gap-6 border-t border-rule pt-6 lg:grid-cols-12">
        <p className="text-small lg:col-span-3">
          <span className="label block text-accent">Simulated data</span>
          {lab.simulated}
        </p>
        <div className="space-y-2 text-small text-muted lg:col-span-7 lg:col-start-5">
          <h3 className="label text-ink">Why small models</h3>
          {lab.why.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
      </div>
    </Section>
  );
}
