"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  TICK_SECONDS,
  createFactory,
  stepFactory,
  type FaultKind,
  type StationId,
} from "@/lib/factory/factory";
import { lab } from "@/data/lab";
import { runTool } from "@/lib/factory/tools";
import { createRng } from "@/lib/lab/rng";
import { LineSchematic } from "./LineSchematic";
import { OperatorPanel } from "./OperatorPanel";
import { ProductionPanel } from "./ProductionPanel";
import { lineCaption } from "./caption";
import { emptyProduction, recordTick } from "./production";
import { StatusMark } from "./status";

const SEED = 2026;
const REDUCED = "(prefers-reduced-motion: reduce)";

function Loading() {
  return (
    <div className="flex h-full items-center justify-center text-small text-muted">
      Loading the 3D view
    </div>
  );
}

// The 3D bundle is only fetched once this component renders it (when the Lab is near the viewport).
const FactoryCanvas = dynamic(() => import("./scene/FactoryCanvas"), {
  ssr: false,
  loading: Loading,
});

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

/** Effective theme: a saved choice on <html data-theme>, else the system setting. */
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

const noop = () => () => {};

export function LabDemo({ description }: { description: string }) {
  const [sim, setSim] = useState(() => {
    const rng = createRng(SEED);
    return { rng, factory: createFactory(rng), production: emptyProduction };
  });
  const [selectedId, setSelectedId] = useState<StationId>("capper");
  const [fault, setFault] = useState<FaultKind>("bearing");
  const [feedback, setFeedback] = useState("");
  const [userPlaying, setUserPlaying] = useState<boolean | null>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [near, setNear] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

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

  // Reduced motion: never start on our own; the visitor presses Play.
  const playing = userPlaying ?? !reduced;
  const running = playing && onScreen;

  useEffect(() => {
    const el = rootRef.current;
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
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () =>
        setSim((s) => {
          const factory = stepFactory(s.factory, s.rng);
          return {
            rng: s.rng,
            factory,
            production: recordTick(s.production, factory),
          };
        }),
      TICK_SECONDS * 1000,
    );
    return () => window.clearInterval(id);
  }, [running]);

  /** Every panel action goes through the same tool layer an assistant will use later. */
  function act(name: string, args: Record<string, unknown>) {
    const { state, result } = runTool(sim.factory, name, args);
    setSim({ ...sim, factory: state });
    if (!result.ok) setFeedback(result.error);
    else {
      const message = (result.data as { message?: unknown }).message;
      setFeedback(typeof message === "string" ? message : "");
    }
  }

  /** On phones the opened row would sit under the sticky picture, so bring it just below it. */
  function selectFromScene(id: StationId) {
    setSelectedId(id);
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    requestAnimationFrame(() => {
      const row = document.getElementById("lab-controls")?.parentElement;
      const fig = figureRef.current;
      if (!row || !fig) return;
      const gap =
        row.getBoundingClientRect().top - fig.getBoundingClientRect().bottom;
      if (gap < 0 || gap > window.innerHeight / 3)
        window.scrollBy({
          top: gap - 8,
          behavior: reduced ? "auto" : "smooth",
        });
    });
  }

  const caption = lineCaption(sim.factory);

  return (
    <div ref={rootRef}>
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sticky on phones too, so the visitor sees what their button did. */}
        <figure
          ref={figureRef}
          className="sticky top-16 z-10 -mx-1 bg-band px-1 pt-2 pb-3 lg:top-24 lg:col-span-7 lg:self-start lg:pt-0"
        >
          <p className="mb-3 flex min-h-12 items-start gap-2 text-lead lg:min-h-0">
            <span className="flex h-[1lh] items-center">
              <StatusMark status={caption.status} />
            </span>
            {caption.text}
          </p>
          <div className="relative aspect-[2/1] overflow-hidden sm:aspect-[16/10] rounded-2xl border border-rule bg-bg">
            {!near ? (
              <Loading />
            ) : webgl ? (
              <FactoryCanvas
                state={sim.factory}
                paused={!running}
                reduced={reduced}
                selectedId={selectedId}
                theme={theme}
                onSelect={selectFromScene}
                onBreak={(id, kind) => {
                  setSelectedId(id);
                  setFault(kind);
                  act("injectFault", { id, kind });
                }}
                onRepairAt={(id) => {
                  setSelectedId(id);
                  act("repairStation", { id });
                }}
              />
            ) : (
              <div className="h-full p-4">
                <LineSchematic state={sim.factory} selectedId={selectedId} />
              </div>
            )}
          </div>
          <figcaption className="mt-3 text-small text-muted">
            <span className="sr-only">{description} </span>
            <span className="block pointer-coarse:hidden">
              {lab.canvasHint}
            </span>
            <span className="hidden pointer-coarse:block">
              {lab.canvasHintTouch}
            </span>
          </figcaption>
        </figure>
        <div className="lg:col-span-5">
          <OperatorPanel
            state={sim.factory}
            selectedId={selectedId}
            fault={fault}
            running={running}
            playing={playing}
            feedback={feedback}
            onSelect={setSelectedId}
            onFault={setFault}
            onInject={() => act("injectFault", { id: selectedId, kind: fault })}
            onRepair={() => act("repairStation", { id: selectedId })}
            onSpeed={(percent) => act("setLineSpeed", { percent })}
            onPlay={() => setUserPlaying(!playing)}
          />
        </div>
      </div>
      <div className="mt-8">
        <ProductionPanel state={sim.factory} production={sim.production} />
      </div>
    </div>
  );
}
