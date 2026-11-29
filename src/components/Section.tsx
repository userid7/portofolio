import type { ReactNode } from "react";

interface SectionProps {
  id: string;
  number: string;
  title: string;
  /** Optional text on the right of the label row, e.g. a count. */
  note?: string;
  className?: string;
  children: ReactNode;
}

/** A numbered page section: heavy rule, mono "NN / Title" label row, serif H2. */
export function Section({
  id,
  number,
  title,
  note,
  className = "",
  children,
}: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`py-16 md:py-24 ${className}`}
    >
      <div className="wrap">
        <div className="label flex justify-between gap-4 border-t border-ink pt-4 text-muted">
          <p aria-hidden="true">
            <span className="text-accent">{number}</span> / {title}
          </p>
          {note && <p>{note}</p>}
        </div>
        <h2
          id={`${id}-title`}
          className="mt-6 mb-10 font-serif text-h2-sm md:mb-12 md:text-h2"
        >
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}
