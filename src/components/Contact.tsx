import { profile } from "@/data/profile";
import { Section } from "./Section";

export function Contact() {
  return (
    <Section id="contact" number="05" title="Contact">
      <p className="reveal max-w-[24ch] font-serif text-h2-sm md:text-h2">
        Open to Software Engineer and AI Engineer roles.
      </p>
      <ul className="mt-8">
        <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule py-4">
          <span className="label text-muted">Email</span>
          <a
            href={`mailto:${profile.email}`}
            className="link inline-flex min-h-11 items-center break-words"
          >
            {profile.email}
          </a>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule py-4">
          <span className="label text-muted">LinkedIn</span>
          <a
            href={profile.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="link inline-flex min-h-11 items-center"
          >
            linkedin.com/in/hanan-abiyyi
          </a>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule py-4">
          <span className="label text-muted">CV</span>
          <a href={profile.cvPath} download className="btn btn-primary">
            Download CV (PDF)
          </a>
        </li>
      </ul>
    </Section>
  );
}
