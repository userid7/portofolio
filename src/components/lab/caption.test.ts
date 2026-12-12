import { describe, expect, it } from "vitest";
import { createRng } from "../../lib/lab/rng";
import {
  REPAIR_TICKS,
  createFactory,
  getStationById,
  injectFault,
  repairStation,
  stepFactory,
  type FactoryState,
} from "../../lib/factory/factory";
import { lineCaption } from "./caption";

function run(s: FactoryState, ticks: number, rng = createRng(3)) {
  for (let i = 0; i < ticks; i++) s = stepFactory(s, rng);
  return s;
}

describe("lineCaption", () => {
  it("says the line is normal on a fresh factory", () => {
    expect(lineCaption(createFactory(createRng(1)))).toEqual({
      text: "The line is running normally.",
      status: "healthy",
    });
  });

  it("names a jam and what it does to the line", () => {
    const s = injectFault(createFactory(createRng(1)), "capper", "jam");
    expect(lineCaption(s)).toEqual({
      text: "Capper is jammed. Bottles are piling up behind it.",
      status: "faulty",
    });
    const first = injectFault(createFactory(createRng(1)), "filler", "jam");
    expect(lineCaption(first).text).toMatch(/No new bottles/);
  });

  it("counts down a repair, then says it is done", () => {
    const jammed = injectFault(createFactory(createRng(1)), "capper", "jam");
    const repairing = repairStation(jammed, "capper").state;
    expect(lineCaption(repairing).text).toBe(
      "Capper is being repaired. 8 s to go.",
    );
    expect(lineCaption(run(repairing, REPAIR_TICKS)).text).toBe(
      "Repair done. The line is catching up.",
    );
  });

  it("names the symptom of a drifting machine", () => {
    let s = injectFault(createFactory(createRng(1)), "filler", "bearing");
    const rng = createRng(5);
    while (getStationById(s, "filler")?.status === "healthy")
      s = stepFactory(s, rng);
    const c = lineCaption(s);
    expect(c.text).toMatch(/^Filler is shaking more than usual\./);
    expect(c.text).not.toMatch(/unusual scale/);
    expect(c.status).not.toBe("healthy");
  });
});
