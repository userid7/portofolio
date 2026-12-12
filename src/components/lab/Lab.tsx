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
      <ol className="mb-10 grid gap-4 text-lead sm:grid-cols-3">
        {lab.steps.map(([head, body], i) => (
          <li key={head} className="border-t border-rule pt-3">
            <span className="font-medium">
              {i + 1}. {head}
            </span>{" "}
            <span className="text-muted">{body}</span>
          </li>
        ))}
      </ol>
      <LabDemo description={lab.diagramDescription} />
    </Section>
  );
}
