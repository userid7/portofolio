import { describe, expect, it } from "vitest";
import { THRESHOLDS } from "../../../lib/lab/detector";
import {
  HEAT_LINE_COUNT,
  HEAT_LOOP_SECONDS,
  JOLT_AMP,
  JOLT_DURATION,
  MAX_HEAT_TINT,
  MAX_SHAKE_AMP,
  heatLinePhase,
  heatTintFactor,
  joltAmplitude,
  shakeAmplitude,
  shakeOffset,
  showHeatLines,
} from "./stationFx";

describe("shakeAmplitude", () => {
  it("is 0 at or below zVib = 1, grows monotonically, and caps at 0.035", () => {
    expect(shakeAmplitude(-2, null)).toBe(0);
    expect(shakeAmplitude(0, null)).toBe(0);
    expect(shakeAmplitude(1, null)).toBe(0);

    let prev = shakeAmplitude(1, null);
    for (const z of [2, 3, 4, 5, 6, 7]) {
      const amp = shakeAmplitude(z, null);
      expect(amp).toBeGreaterThan(prev);
      prev = amp;
    }

    expect(shakeAmplitude(7, null)).toBeCloseTo(MAX_SHAKE_AMP, 10);
    expect(shakeAmplitude(15, null)).toBe(0.035);
  });

  it("returns 0 when tripped, under repair, or jammed", () => {
    expect(shakeAmplitude(10, "tripped")).toBe(0);
    expect(shakeAmplitude(10, "repair")).toBe(0);
    expect(shakeAmplitude(10, "jam")).toBe(0);
  });
});

describe("heatTintFactor and heat lines", () => {
  it("keeps tint at 0 below zTemp = 1, grows monotonically, and caps at 0.35", () => {
    expect(heatTintFactor(0)).toBe(0);
    expect(heatTintFactor(1)).toBe(0);

    const warn = heatTintFactor(THRESHOLDS.drifting);
    const fault = heatTintFactor(THRESHOLDS.faulty);
    expect(warn).toBeGreaterThan(0);
    expect(fault).toBeGreaterThan(warn);
    expect(heatTintFactor(7)).toBeCloseTo(MAX_HEAT_TINT, 10);
    expect(heatTintFactor(20)).toBe(0.35);
  });

  it("shows heat lines only at warning temperature or above when motion is allowed", () => {
    expect(showHeatLines(THRESHOLDS.drifting - 0.1, true)).toBe(false);
    expect(showHeatLines(THRESHOLDS.drifting, true)).toBe(true);
    expect(showHeatLines(THRESHOLDS.faulty, true)).toBe(true);
    expect(showHeatLines(THRESHOLDS.faulty, false)).toBe(false);
  });

  it("staggers three 1.2 s heat lines and fades in and out over each rise", () => {
    const p0 = heatLinePhase(0, 0);
    const p1 = heatLinePhase(0, 1);
    const p2 = heatLinePhase(0, 2);
    expect(p0.progress).toBeCloseTo(0, 10);
    expect(p0.opacity).toBeCloseTo(0, 10);
    expect(p1.progress).toBeCloseTo(1 / HEAT_LINE_COUNT, 10);
    expect(p2.progress).toBeCloseTo(2 / HEAT_LINE_COUNT, 10);

    const peak = heatLinePhase(HEAT_LOOP_SECONDS * 0.5, 0);
    expect(peak.progress).toBeCloseTo(0.5, 10);
    expect(peak.opacity).toBeCloseTo(1, 10);
    expect(heatLinePhase(HEAT_LOOP_SECONDS, 0).progress).toBeCloseTo(0, 10);
  });
});

describe("joltAmplitude and shakeOffset", () => {
  it("decays jolt linearly from 0.06 to 0 by 0.5 s", () => {
    expect(joltAmplitude(-0.1)).toBe(0);
    expect(joltAmplitude(0)).toBeCloseTo(JOLT_AMP, 10);
    expect(joltAmplitude(0.25)).toBeCloseTo(JOLT_AMP * 0.5, 10);
    expect(joltAmplitude(0.25)).toBeGreaterThan(joltAmplitude(0.4));
    expect(joltAmplitude(JOLT_DURATION)).toBe(0);
    expect(joltAmplitude(1.2)).toBe(0);
  });

  it("writes zero offset for zero amplitude and bounded sin offsets otherwise", () => {
    const out: [number, number] = [1, 1];
    expect(shakeOffset(0, 3.5, out)).toEqual([0, 0]);
    const [dx, dz] = shakeOffset(0.035, 0.7, out);
    expect(Math.abs(dx)).toBeLessThanOrEqual(0.035);
    expect(Math.abs(dz)).toBeLessThanOrEqual(0.035);
    expect(dx).toBeCloseTo(0.035 * Math.sin(0.7 * 53), 10);
    expect(dz).toBeCloseTo(0.035 * Math.sin(0.7 * 61 + 1), 10);
  });
});
