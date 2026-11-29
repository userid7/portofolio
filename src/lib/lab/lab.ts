import {
  classify,
  fitBaseline,
  machineScore,
  scoreSensors,
  type Baseline,
  type Status,
} from "./detector";
import {
  MACHINES,
  readSensors,
  type ActiveFault,
  type FaultKind,
  type MachineSpec,
  type Reading,
} from "./machines";
import type { Rng } from "./rng";

/** Healthy readings used to learn each machine's baseline before the demo starts. */
export const CALIBRATION_TICKS = 60;
/** Ticks kept for the sparklines. */
export const HISTORY = 40;

export interface MachineState {
  spec: MachineSpec;
  baseline: Baseline;
  fault: ActiveFault | null;
  readings: Reading[];
  scores: number[];
  z: Reading;
  score: number;
  status: Status;
}

export interface LabState {
  tick: number;
  machines: MachineState[];
}

function evaluate(
  m: Omit<MachineState, "z" | "score" | "status">,
): MachineState {
  const z = scoreSensors(m.baseline, m.readings);
  const score = machineScore(z);
  return {
    ...m,
    z,
    score,
    status: classify(score),
    scores: [...m.scores, score].slice(-HISTORY),
  };
}

export function createLab(rng: Rng): LabState {
  const machines = MACHINES.map((spec) => {
    const calibration = Array.from({ length: CALIBRATION_TICKS }, () =>
      readSensors(spec, rng),
    );
    return evaluate({
      spec,
      baseline: fitBaseline(calibration),
      fault: null,
      readings: calibration.slice(-HISTORY),
      scores: [],
    });
  });
  return { tick: 0, machines };
}

export function stepLab(state: LabState, rng: Rng): LabState {
  const machines = state.machines.map((m) => {
    const fault = m.fault && { ...m.fault, age: m.fault.age + 1 };
    const readings = [...m.readings, readSensors(m.spec, rng, fault)].slice(
      -HISTORY,
    );
    return evaluate({ ...m, fault, readings });
  });
  return { tick: state.tick + 1, machines };
}

/** Inject a fault into one machine, or clear it with `null`. */
export function setFault(
  state: LabState,
  id: MachineSpec["id"],
  kind: FaultKind | null,
): LabState {
  return {
    ...state,
    machines: state.machines.map((m) =>
      m.spec.id === id ? { ...m, fault: kind ? { kind, age: 0 } : null } : m,
    ),
  };
}
