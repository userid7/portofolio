import { profile } from "@/data/profile";
import { FactStrip } from "./FactStrip";

export function Hero() {
  const { before, emphasis, after } = profile.headline;
  return (
    <section
      aria-labelledby="hero-title"
      className="pt-12 pb-16 md:pt-20 md:pb-24"
    >
      <div className="wrap grid gap-8 lg:grid-cols-12 lg:gap-6">
        <div className="label text-muted lg:col-span-2">
          <p>
            <span className="text-accent">00</span> / {profile.name}
          </p>
          <p className="mt-1">{profile.title}</p>
        </div>

        <div className="lg:col-span-7">
          <h1
            id="hero-title"
            className="font-serif text-display-sm tracking-[-0.02em] md:text-display"
          >
            {before}
            <em>{emphasis}</em>
            {after}
          </h1>
          <p className="mt-6 max-w-[62ch] text-lead-sm text-muted md:text-lead">
            {profile.heroSub}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#work" className="btn btn-primary">
              View projects
            </a>
            <a href="#contact" className="btn btn-secondary">
              Get in touch
            </a>
          </div>
        </div>

        <FactStrip className="hidden lg:col-span-3 lg:block" />
      </div>
    </section>
  );
}
