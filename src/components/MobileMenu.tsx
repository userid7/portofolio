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
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-full px-3 text-small hover:bg-band [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Menu</span>
        <span className="hidden group-open:inline">Close</span>
      </summary>
      <nav
        aria-label="Sections"
        className="absolute inset-x-0 top-full border-b border-rule bg-bg"
      >
        <ul className="wrap py-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a
                href={`/#${s.id}`}
                onClick={close}
                className="flex min-h-12 items-center border-b border-rule text-lead last:border-0"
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
