"use client";

import { useState } from "react";
import { TICK_SECONDS, type FactoryState } from "@/lib/factory/factory";
import {
  SAMPLES,
  SAMPLE_TICKS,
  rejectPercent,
  uptimePercent,
  type Production,
} from "./production";

const SAMPLE_SECONDS = SAMPLE_TICKS * TICK_SECONDS;

/** Small production readout for the Lab: three totals, one rate chart, uptime per machine. */
export function ProductionPanel({
  state,
  production,
}: {
  state: FactoryState;
  production: Production;
}) {
  const stats: [string, string, string][] = [
    ["Packed", String(state.packed), "bottles"],
    ["Pallets", String(state.palletsShipped), "shipped"],
    ["Rejected", `${rejectPercent(state)}%`, `${state.rejected} bottles`],
  ];
  return (
    <section
      aria-labelledby="lab-production"
      className="rounded-2xl border border-rule bg-bg p-5 lg:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="lab-production" className="text-h3 font-medium">
          Production
        </h3>
        <p className="text-small text-muted">
          Totals since you opened the page. Chart and uptime cover the last 2
          minutes.
        </p>
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <dl className="grid grid-cols-3 gap-4">
            {stats.map(([label, value, sub]) => (
              <div key={label}>
                <dt className="text-small text-muted">{label}</dt>
                <dd className="mt-1 text-year font-medium tabular-nums">
                  {value}
                </dd>
                <dd className="mt-1 text-small text-muted tabular-nums">
                  {sub}
                </dd>
              </div>
            ))}
          </dl>
          <RateChart production={production} />
        </div>
        <div className="lg:col-span-5">
          <h4 className="font-medium">Uptime</h4>
          <p className="text-small text-muted">
            Time each machine was not stopped by a fault.
          </p>
          {production.samples.length === 0 ? (
            <p className="mt-4 text-small text-muted">
              Fills in after the first {SAMPLE_SECONDS} seconds.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {state.stations.map((s, i) => {
                const pct = uptimePercent(production, i) ?? 0;
                return (
                  <li
                    key={s.spec.id}
                    className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-small"
                  >
                    <span>{s.spec.name}</span>
                    <span className="h-1.5 rounded-full bg-rule">
                      <span
                        className="block h-full rounded-full bg-ink transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{pct}%</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

const W = 240;
const H = 100;

function RateChart({ production }: { production: Production }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = production.samples.map((s) => s.perMinute);
  const top = Math.max(10, Math.ceil(Math.max(0, ...values) / 10) * 10);
  // Newest point sits on the right edge ("now"); older points fill leftwards.
  const x = (i: number) => (W * (SAMPLES - values.length + i)) / (SAMPLES - 1);
  const y = (v: number) => H - (H * v) / top;
  const now = values.at(-1);
  const shown = hover ?? values.length - 1;
  const ago = (values.length - 1 - shown) * SAMPLE_SECONDS;

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (values.length === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const slot = Math.round(((e.clientX - r.left) / r.width) * (SAMPLES - 1));
    const i = slot - (SAMPLES - values.length);
    setHover(i >= 0 ? Math.min(i, values.length - 1) : null);
  }

  return (
    <figure className="mt-8">
      <figcaption className="flex items-baseline justify-between gap-4 text-small">
        <span className="font-medium">Bottles packed per minute</span>
        <span className="text-muted">
          {values.length === 0
            ? `First point in ${SAMPLE_SECONDS} s`
            : `${values[shown]} a minute${ago === 0 ? " now" : `, ${ago} s ago`}`}
        </span>
      </figcaption>
      <div className="mt-3 flex gap-2 text-small text-muted tabular-nums">
        <div className="relative h-28 w-6 text-right leading-none">
          <span className="absolute top-0 right-0 -translate-y-1/2">{top}</span>
          <span className="absolute right-0 bottom-0 translate-y-1/2">0</span>
        </div>
        <div className="flex-1">
          <div
            className="relative h-28 border-y border-rule"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
              role="img"
              aria-label={
                now === undefined
                  ? "No data yet."
                  : `Bottles packed per minute over the last 2 minutes. Now ${now}, highest ${Math.max(...values)}.`
              }
            >
              {values.length > 1 && (
                <polyline
                  points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
                  fill="none"
                  className="stroke-ink"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            {values.length > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-ink"
                style={{
                  left: `${(x(shown) / W) * 100}%`,
                  top: `${(y(values[shown] ?? 0) / H) * 100}%`,
                }}
              />
            )}
            {hover !== null && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-px bg-muted"
                style={{ left: `${(x(hover) / W) * 100}%` }}
              />
            )}
          </div>
          <div className="mt-1 flex justify-between">
            <span>2 min ago</span>
            <span>now</span>
          </div>
        </div>
      </div>
    </figure>
  );
}
