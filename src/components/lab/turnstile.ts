"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

interface TurnstileRenderOptions {
  sitekey: string;
  action: string;
  execution: "execute";
  appearance: "interaction-only";
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

// Test key when unset; Cloudflare builds get NEXT_PUBLIC_TURNSTILE_SITE_KEY from wrangler.jsonc vars.
export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "1x00000000000000000000AA";

export type TurnstileErrorKind = "load" | "failed" | "expired";

export class TurnstileError extends Error {
  readonly kind: TurnstileErrorKind;
  constructor(kind: TurnstileErrorKind) {
    super(`Turnstile ${kind}`);
    this.kind = kind;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Inject the explicit Cloudflare Turnstile script once and resolve with window.turnstile. */
function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new TurnstileError("load"));
  }
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new TurnstileError("load"));
      },
      { once: true },
    );
    script.addEventListener("error", () => reject(new TurnstileError("load")), {
      once: true,
    });
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface PendingToken {
  resolve: (token: string) => void;
  reject: (err: Error) => void;
}

/** Manage explicit Turnstile rendering, per-send token execution, and reset. */
/** Turnstile widget; the script loads only once `enabled` (first interaction with the ask bar). */
export function useTurnstile(
  containerRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
) {
  const [notice, setNotice] = useState("");
  const widgetRef = useRef<string | null>(null);
  const readyRef = useRef<Promise<string> | null>(null);
  const pendingRef = useRef<PendingToken | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;
    let cancelled = false;

    const failPendingOrShow = (kind: "failed" | "expired", text: string) => {
      if (cancelled) return;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) pending.reject(new TurnstileError(kind));
      else setNotice(text);
      if (widgetRef.current) {
        try {
          window.turnstile?.reset(widgetRef.current);
        } catch {
          /* ignore reset error after failure */
        }
      }
    };

    const ready = loadTurnstileScript().then((api) => {
      if (cancelled || !containerRef.current) {
        throw new TurnstileError("load");
      }
      const id = api.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "assistant",
        execution: "execute",
        appearance: "interaction-only",
        callback(token) {
          if (cancelled) return;
          setNotice("");
          const pending = pendingRef.current;
          pendingRef.current = null;
          pending?.resolve(token);
        },
        "error-callback": () =>
          failPendingOrShow("failed", "The check failed. Try again."),
        "expired-callback": () =>
          failPendingOrShow("expired", "The check expired. Try again."),
      });
      widgetRef.current = id;
      return id;
    });
    ready.catch(() => {});
    readyRef.current = ready;

    return () => {
      cancelled = true;
      const pending = pendingRef.current;
      pendingRef.current = null;
      pending?.reject(new DOMException("Aborted", "AbortError"));
      const id = widgetRef.current;
      widgetRef.current = null;
      readyRef.current = null;
      if (id) {
        try {
          window.turnstile?.remove(id);
        } catch {
          /* ignore cleanup error */
        }
      }
    };
  }, [containerRef, enabled]);

  const execute = useCallback(async (signal: AbortSignal): Promise<string> => {
    // A suggestion click can arm and send in one go; give the effect a moment to start loading.
    let ready = readyRef.current;
    for (let i = 0; !ready && i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      ready = readyRef.current;
    }
    if (!ready) throw new TurnstileError("load");
    const id = await ready;
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const api = window.turnstile;
    if (!api) throw new TurnstileError("load");

    return new Promise<string>((resolve, reject) => {
      const onAbort = () => {
        if (pendingRef.current === entry) pendingRef.current = null;
        reject(new DOMException("Aborted", "AbortError"));
      };
      const entry: PendingToken = {
        resolve: (token) => {
          signal.removeEventListener("abort", onAbort);
          resolve(token);
        },
        reject: (err) => {
          signal.removeEventListener("abort", onAbort);
          reject(err);
        },
      };
      pendingRef.current = entry;
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        api.execute(id);
      } catch {
        if (pendingRef.current === entry) pendingRef.current = null;
        signal.removeEventListener("abort", onAbort);
        reject(new TurnstileError("failed"));
      }
    });
  }, []);

  const reset = useCallback(() => {
    const id = widgetRef.current;
    if (!id) return;
    try {
      window.turnstile?.reset(id);
    } catch {
      /* ignore reset error */
    }
  }, []);

  const clearNotice = useCallback(() => setNotice(""), []);

  return { notice, clearNotice, execute, reset };
}
