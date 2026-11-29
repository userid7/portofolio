"use client";

function isDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen) return chosen === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** The visible label comes from CSS (.when-light/.when-dark), so there is no hydration flash. */
export function ThemeToggle() {
  function toggle() {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be blocked (private mode); the toggle still works for this visit.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex min-h-11 items-center rounded-full px-3 text-small hover:bg-band"
    >
      <span className="when-light">Dark</span>
      <span className="when-dark">Light</span>
      <span className="sr-only"> theme</span>
    </button>
  );
}
