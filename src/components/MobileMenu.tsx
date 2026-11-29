"use client";

import { useRef } from "react";
import { sections } from "@/data/nav";

/** <details> gives open/close for free; this only closes it after a link or Escape. */
export function MobileMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  return (
    <details
      ref={ref}
      className="group md:hidden"
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current?.open) {
          close();
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="label flex min-h-11 cursor-pointer list-none items-center px-2 hover:text-accent [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Menu</span>
        <span className="hidden group-open:inline">Close</span>
      </summary>
      <nav
        aria-label="Sections"
        className="absolute inset-x-0 top-full border-y border-ink bg-paper"
      >
        <ul className="wrap py-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a
                href={`/#${s.id}`}
                onClick={close}
                className="flex min-h-11 items-center border-b border-rule hover:text-accent"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
