"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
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
import { useBrowserEnv, useViewportVisibility } from "./browserEnv";
import { lineCaption } from "./caption";
import { emptyProduction, recordTick } from "./production";
import { StatusMark } from "./status";

const SEED = 2026;

function Loading() {
  return (
    <div className="flex h-full items-center justify-center text-small text-muted">
      Loading the 3D view
    </div>
  );
}

function AssistantLoading() {
  return <p className="text-small text-muted">Loading assistant</p>;
}

// The 3D bundle is only fetched once this component renders it (when the Lab is near the viewport).
const FactoryCanvas = dynamic(() => import("./scene/FactoryCanvas"), {
  ssr: false,
  loading: Loading,
});

// Loaded dynamically so the assistant chat code stays out of the home page chunk.
const Assistant = dynamic(() => import("./Assistant"), {
  ssr: false,
  loading: AssistantLoading,
});

export function LabDemo({ description }: { description: string }) {
  const [sim, setSim] = useState(() => {
    const rng = createRng(SEED);
    return { rng, factory: createFactory(rng), production: emptyProduction };
  });
  const [selectedId, setSelectedId] = useState<StationId>("capper");
  const [fault, setFault] = useState<FaultKind>("bearing");
  const [feedback, setFeedback] = useState("");
  const [tab, setTab] = useState<"controls" | "ask">("controls");
  const [askOpened, setAskOpened] = useState(false);
  const [userPlaying, setUserPlaying] = useState<boolean | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

  const { reduced, theme, webgl } = useBrowserEnv();
  const { onScreen, near } = useViewportVisibility(rootRef);

  // Reduced motion: never start on our own; the visitor presses Play.
  const playing = userPlaying ?? !reduced;
  const running = playing && onScreen;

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

  /** Every panel and assistant action goes through the same tool layer. */
  function act(
    name: string,
    args: Record<string, unknown>,
  ): { ok: boolean; message: string } {
    const { state, result } = runTool(sim.factory, name, args);
    setSim({ ...sim, factory: state });
    if (!result.ok) {
      setFeedback(result.error);
      return { ok: false, message: result.error };
    }
    const raw = (result.data as { message?: unknown }).message;
    const message = typeof raw === "string" ? raw : "";
    setFeedback(message);
    if (name === "repairStation" && result.data.started === false) {
      return { ok: false, message: message || "No repair needed." };
    }
    return { ok: true, message };
  }

  function openTab(next: "controls" | "ask") {
    setTab(next);
    if (next === "ask") setAskOpened(true);
  }

  /** On phones the opened row would sit under the sticky picture, so bring it just below it. */
  function selectFromScene(id: StationId) {
    setSelectedId(id);
    if (
      tab !== "controls" ||
      window.matchMedia("(min-width: 1024px)").matches
    ) {
      return;
    }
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
          <div className="relative aspect-[2/1] overflow-hidden rounded-2xl border border-rule bg-bg sm:aspect-[16/10]">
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
        <div className="min-w-0 lg:col-span-5">
          <div
            className="mb-6 flex flex-wrap gap-2"
            role="group"
            aria-label="Lab panel mode"
          >
            <button
              type="button"
              aria-pressed={tab === "controls"}
              onClick={() => openTab("controls")}
              className="btn btn-secondary hover:bg-bg aria-pressed:bg-ink aria-pressed:text-bg aria-pressed:hover:bg-ink"
            >
              Controls
            </button>
            <button
              type="button"
              aria-pressed={tab === "ask"}
              onClick={() => openTab("ask")}
              className="btn btn-secondary hover:bg-bg aria-pressed:bg-ink aria-pressed:text-bg aria-pressed:hover:bg-ink"
            >
              Ask the line
            </button>
          </div>
          <div hidden={tab !== "controls"}>
            <OperatorPanel
              state={sim.factory}
              selectedId={selectedId}
              fault={fault}
              running={running}
              playing={playing}
              feedback={feedback}
              onSelect={setSelectedId}
              onFault={setFault}
              onInject={() =>
                act("injectFault", { id: selectedId, kind: fault })
              }
              onRepair={() => act("repairStation", { id: selectedId })}
              onSpeed={(percent) => act("setLineSpeed", { percent })}
              onPlay={() => setUserPlaying(!playing)}
            />
          </div>
          <div hidden={tab !== "ask"}>
            {askOpened && <Assistant state={sim.factory} onApply={act} />}
          </div>
        </div>
      </div>
      <div className="mt-8">
        <ProductionPanel state={sim.factory} production={sim.production} />
      </div>
    </div>
  );
}
