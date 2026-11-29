import Link from "next/link";
import { profile } from "@/data/profile";
import { sections } from "@/data/nav";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-paper">
      <div className="wrap relative flex h-14 items-center justify-between gap-2">
        <Link
          href="/"
          className="font-serif text-lg font-semibold whitespace-nowrap hover:text-accent"
        >
          {profile.name}
        </Link>
        <div className="flex items-center gap-1 md:gap-2">
          <nav aria-label="Sections" className="hidden md:block">
            <ul className="flex">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`/#${s.id}`}
                    className="flex min-h-11 items-center px-2 text-small hover:text-accent lg:px-3"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ThemeToggle />
          <MobileMenu />
          <a
            href={profile.cvPath}
            download
            className="btn btn-cv px-3 py-0 md:px-4"
          >
            <span className="sm:hidden">CV</span>
            <span className="hidden sm:inline">Download CV</span>
          </a>
        </div>
      </div>
    </header>
  );
}
