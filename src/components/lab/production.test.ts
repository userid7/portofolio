import { describe, expect, it } from "vitest";
import { createRng } from "../../lib/lab/rng";
import {
  createFactory,
  injectFault,
  stepFactory,
  type FactoryState,
} from "../../lib/factory/factory";
import {
  SAMPLES,
  SAMPLE_TICKS,
  emptyProduction,
  recordTick,
  rejectPercent,
  uptimePercent,
} from "./production";

function run(f: FactoryState, ticks: number, p = emptyProduction) {
  const rng = createRng(3);
  for (let i = 0; i < ticks; i++) {
    f = stepFactory(f, rng);
    p = recordTick(p, f);
  }
  return { f, p };
}

describe("production", () => {
  it("has no uptime before the first sample", () => {
    expect(uptimePercent(emptyProduction, 0)).toBeNull();
  });

  it("closes one sample every SAMPLE_TICKS and keeps only SAMPLES", () => {
    const f = createFactory(createRng(1));
    expect(run(f, SAMPLE_TICKS).p.samples).toHaveLength(1);
    expect(run(f, SAMPLE_TICKS * (SAMPLES + 3)).p.samples).toHaveLength(
      SAMPLES,
    );
  });

  it("shows full uptime on a healthy line and less on a jammed machine", () => {
    const healthy = run(createFactory(createRng(1)), SAMPLE_TICKS * 2).p;
    expect(uptimePercent(healthy, 1)).toBe(100);
    const jammed = injectFault(createFactory(createRng(1)), "capper", "jam");
    const p = run(jammed, SAMPLE_TICKS * 2).p;
    expect(uptimePercent(p, 1)).toBeLessThan(100);
    expect(uptimePercent(p, 0)).toBe(100);
  });

  it("rounds the reject share and is 0 with nothing made", () => {
    const f = createFactory(createRng(1));
    expect(rejectPercent(f)).toBe(0);
    expect(rejectPercent({ ...f, packed: 97, rejected: 3 })).toBe(3);
  });
});
