import { describe, expect, it } from "vitest";
import {
  BOX_BUFFER_CAPACITY,
  createFactory,
  PALLET_CAPACITY,
  STATIONS,
  type FactoryState,
} from "../../../lib/factory/factory";
import { createRng } from "../../../lib/lab/rng";
import {
  FORKLIFT_AT_X,
  FORKLIFT_CYCLE_SECONDS,
  FORKLIFT_HOME_X,
  FORKLIFT_OUT_X,
  forkliftPose,
} from "./Forklift";
import {
  PICK_PROGRESS,
  PLACE_PROGRESS,
  robotPose,
  solveArm,
} from "./RobotPalletizer";
import {
  BOTTLE_Y,
  bottleTargets,
  BOX_BELT_END_X,
  BOX_BELT_START_X,
  BOX_BELT_Y,
  BOX_PICK_X,
  BOX_WIDTH,
  boxTargets,
  computeOrthoZoom,
  conveyorSegment,
  FIT_HEIGHT,
  FIT_WIDTH,
  PALLET_X,
  STATION_HALF_SPAN,
  STATION_SPACING,
  stationX,
  stationXById,
} from "./layout";

function emptyFactory(): FactoryState {
  return createFactory(createRng(1));
}

function withStations(
  base: FactoryState,
  overrides: Record<number, { hasBottle: boolean; progress: number }>,
): FactoryState {
  return {
    ...base,
    stations: base.stations.map((st, idx) => {
      const patch = overrides[idx];
      return patch ? { ...st, ...patch } : st;
    }),
  };
}

describe("stationX, stationXById, and conveyorSegment", () => {
  it("centers all five STATIONS on x = 0 in order with 3.2 spacing", () => {
    expect(STATIONS.map((s) => s.id)).toEqual([
      "filler",
      "capper",
      "inspection",
      "packer",
      "palletizer",
    ]);
    const xs = STATIONS.map((_, i) => stationX(i));
    const sum = xs.reduce((acc, x) => acc + x, 0);
    expect(sum).toBeCloseTo(0, 10);
    expect(xs[0]).toBeCloseTo(-(xs[xs.length - 1] ?? 0), 10);
    expect(xs[2]).toBe(0);

    for (let i = 1; i < xs.length; i++) {
      const prev = xs[i - 1] ?? 0;
      const curr = xs[i] ?? 0;
      expect(curr).toBeGreaterThan(prev);
      expect(curr - prev).toBeCloseTo(STATION_SPACING, 10);
    }

    STATIONS.forEach((s, i) => {
      expect(stationXById(s.id)).toBe(stationX(i));
    });
  });

  it("places conveyor segments cleanly between adjacent stations", () => {
    for (let i = 0; i < STATIONS.length - 1; i++) {
      const seg = conveyorSegment(i);
      expect(seg.startX).toBeCloseTo(stationX(i) + STATION_HALF_SPAN, 10);
      expect(seg.endX).toBeCloseTo(stationX(i + 1) - STATION_HALF_SPAN, 10);
      expect(seg.length).toBeGreaterThan(0);
    }
  });
});

