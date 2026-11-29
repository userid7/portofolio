import Link from "next/link";
import { profile } from "@/data/profile";
import { sections } from "@/data/nav";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-bg">
      <div className="wrap relative flex h-16 items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-lg font-semibold tracking-[-0.01em] whitespace-nowrap"
        >
          {profile.name}
        </Link>
        <nav aria-label="Sections" className="hidden md:block">
          <ul className="flex gap-1">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`/#${s.id}`}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-small hover:bg-band"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <MobileMenu />
          <a
            href={profile.cvPath}
            download
            className="btn btn-primary ml-1 px-4"
          >
            <span className="sm:hidden">CV</span>
            <span className="hidden sm:inline">Download CV</span>
          </a>
        </div>
      </div>
    </header>
  );
}
