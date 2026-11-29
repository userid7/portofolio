"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  PARAMS_PER_MACHINE,
  THRESHOLDS,
  WINDOW,
  classify,
  scoreSensors,
  type Status,
} from "@/lib/lab/detector";
import {
  CALIBRATION_TICKS,
  createLab,
  setFault,
  stepLab,
  type MachineState,
} from "@/lib/lab/lab";
import {
  FAULTS,
  FAULT_KINDS,
  MACHINES,
  SENSORS,
  SENSOR_INFO,
  type FaultKind,
} from "@/lib/lab/machines";
import { createRng } from "@/lib/lab/rng";

const SEED = 2026;
const TICK_MS = 500;
const REDUCED = "(prefers-reduced-motion: reduce)";
const STATUS_TEXT: Record<Status, string> = {
  healthy: "Healthy",
  drifting: "Drifting",
  faulty: "Faulty",
};
const STATUS_COLOR: Record<Status, string> = {
  healthy: "text-ok",
  drifting: "text-warn",
  faulty: "text-fault",
};
// float32 storage for the learned means and deviations of all machines
const MODEL_KB = (PARAMS_PER_MACHINE * MACHINES.length * 4) / 1024;

/** Real timing of one detector call, averaged over 20,000 runs (a single call is below timer resolution). */
function measureInferenceUs(): number {
  const m = createLab(createRng(1)).machines[0]!;
  const runs = 20000;
  const t0 = performance.now();
  for (let i = 0; i < runs; i++) scoreSensors(m.baseline, m.readings);
  return ((performance.now() - t0) / runs) * 1000;
}

function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Status shown by shape as well as color: circle, triangle, square. */
function StatusMark({ status, size = 10 }: { status: Status; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      aria-hidden="true"
      className={`inline-block shrink-0 ${STATUS_COLOR[status]}`}
    >
      {status === "healthy" && (
        <circle cx="5" cy="5" r="4.5" fill="currentColor" />
      )}
      {status === "drifting" && (
        <path d="M5 0.5 9.5 9.5H0.5Z" fill="currentColor" />
      )}
      {status === "faulty" && (
        <rect x="0.5" y="0.5" width="9" height="9" fill="currentColor" />
      )}
    </svg>
  );
}

