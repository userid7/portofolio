import { describe, expect, it } from "vitest";
import {
  createFactory,
  STATIONS,
  type FactoryState,
} from "../../../lib/factory/factory";
import { createRng } from "../../../lib/lab/rng";
import {
  BOTTLE_Y,
  bottleTargets,
  caseStackCount,
  computeOrthoZoom,
  conveyorSegment,
  FIT_HEIGHT,
  FIT_WIDTH,
  MAX_CASE_STACK,
  STATION_HALF_SPAN,
  STATION_SPACING,
  stationX,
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

describe("stationX and conveyorSegment", () => {
  it("centers all STATIONS on x = 0 in order with 3.2 spacing", () => {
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

  it("places a station bottle at entry side for progress 0 and exit side for progress 1", () => {
    const base = emptyFactory();
    const state = withStations(base, {
      0: { hasBottle: true, progress: 0 },
      2: { hasBottle: true, progress: 0.5 },
      4: { hasBottle: true, progress: 1 },
    });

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

    expect(targets[2]?.key).toBe("station-palletizer");
    expect(targets[2]?.x).toBeCloseTo(stationX(4) + STATION_HALF_SPAN, 10);
    expect(targets[2]?.y).toBe(BOTTLE_Y);
    expect(targets[2]?.z).toBe(0);
  });

  it("clamps out-of-range station progress cleanly", () => {
    const state = withStations(emptyFactory(), {
      1: { hasBottle: true, progress: -0.5 },
      3: { hasBottle: true, progress: 1.5 },
    });

    const targets = bottleTargets(state);
    expect(targets[0]?.x).toBeCloseTo(stationX(1) - STATION_HALF_SPAN, 10);
    expect(targets[1]?.x).toBeCloseTo(stationX(3) + STATION_HALF_SPAN, 10);
  });

  it("places 4 bottles on a full buffer segment from downstream end upstream", () => {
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

describe("caseStackCount and computeOrthoZoom", () => {
  it("grows closed case stack slowly with packed count and caps at MAX_CASE_STACK", () => {
    expect(caseStackCount(0)).toBe(0);
    expect(caseStackCount(5)).toBe(0);
    expect(caseStackCount(6)).toBe(1);
    expect(caseStackCount(18)).toBe(3);
    expect(caseStackCount(1000)).toBe(MAX_CASE_STACK);
  });

  it("fits both 16:9 and 4:5 viewports and handles resize", () => {
    const wide = computeOrthoZoom(960, 540);
    expect(960 / wide).toBeGreaterThanOrEqual(FIT_WIDTH - 1e-9);
    expect(540 / wide).toBeGreaterThanOrEqual(FIT_HEIGHT - 1e-9);

    const tall = computeOrthoZoom(360, 450);
    expect(360 / tall).toBeGreaterThanOrEqual(FIT_WIDTH - 1e-9);
    expect(450 / tall).toBeGreaterThanOrEqual(FIT_HEIGHT - 1e-9);
    expect(tall).toBeLessThan(wide);

    expect(computeOrthoZoom(0, 400)).toBe(1);
  });
});
