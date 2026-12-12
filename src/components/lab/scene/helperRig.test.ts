import { describe, expect, it } from "vitest";
import {
  createFactory,
  injectFault,
  repairStation,
  stepFactory,
  type StationId,
} from "../../../lib/factory/factory";
import { createRng } from "../../../lib/lab/rng";
import { applyHelperBlend, createHelperBlend } from "./helperBlend";
import {
  ACTIVE_POS,
  CHAIR_SEAT_POS,
  DESK_HOVER_Y,
  DESK_POS,
  HELPER_SCALE,
  NEAR_SCALE,
  computeHelperPose,
} from "./helperPose";
import { CAM_POS, STATION_HALF_SPAN, stationXById } from "./layout";

function dist(
  a: { readonly x: number; readonly y: number; readonly z: number },
  b: readonly [number, number, number],
) {
  return Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]);
}

describe("helperPose", () => {
  it("places the asleep pose at the chair behind the desk with eyes closed and propeller stopped", () => {
    const state = createFactory(createRng(1));
    const asleep = computeHelperPose("asleep", 0.5, false, null, state);

    expect(asleep.x).toBeCloseTo(CHAIR_SEAT_POS.x, 10);
    expect(asleep.y).toBeCloseTo(CHAIR_SEAT_POS.y, 10);
    expect(asleep.z).toBeCloseTo(CHAIR_SEAT_POS.z, 10);
    expect(asleep.z).toBeLessThan(DESK_POS.z);
    expect(asleep.sleepArms).toBe(true);
    expect(asleep.spinRate).toBe(0);
    expect(asleep.eyeScaleY).toBeLessThan(0.3);
    expect(asleep.bubble).toBe("z");
    expect(asleep.glowVisible).toBe(false);
  });

  it("brings active thinking and answering poses closer to the camera than idle", () => {
    const state = createFactory(createRng(1));
    const idle = computeHelperPose("idle", 0, false, null, state);
    const thinking = computeHelperPose("thinking", 0, false, null, state);
    const answering = computeHelperPose("answering", 0, false, null, state);

    expect(dist(thinking, CAM_POS)).toBeLessThan(dist(idle, CAM_POS));
    expect(dist(answering, CAM_POS)).toBeLessThan(dist(idle, CAM_POS));
    expect(thinking.scale).toBe(NEAR_SCALE);
    expect(answering.scale).toBe(NEAR_SCALE);
    expect(NEAR_SCALE).toBeGreaterThan(HELPER_SCALE);
  });

  it("holds zero bob, zero spin, zero z-drift, and instant pose switches under reduced motion", () => {
    const state = createFactory(createRng(1));
    const times = [0, 0.35, 1.1, 2.45];

    for (const t of times) {
      const idle = computeHelperPose("idle", t, true, null, state);
      const thinking = computeHelperPose("thinking", t, true, null, state);
      const answering = computeHelperPose("answering", t, true, null, state);
      const asleep = computeHelperPose("asleep", t, true, null, state);
      const job = computeHelperPose("job", t, true, "capper", state);

      expect(idle.y).toBe(DESK_HOVER_Y);
      expect(thinking.y).toBe(ACTIVE_POS.y);
      expect(answering.y).toBe(ACTIVE_POS.y);
      expect(asleep.y).toBe(CHAIR_SEAT_POS.y);
      expect(asleep.bubbleY).toBe(0.9);
      expect(asleep.bubbleOpacity).toBe(1);
      expect(job.y).toBe(computeHelperPose("job", 0, true, "capper", state).y);

      for (const p of [idle, thinking, answering, asleep, job]) {
        expect(p.spinRate).toBe(0);
      }
    }

    // Reduced-motion snap moves instantly whereas live motion damps smoothly.
    const damped = createHelperBlend();
    applyHelperBlend(
      damped,
      computeHelperPose("idle", 0, false, null, state),
      0.016,
      true,
    );
    const activeTarget = computeHelperPose("thinking", 0, false, null, state);
    applyHelperBlend(damped, activeTarget, 0.05, false);
    // Partway from the desk toward the active spot, whichever side it is on.
    expect((damped.x - DESK_POS.x) * (damped.x - activeTarget.x)).toBeLessThan(
      0,
    );

    const snapped = createHelperBlend();
    applyHelperBlend(
      snapped,
      computeHelperPose("idle", 0, true, null, state),
      0,
      true,
    );
    const reducedTarget = computeHelperPose("thinking", 0, true, null, state);
    applyHelperBlend(snapped, reducedTarget, 0.016, true);
    expect(snapped.x).toBeCloseTo(reducedTarget.x, 10);
    expect(snapped.y).toBeCloseTo(reducedTarget.y, 10);
    expect(snapped.z).toBeCloseTo(reducedTarget.z, 10);
    expect(snapped.scale).toBeCloseTo(reducedTarget.scale, 10);
  });

  it("positions the job pose beside the station, highlights its floor, and adapts to worker repair spots", () => {
    const rng = createRng(7);
    let state = injectFault(createFactory(rng), "capper", "jam");
    const sx = stationXById("capper");

    const beforeRepair = computeHelperPose("job", 0, true, "capper", state);
    expect(beforeRepair.glowVisible).toBe(true);
    expect(beforeRepair.glowX).toBe(sx);
    expect(beforeRepair.armRx).toBeLessThan(-1);
    expect(Math.abs(beforeRepair.x - sx)).toBeGreaterThan(0.5);

    // When the worker starts repairing at spot A (left), helper sits on the right; at spot C (right), helper moves left.
    state = repairStation(state, "capper").state;
    const spotA = computeHelperPose("job", 0, true, "capper", state);
    expect(spotA.x).toBeGreaterThan(sx);

    for (let i = 0; i < 12; i++) state = stepFactory(state, rng);
    const spotC = computeHelperPose("job", 0, true, "capper", state);
    expect(spotC.x).toBeLessThan(sx);

    // Desk stays behind the -z line and well clear of every machine footprint.
    expect(DESK_POS.z).toBeLessThan(-2);
    const stations: readonly StationId[] = [
      "filler",
      "capper",
      "inspection",
      "packer",
      "palletizer",
    ];
    for (const id of stations) {
      const clear =
        Math.hypot(DESK_POS.x - stationXById(id), DESK_POS.z) >
        STATION_HALF_SPAN + 1.5;
      expect(clear).toBe(true);
    }
  });
});
