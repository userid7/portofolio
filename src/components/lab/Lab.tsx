import { Section } from "@/components/Section";
import { lab } from "@/data/lab";
import { LabDemo } from "./LabDemo";

/** The Lab: the 3D factory and its operator panel on the band background. */
export function Lab() {
  return (
    <Section
      id="lab"
      label="The Lab"
      title={lab.title}
      note={lab.note}
      className="bg-band"
    >
      <p className="mb-10 max-w-[60ch] text-lead">{lab.intro}</p>
      <LabDemo description={lab.diagramDescription} />
      <div className="mt-12 grid gap-6 border-t border-rule pt-8 lg:grid-cols-12">
        <h3 className="text-h3 font-medium lg:col-span-4">{lab.whyTitle}</h3>
        <ul className="space-y-3 text-muted lg:col-span-7 lg:col-start-6">
          {lab.why.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
