import { facts, profile } from "@/data/profile";

export function Hero() {
  return (
    <section aria-labelledby="hero-title">
      <div className="wrap pt-14 pb-16 lg:pt-24 lg:pb-24">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-8">
          <h1
            id="hero-title"
            className="text-hero font-medium tracking-[-0.04em] lg:col-span-8"
          >
            {profile.title}
          </h1>
          <div className="max-w-[60ch] lg:col-span-4 lg:self-end">
            <p className="text-body font-medium">{profile.intro}</p>
            <p className="mt-2 text-body text-muted">{profile.heroSub}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#work" className="btn btn-primary">
                View work
              </a>
              <a href={`mailto:${profile.email}`} className="btn btn-secondary">
                Email me
              </a>
            </div>
          </div>
        </div>

        <dl className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-3 lg:mt-20">
          {facts.map((fact) => (
            <div key={fact.label} className="border-t border-rule pt-3">
              <dt className="text-small text-muted">{fact.label}</dt>
              <dd className="mt-1 text-body">
                {fact.href ? (
                  <a
                    href={fact.href}
                    className="link -my-2 inline-flex min-h-11 items-center break-all md:break-normal"
                  >
                    {fact.value}
                  </a>
                ) : (
                  fact.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