describe("bottleTargets", () => {
  it("returns no bottles when all stations and buffers are empty", () => {
    const state = emptyFactory();
    expect(bottleTargets(state)).toEqual([]);
  });

  it("places bottle stations at entry/exit and ignores palletizer and box buffer", () => {
    const base = emptyFactory();
    const state: FactoryState = {
      ...withStations(base, {
        0: { hasBottle: true, progress: 0 },
        2: { hasBottle: true, progress: 0.5 },
        3: { hasBottle: true, progress: 1 },
        4: { hasBottle: true, progress: 0.5 },
      }),
      buffers: [0, 0, 0, 3],
    };

    const targets = bottleTargets(state);
    expect(targets).toHaveLength(3);
    expect(targets[0]?.key).toBe("station-filler");
    expect(targets[0]?.x).toBeCloseTo(stationX(0) - STATION_HALF_SPAN, 10);
    expect(targets[0]?.y).toBe(BOTTLE_Y);
    expect(targets[0]?.z).toBe(0);

    expect(targets[1]?.key).toBe("station-inspection");
    expect(targets[1]?.x).toBeCloseTo(stationX(2), 10);
    expect(targets[1]?.y).toBe(BOTTLE_Y);
    expect(targets[1]?.z).toBe(0);

    expect(targets[2]?.key).toBe("station-packer");
    expect(targets[2]?.x).toBeCloseTo(stationX(3) + STATION_HALF_SPAN, 10);
    expect(targets[2]?.y).toBe(BOTTLE_Y);
    expect(targets[2]?.z).toBe(0);
  });

  it("clamps out-of-range station progress cleanly", () => {
    const state = withStations(emptyFactory(), {
      0: { hasBottle: true, progress: -0.5 },
      2: { hasBottle: true, progress: 1.5 },
    });

    const targets = bottleTargets(state);
    expect(targets[0]?.x).toBeCloseTo(stationX(0) - STATION_HALF_SPAN, 10);
    expect(targets[1]?.x).toBeCloseTo(stationX(2) + STATION_HALF_SPAN, 10);
  });

  it("places 4 bottles on a full bottle buffer segment from downstream end upstream", () => {
    const state: FactoryState = {
      ...emptyFactory(),
      buffers: [0, 4, 0, 0],
    };

    const targets = bottleTargets(state);
    expect(targets).toHaveLength(4);

    const seg = conveyorSegment(1);
    const keys = new Set(targets.map((t) => t.key));
    expect(keys.size).toBe(4);

    for (let k = 0; k < targets.length; k++) {
      const target = targets[k];
      expect(target).toBeDefined();
      if (!target) continue;
      expect(target.x).toBeGreaterThan(seg.startX);
      expect(target.x).toBeLessThan(seg.endX);
      expect(target.y).toBe(BOTTLE_Y);
      expect(target.z).toBe(0);
      if (k > 0) {
        const prev = targets[k - 1];
        expect(target.x).toBeLessThan(prev?.x ?? -Infinity);
      }
    }
  });

  it("caps buffer bottle count at 4 even if input exceeds BUFFER_CAPACITY", () => {
    const state: FactoryState = {
      ...emptyFactory(),
      buffers: [9, 0, 0, 0],
    };
    expect(bottleTargets(state)).toHaveLength(4);
  });

  it("keeps keys stable when buffers grow or station progress advances", () => {
    const oneInBuffer: FactoryState = {
      ...emptyFactory(),
      buffers: [1, 0, 0, 0],
    };
    const twoInBuffer: FactoryState = {
      ...emptyFactory(),
      buffers: [2, 0, 0, 0],
    };
    const firstBefore = bottleTargets(oneInBuffer)[0];
    const firstAfter = bottleTargets(twoInBuffer)[0];
    expect(firstAfter).toEqual(firstBefore);

    const early = withStations(emptyFactory(), {
      1: { hasBottle: true, progress: 0.2 },
    });
    const later = withStations(emptyFactory(), {
      1: { hasBottle: true, progress: 0.6 },
    });
    const earlyTarget = bottleTargets(early)[0];
    const laterTarget = bottleTargets(later)[0];
    expect(laterTarget?.key).toBe(earlyTarget?.key);
    expect(laterTarget?.x).toBeGreaterThan(earlyTarget?.x ?? -Infinity);
  });
});

describe("boxTargets", () => {
  it("places 0 to 3 boxes on the packer-to-palletizer belt in pick-to-packer order", () => {
    const empty = emptyFactory();
    expect(boxTargets(empty)).toEqual([]);

    const full: FactoryState = {
      ...empty,
      buffers: [0, 0, 0, BOX_BUFFER_CAPACITY],
    };
    const boxes = boxTargets(full);
    expect(boxes).toHaveLength(BOX_BUFFER_CAPACITY);
    expect(boxes[0]?.x).toBeCloseTo(BOX_PICK_X, 10);

    for (let k = 0; k < boxes.length; k++) {
      const box = boxes[k];
      expect(box).toBeDefined();
      if (!box) continue;
      expect(box.x - BOX_WIDTH / 2).toBeGreaterThanOrEqual(
        BOX_BELT_START_X - 1e-9,
      );
      expect(box.x + BOX_WIDTH / 2).toBeLessThanOrEqual(BOX_BELT_END_X + 1e-9);
      expect(box.y).toBe(BOX_BELT_Y);
      expect(box.z).toBe(0);
      if (k > 0) {
        const prev = boxes[k - 1];
        expect((prev?.x ?? 0) - box.x).toBeGreaterThanOrEqual(BOX_WIDTH);
      }
    }

    const capped = boxTargets({ ...empty, buffers: [0, 0, 0, 9] });
    expect(capped).toHaveLength(BOX_BUFFER_CAPACITY);
    expect(capped[0]).toEqual(boxes[0]);
  });
});

