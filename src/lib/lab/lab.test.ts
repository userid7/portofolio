import { describe, expect, it } from "vitest";
import { WINDOW } from "./detector";
import { createLab, setFault, stepLab, type LabState } from "./lab";
import { FAULT_KINDS, MACHINES } from "./machines";
import { createRng } from "./rng";

const SEEDS = [1, 7, 42, 2024, 99991];

/** Steps until `done` holds for the machine, returning the tick count, or Infinity. */
function ticksUntil(
  state: LabState,
  seed: number,
  id: string,
  done: (s: string) => boolean,
  max = 50,
) {
  const rng = createRng(seed);
  for (let t = 1; t <= max; t++) {
    state = stepLab(state, rng);
    if (done(state.machines.find((m) => m.spec.id === id)!.status)) return t;
  }
  return Infinity;
}

describe("rng", () => {
  it("is deterministic for a seed", () => {
    const a = createRng(5);
    const b = createRng(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("detector on normal noise", () => {
  it.each(SEEDS)("stays healthy for 1,000 ticks (seed %i)", (seed) => {
    const rng = createRng(seed);
    let state = createLab(rng);
    for (let t = 0; t < 1000; t++) {
      state = stepLab(state, rng);
      for (const m of state.machines)
        expect(m.status, `${m.spec.id} at tick ${t}`).toBe("healthy");
    }
  });
});

describe("detector on injected faults", () => {
  const cases = MACHINES.flatMap((m) =>
    FAULT_KINDS.map((kind) => [m.id, kind] as const),
  );

  it.each(cases)(
    "%s with %s is flagged within 8 ticks and faulty within 12",
    (id, kind) => {
      for (const seed of SEEDS) {
        const state = setFault(createLab(createRng(seed)), id, kind);
        expect(
          ticksUntil(state, seed, id, (s) => s !== "healthy"),
        ).toBeLessThanOrEqual(8);
        expect(
          ticksUntil(state, seed, id, (s) => s === "faulty"),
        ).toBeLessThanOrEqual(12);
      }
    },
  );

  it("returns to healthy once the fault is cleared", () => {
    const rng = createRng(3);
    let state = setFault(createLab(rng), "pump", "spike");
    for (let t = 0; t < 10; t++) state = stepLab(state, rng);
    state = setFault(state, "pump", null);
    for (let t = 0; t < WINDOW; t++) state = stepLab(state, rng);
    expect(state.machines.find((m) => m.spec.id === "pump")!.status).toBe(
      "healthy",
    );
  });

  it("only affects the machine the fault was injected into", () => {
    const rng = createRng(11);
    let state = setFault(createLab(rng), "motor", "overheating");
    for (let t = 0; t < 30; t++) state = stepLab(state, rng);
    const others = state.machines
      .filter((m) => m.spec.id !== "motor")
      .map((m) => m.status);
    expect(others).toEqual(["healthy", "healthy"]);
  });
});
