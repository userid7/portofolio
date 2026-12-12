"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";
const noop = () => () => {};
let webglCache: boolean | null = null;

function hasWebGL(): boolean {
  if (webglCache === null) {
    try {
      webglCache = !!document.createElement("canvas").getContext("webgl2");
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  };
}

const subscribeReduced = subscribeMedia(REDUCED);
const WIDE = "(min-width: 1024px)";
const subscribeWide = subscribeMedia(WIDE);

function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const unsub = subscribeMedia("(prefers-color-scheme: dark)")(cb);
  return () => {
    mo.disconnect();
    unsub();
  };
}

function themeSnapshot(): "light" | "dark" {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/** Read reduced motion, color theme, WebGL2 support and the desktop breakpoint without hydration mismatches. */
export function useBrowserEnv() {
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => true,
  );
  const theme = useSyncExternalStore(
    subscribeTheme,
    themeSnapshot,
    () => "light" as const,
  );
  const webgl = useSyncExternalStore(noop, hasWebGL, () => true);
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
  return { reduced, theme, webgl, wide };
}

/** Track when the Lab root nears the viewport (to lazy-load 3D) and is currently visible. */
export function useViewportVisibility(ref: RefObject<HTMLDivElement | null>) {
  const [onScreen, setOnScreen] = useState(false);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const visible = new IntersectionObserver(([e]) =>
      setOnScreen(e?.isIntersecting ?? false),
    );
    const approach = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) setNear(true);
      },
      { rootMargin: "600px" },
    );
    visible.observe(el);
    approach.observe(el);
    return () => {
      visible.disconnect();
      approach.disconnect();
    };
  }, [ref]);

  return { onScreen, near };
}
