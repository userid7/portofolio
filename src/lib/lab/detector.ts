import { SENSORS, type Reading } from "./machines";

/** Readings averaged per score: smooths noise, costs a couple of ticks of delay. */
export const WINDOW = 5;
/** Machine score thresholds, in baseline standard deviations. */
export const THRESHOLDS = { drifting: 3, faulty: 6 } as const;
/** Learned numbers per machine: a mean and a standard deviation for each sensor. */
export const PARAMS_PER_MACHINE = SENSORS.length * 2;

export type Status = "healthy" | "drifting" | "faulty";

export interface Baseline {
  mean: Reading;
  std: Reading;
}

/** "Training": learn what normal looks like from readings of a healthy machine. */
export function fitBaseline(readings: readonly Reading[]): Baseline {
  if (readings.length < 2)
    throw new Error("fitBaseline needs at least 2 readings");
  const mean = { ...readings[0]! };
  const std = { ...readings[0]! };
  for (const s of SENSORS) {
    const m = readings.reduce((sum, r) => sum + r[s], 0) / readings.length;
    const v =
      readings.reduce((sum, r) => sum + (r[s] - m) ** 2, 0) /
      (readings.length - 1);
    mean[s] = m;
    std[s] = Math.sqrt(v) || 1e-9;
  }
  return { mean, std };
}

/** Rolling z-score per sensor: how many baseline deviations the recent average has moved. */
export function scoreSensors(
  baseline: Baseline,
  recent: readonly Reading[],
): Reading {
  const window = recent.slice(-WINDOW);
  const z = { ...baseline.mean };
  for (const s of SENSORS) {
    const avg = window.reduce((sum, r) => sum + r[s], 0) / window.length;
    z[s] = Math.abs(avg - baseline.mean[s]) / baseline.std[s];
  }
  return z;
}

/** The machine is as unhealthy as its worst sensor. */
export function machineScore(z: Reading): number {
  return Math.max(...SENSORS.map((s) => z[s]));
}

export function classify(score: number): Status {
  if (score >= THRESHOLDS.faulty) return "faulty";
  if (score >= THRESHOLDS.drifting) return "drifting";
  return "healthy";
}
