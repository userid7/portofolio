import { gaussian, type Rng } from "./rng";

export const SENSORS = ["temperature", "vibration", "current"] as const;
export type Sensor = (typeof SENSORS)[number];
export type Reading = Record<Sensor, number>;

export const SENSOR_INFO: Record<Sensor, { label: string; unit: string }> = {
  temperature: { label: "Temperature", unit: "°C" },
  vibration: { label: "Vibration", unit: "mm/s" },
  current: { label: "Current", unit: "A" },
};

export interface MachineSpec {
  id: "motor" | "pump" | "conveyor";
  name: string;
  nominal: Reading;
  /** Standard deviation of normal sensor noise. */
  noise: Reading;
}

export const MACHINES: readonly MachineSpec[] = [
  {
    id: "motor",
    name: "Motor",
    nominal: { temperature: 62, vibration: 2.2, current: 14 },
    noise: { temperature: 0.4, vibration: 0.08, current: 0.3 },
  },
  {
    id: "pump",
    name: "Pump",
    nominal: { temperature: 48, vibration: 1.4, current: 9 },
    noise: { temperature: 0.3, vibration: 0.06, current: 0.2 },
  },
  {
    id: "conveyor",
    name: "Conveyor",
    nominal: { temperature: 39, vibration: 0.9, current: 5.5 },
    noise: { temperature: 0.3, vibration: 0.05, current: 0.15 },
  },
];

export const FAULTS = {
  bearing: { label: "Bearing wear", sensor: "vibration" },
  overheating: { label: "Overheating", sensor: "temperature" },
  spike: { label: "Current spike", sensor: "current" },
} as const satisfies Record<string, { label: string; sensor: Sensor }>;

export type FaultKind = keyof typeof FAULTS;
export const FAULT_KINDS = Object.keys(FAULTS) as FaultKind[];

export interface ActiveFault {
  kind: FaultKind;
  /** Ticks since the fault was injected. */
  age: number;
}

/** How far a fault pushes its sensor, in noise standard deviations, `age` ticks after injection. */
export function faultOffset({ kind, age }: ActiveFault): number {
  switch (kind) {
    case "bearing":
      return Math.min(0.8 * age, 30); // wear grows slowly
    case "overheating":
      return Math.min(1.2 * age, 30); // heat builds faster
    case "spike":
      return 10; // a step change
  }
}

/** One noisy reading from a machine, with the fault (if any) applied to its sensor. */
export function readSensors(
  spec: MachineSpec,
  rng: Rng,
  fault: ActiveFault | null = null,
): Reading {
  const r = { ...spec.nominal };
  for (const s of SENSORS) r[s] += gaussian(rng) * spec.noise[s];
  if (fault) {
    const s = FAULTS[fault.kind].sensor;
    r[s] += faultOffset(fault) * spec.noise[s];
  }
  return r;
}