function Sparkline({ scores }: { scores: number[] }) {
  const top = Math.max(THRESHOLDS.faulty * 1.5, ...scores);
  const y = (v: number) => 30 - (v / top) * 30;
  const points = scores
    .map(
      (v, i) =>
        `${(i / Math.max(scores.length - 1, 1)) * 100},${y(v).toFixed(2)}`,
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className="h-10 w-full"
      aria-hidden="true"
    >
      {[THRESHOLDS.drifting, THRESHOLDS.faulty].map((t) => (
        <line
          key={t}
          x1="0"
          x2="100"
          y1={y(t)}
          y2={y(t)}
          className="stroke-rule"
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <polyline
        points={points}
        fill="none"
        className="stroke-accent"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The production line drawing: thin strokes, no fills except the status marks. */
function Line({ machines }: { machines: MachineState[] }) {
  const xs = [100, 300, 500];
  return (
    <svg viewBox="0 0 600 130" className="w-full text-ink" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.25">
        <line x1="20" x2="580" y1="104" y2="104" className="stroke-rule" />
        <line
          x1="128"
          x2="262"
          y1="70"
          y2="70"
          strokeDasharray="4 4"
          className="stroke-accent"
        />
        <line
          x1="338"
          x2="440"
          y1="70"
          y2="70"
          strokeDasharray="4 4"
          className="stroke-accent"
        />
        {/* motor: housing and shaft */}
        <circle cx="100" cy="70" r="26" />
        <circle cx="100" cy="70" r="6" />
        <line x1="70" x2="74" y1="104" y2="96" />
        <line x1="130" x2="126" y1="104" y2="96" />
        {/* pump: body and impeller */}
        <rect x="266" y="44" width="68" height="52" />
        <circle cx="300" cy="70" r="14" />
        <line x1="300" x2="300" y1="56" y2="84" />
        <line x1="286" x2="314" y1="70" y2="70" />
        {/* conveyor: belt and rollers */}
        <rect x="440" y="60" width="120" height="20" />
        <circle cx="452" cy="70" r="6" />
        <circle cx="548" cy="70" r="6" />
        <line x1="460" x2="540" y1="50" y2="50" strokeDasharray="10 6" />
      </g>
      {machines.map((m, i) => (
        <g
          key={m.spec.id}
          transform={`translate(${xs[i]! - 6} 12)`}
          className={STATUS_COLOR[m.status]}
        >
          {m.status === "healthy" && (
            <circle cx="6" cy="6" r="6" fill="currentColor" />
          )}
          {m.status === "drifting" && (
            <path d="M6 0 12 12H0Z" fill="currentColor" />
          )}
          {m.status === "faulty" && (
            <rect width="12" height="12" fill="currentColor" />
          )}
        </g>
      ))}
    </svg>
  );
}

function MachineCard({
  m,
  fault,
  onToggle,
}: {
  m: MachineState;
  fault: FaultKind;
  onToggle: () => void;
}) {
  const pct = Math.min(m.score / THRESHOLDS.faulty, 1) * 100;
  return (
    <article
      className="flex flex-col border border-rule p-5"
      aria-labelledby={`m-${m.spec.id}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`m-${m.spec.id}`} className="font-serif text-h3-sm">
          {m.spec.name}
        </h3>
        <p
          className={`label flex items-center gap-2 ${STATUS_COLOR[m.status]}`}
          aria-live="polite"
        >
          <StatusMark status={m.status} />
          {STATUS_TEXT[m.status]}
        </p>
      </div>

      <dl className="mt-4 text-small">
        {SENSORS.map((s) => {
          const st = classify(m.z[s]);
          return (
            <div
              key={s}
              className="flex justify-between gap-3 border-t border-rule py-2"
            >
              <dt className="text-muted">{SENSOR_INFO[s].label}</dt>
              <dd
                className={`font-mono tabular-nums ${st === "healthy" ? "" : STATUS_COLOR[st]}`}
              >
                {m.readings.at(-1)![s].toFixed(s === "temperature" ? 1 : 2)}{" "}
                {SENSOR_INFO[s].unit}
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="mt-3 border-t border-rule pt-3">
        <div className="flex justify-between text-small">
          <span id={`score-${m.spec.id}`} className="text-muted">
            Anomaly score
          </span>
          <span className="font-mono tabular-nums">
            {m.score.toFixed(1)} / {THRESHOLDS.faulty}
          </span>
        </div>
        <div
          role="meter"
          aria-labelledby={`score-${m.spec.id}`}
          aria-valuemin={0}
          aria-valuemax={THRESHOLDS.faulty}
          aria-valuenow={Number(
            Math.min(m.score, THRESHOLDS.faulty).toFixed(1),
          )}
          className="mt-2 h-1.5 bg-rule"
        >
          <div
            className={`h-full bg-current ${STATUS_COLOR[m.status]}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-3">
          <Sparkline scores={m.scores} />
        </div>
      </div>

      <button
        type="button"
        onClick={onToggle}
        className="btn btn-secondary mt-5 justify-center"
      >
        {m.fault
          ? "Clear fault"
          : `Inject ${FAULTS[fault].label.toLowerCase()}`}
        <span className="sr-only">
          {" "}
          {m.fault ? "on" : "into"} {m.spec.name}
        </span>
      </button>
      {m.fault && (
        <p className="mt-2 text-small text-muted">
          Injected: {FAULTS[m.fault.kind].label}
        </p>
      )}
    </article>
  );
}

export function LabDemo({ description }: { description: string }) {
  const [sim, setSim] = useState(() => {
    const rng = createRng(SEED);
    return { rng, lab: createLab(rng) };
  });
  const [fault, setFaultKind] = useState<FaultKind>("bearing");
  const [userPlaying, setUserPlaying] = useState<boolean | null>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [inferenceUs, setInferenceUs] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Reduced motion: never start on our own; the visitor presses Play.
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => true,
  );
  const playing = userPlaying ?? !reduced;
  const running = playing && onScreen;

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) =>
      setOnScreen(entry?.isIntersecting ?? false),
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSim((s) => ({ rng: s.rng, lab: stepLab(s.lab, s.rng) }));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    const id = window.setTimeout(() => setInferenceUs(measureInferenceUs()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const lab = sim.lab;
  const toggleMachine = (m: MachineState) =>
    setSim((s) => ({
      ...s,
      lab: setFault(s.lab, m.spec.id, m.fault ? null : fault),
    }));

  return (
    <div ref={rootRef}>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <fieldset>
          <legend className="label text-muted">Fault to inject</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {FAULT_KINDS.map((k) => (
              <label key={k} className="cursor-pointer">
                <input
                  type="radio"
                  name="fault"
                  value={k}
                  checked={fault === k}
                  onChange={() => setFaultKind(k)}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-11 items-center rounded-[2px] border border-rule px-3 text-small peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent hover:border-ink">
                  {FAULTS[k].label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-4">
          <p className="label text-muted" aria-live="polite">
            {running ? "Live" : "Paused"} · tick {lab.tick}
          </p>
          <button
            type="button"
            onClick={() => setUserPlaying(!playing)}
            aria-pressed={playing}
            className="btn btn-primary min-w-24 justify-center"
          >
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <figure className="mt-8">
        <Line machines={lab.machines} />
        <figcaption className="sr-only">{description}</figcaption>
      </figure>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {lab.machines.map((m) => (
          <MachineCard
            key={m.spec.id}
            m={m}
            fault={fault}
            onToggle={() => toggleMachine(m)}
          />
        ))}
      </div>

      <section
        aria-labelledby="lab-model"
        className="mt-8 border border-rule p-5"
      >
        <h3 id="lab-model" className="label text-muted">
          Model
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-small sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted">Method</dt>
            <dd>Rolling z-score, {WINDOW}-reading window</dd>
          </div>
          <div>
            <dt className="text-muted">Size</dt>
            <dd className="font-mono">
              {PARAMS_PER_MACHINE * MACHINES.length} parameters,{" "}
              {MODEL_KB.toFixed(2)} KB
            </dd>
          </div>
          <div>
            <dt className="text-muted">Inference</dt>
            <dd className="font-mono" aria-live="off">
              {inferenceUs === null
                ? "measuring"
                : inferenceUs < 0.1
                  ? "under 0.1 µs per machine"
                  : `${inferenceUs.toFixed(1)} µs per machine`}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Trained on</dt>
            <dd>{CALIBRATION_TICKS} healthy readings per machine</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