describe("computeOrthoZoom, robotPose, and forkliftPose", () => {
  it("fits desktop, phone 2:1, and tall 4:5 viewports", () => {
    const wide = computeOrthoZoom(960, 540);
    expect(960 / wide).toBeGreaterThanOrEqual(FIT_WIDTH - 1e-9);
    expect(540 / wide).toBeGreaterThanOrEqual(FIT_HEIGHT - 1e-9);

    const phone = computeOrthoZoom(360, 180);
    expect(360 / phone).toBeGreaterThanOrEqual(FIT_WIDTH - 1e-9);
    expect(180 / phone).toBeGreaterThanOrEqual(FIT_HEIGHT - 1e-9);

    const tall = computeOrthoZoom(360, 450);
    expect(360 / tall).toBeGreaterThanOrEqual(FIT_WIDTH - 1e-9);
    expect(450 / tall).toBeGreaterThanOrEqual(FIT_HEIGHT - 1e-9);
    expect(tall).toBeLessThan(wide);

    expect(computeOrthoZoom(0, 400)).toBe(1);
  });

  it("solves robot arm poses smoothly from home to pick, place, and back", () => {
    const home = robotPose(0, 0);
    expect(home.yaw).toBeCloseTo(Math.PI / 2, 10);
    expect(robotPose(1, 0)).toEqual(home);

    const pick = robotPose(PICK_PROGRESS, 0);
    expect(pick.yaw).toBeCloseTo(Math.PI, 10);

    for (let n = 0; n < PALLET_CAPACITY; n++) {
      const place = robotPose(PLACE_PROGRESS, n);
      expect(place.yaw).toBeCloseTo(0, 10);
      expect(Number.isFinite(place.upZ)).toBe(true);
      expect(Number.isFinite(place.foreZ)).toBe(true);
      expect(Number.isFinite(place.wristZ)).toBe(true);
    }

    const ik = solveArm(1.2, 0, { upZ: 0, foreZ: 0, wristZ: 0 });
    expect(ik.foreZ).toBeLessThan(0);
    expect(ik.wristZ).toBeCloseTo(-ik.foreZ - ik.upZ, 10);
  });

  it("drives forklift in, lifts full pallet, swaps off-screen, lowers empty, and reverses out", () => {
    const idle = forkliftPose(2, false);
    expect(idle.visible).toBe(false);
    expect(idle.palletX).toBe(PALLET_X);

    expect(forkliftPose(0, true).x).toBeCloseTo(FORKLIFT_HOME_X, 10);
    const lifting = forkliftPose(2.4, true);
    expect(lifting.x).toBeCloseTo(FORKLIFT_AT_X, 10);
    expect(lifting.lift).toBeGreaterThan(0);
    expect(lifting.palletFull).toBe(true);

    const turning = forkliftPose(4.6, true);
    expect(turning.x).toBeCloseTo(FORKLIFT_OUT_X, 10);
    expect(turning.palletFull).toBe(false);

    const lowered = forkliftPose(6.8, true);
    expect(lowered.x).toBeCloseTo(FORKLIFT_AT_X, 10);
    expect(lowered.lift).toBeCloseTo(0, 10);
    expect(lowered.palletX).toBeCloseTo(PALLET_X, 10);
    expect(lowered.palletFull).toBe(false);

    const end = forkliftPose(FORKLIFT_CYCLE_SECONDS, true);
    expect(end.x).toBeCloseTo(FORKLIFT_HOME_X, 10);
    expect(end.palletX).toBeCloseTo(PALLET_X, 10);
  });
});
