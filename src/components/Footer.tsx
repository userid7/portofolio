import { profile } from "@/data/profile";

/** Contact lives in the dark footer (DESIGN.md 4, decisions D10). */
export function Footer() {
  return (
    <footer
      id="contact"
      aria-labelledby="contact-title"
      className="bg-inverse text-on-inverse"
    >
      <div className="wrap pt-[72px] pb-10 lg:pt-[120px]">
        <h2
          id="contact-title"
          className="text-hero font-medium tracking-[-0.04em]"
        >
          Let&apos;s talk.
        </h2>
        <div className="mt-10 flex flex-col gap-6 lg:mt-14 lg:flex-row lg:items-end lg:justify-between">
          <a
            href={`mailto:${profile.email}`}
            className="link inline-flex min-h-11 items-center text-[clamp(1.25rem,6.2vw,2.75rem)] font-medium tracking-[-0.02em] whitespace-nowrap hover:text-signal"
          >
            {profile.email}
          </a>
          <div className="flex flex-wrap gap-3">
            <a
              href={profile.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="btn border-on-inverse hover:bg-on-inverse hover:text-inverse"
            >
              LinkedIn
            </a>
            <a href={profile.cvPath} download className="btn btn-on-inverse">
              Download CV (PDF)
            </a>
          </div>
        </div>
        <div className="mt-16 flex flex-wrap justify-between gap-2 border-t border-on-inverse/20 pt-6 text-small opacity-80">
          <p>
            &copy; {new Date().getFullYear()} {profile.name}
          </p>
          <p>Built with Next.js</p>
        </div>
      </div>
    </footer>
  );
}
