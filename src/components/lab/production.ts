import { TICK_SECONDS, type FactoryState } from "../../lib/factory/factory";

/** One chart point every 5 seconds, two minutes kept. */
export const SAMPLE_TICKS = Math.round(5 / TICK_SECONDS);
export const SAMPLES = 24;

export interface Sample {
  readonly perMinute: number;
  /** Ticks in this sample each station was not stopped (jam, safety stop, repair). */
  readonly upTicks: readonly number[];
}

export interface Production {
  readonly samples: readonly Sample[];
  readonly openUp: readonly number[];
  readonly openTicks: number;
}

export const emptyProduction: Production = {
  samples: [],
  openUp: [],
  openTicks: 0,
};

/** Adds one simulation tick; closes a sample every SAMPLE_TICKS. */
export function recordTick(p: Production, f: FactoryState): Production {
  const openUp = f.stations.map(
    (s, i) => (p.openUp[i] ?? 0) + (s.flow === "stopped" ? 0 : 1),
  );
  const openTicks = p.openTicks + 1;
  if (openTicks < SAMPLE_TICKS) return { ...p, openUp, openTicks };
  const sample = { perMinute: f.packedLastMinute, upTicks: openUp };
  return {
    samples: [...p.samples, sample].slice(-SAMPLES),
    openUp: [],
    openTicks: 0,
  };
}

/** Share of the kept window each station was up, 0 to 100, or null before the first sample. */
export function uptimePercent(p: Production, index: number): number | null {
  if (p.samples.length === 0) return null;
  const up = p.samples.reduce((sum, s) => sum + (s.upTicks[index] ?? 0), 0);
  return Math.round((up / (p.samples.length * SAMPLE_TICKS)) * 100);
}

/** Rejected share of every bottle that reached the end, rounded to a whole percent. */
export function rejectPercent(f: FactoryState): number {
  const total = f.packed + f.rejected;
  return total === 0 ? 0 : Math.round((f.rejected / total) * 100);
}
