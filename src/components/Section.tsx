import type { ReactNode } from "react";

interface SectionProps {
  id: string;
  /** Pill label above the heading, e.g. "About me". */
  label: string;
  title: string;
  /** Short muted text on the right of the header (desktop). */
  note?: string;
  className?: string;
  children: ReactNode;
}

/** Page section: pill label and H2 on the left, optional note on the right (DESIGN.md 3.3). */
export function Section({
  id,
  label,
  title,
  note,
  className = "",
  children,
}: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`py-[72px] lg:py-[120px] ${className}`}
    >
      <div className="wrap">
        <header className="mb-12 grid gap-6 lg:mb-16 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="pill">{label}</p>
            <h2
              id={`${id}-title`}
              className="mt-5 max-w-[22ch] text-h2 font-medium tracking-[-0.02em]"
            >
              {title}
            </h2>
          </div>
          {note && (
            <p className="max-w-[40ch] text-small text-muted lg:col-span-4 lg:col-start-9">
              {note}
            </p>
          )}
        </header>
        {children}
      </div>
    </section>
  );
}
