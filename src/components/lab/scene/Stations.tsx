"use client";

import { Edges } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Fragment, useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  BOX_BUFFER_INDEX,
  STATION_IDS,
  type FactoryState,
  type StationId,
  type StopReason,
} from "../../../lib/factory/factory";
import { RobotPalletizer } from "./RobotPalletizer";
import * as L from "./layout";
import {
  JOLT_DURATION,
  applyHeatTint,
  applyStationHeatGroup,
  createHeatGroup,
  joltAmplitude,
  setHeatGroupMaterials,
  shakeAmplitude,
  shakeOffset,
  showHeatLines,
  stepHeatMaterials,
  type HeatPhase,
} from "./stationFx";
import {
  CAPPER_HEAD,
  CONVEYOR_PARTS,
  ENTRY_BELT_PARTS,
  IDX,
  LIGHT_MOUNT,
  LIGHT_Y,
  OUTFEED_BELT_PARTS,
  ROT_NEG_90,
  STATION_PARTS,
  createLongPress,
  createStationMats,
  createStationShared,
  lightMode,
  paintLight,
  type PartSpec,
  type Theme,
} from "./stationSpecs";

type Props = {
  state: FactoryState;
  paused: boolean;
  reduced?: boolean;
  selectedId: StationId | null;
  hoveredId?: StationId | null;
  theme: Theme;
  placedBoxRef: RefObject<boolean>;
  onSelect?: (id: StationId) => void;
  onHoverStation?: (id: StationId, over: boolean, x: number, y: number) => void;
  onMenuOpen?: (id: StationId, x: number, y: number) => void;
};

/** Pixels the pointer may travel between down and up and still count as a click, not an orbit drag. */
const CLICK_SLOP = 5;
const LONG_PRESS_MS = 500;
const NOOP: THREE.Object3D["raycast"] = () => {};
const TMP_OFF: [number, number] = [0, 0];
const TMP_PHASES: [HeatPhase, HeatPhase, HeatPhase] = [
  { progress: 0, opacity: 0 },
  { progress: 0, opacity: 0 },
  { progress: 0, opacity: 0 },
];

/** Five bottling stations, connecting conveyors, stack lights, malfunction FX, and selection ring. */
export function Stations({
  state,
  paused,
  reduced = false,
  selectedId,
  hoveredId = null,
  theme,
  placedBoxRef,
  onSelect,
  onHoverStation,
  onMenuOpen,
}: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const canvasEl = useThree((s) => s.gl.domElement);
  const longPress = useMemo(
    () => createLongPress(CLICK_SLOP, LONG_PRESS_MS),
    [],
  );

  useEffect(() => () => longPress.clear(), [longPress]);
  useEffect(() => () => void (canvasEl.style.cursor = ""), [canvasEl]);

  const pick = (id: StationId) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (longPress.consumeSuppressedClick()) return;
      if (e.delta <= CLICK_SLOP) onSelect?.(id);
    },
    onContextMenu: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      e.nativeEvent.preventDefault();
      longPress.handleContextMenu(e.delta, () =>
        onMenuOpen?.(id, e.nativeEvent.clientX, e.nativeEvent.clientY),
      );
    },
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      const {
        pointerType,
        pointerId,
        clientX: sx,
        clientY: sy,
      } = e.nativeEvent;
      longPress.startTouch(pointerType, pointerId, sx, sy, () =>
        onMenuOpen?.(id, sx, sy),
      );
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      canvasEl.style.cursor = "pointer";
      if (e.nativeEvent.pointerType !== "touch") {
        onHoverStation?.(
          id,
          true,
          e.nativeEvent.clientX,
          e.nativeEvent.clientY,
        );
      }
    },
    onPointerOut: () => {
      canvasEl.style.cursor = "";
      onHoverStation?.(id, false, 0, 0);
    },
  });
  const sh = useMemo(() => createStationShared(), []);
  const mats = useMemo(() => createStationMats(theme), [theme]);
  const heatGroups = useMemo(
    () =>
      Object.fromEntries(
        STATION_IDS.map((id) => [
          id,
          createHeatGroup(sh.heatGeo, sh.heatInitMat),
        ]),
      ) as Record<StationId, THREE.Group>,
    [sh],
  );
  const capperRef = useRef<THREE.Group>(null);
  const bodyRefs = useRef<Record<string, THREE.Group | null>>({});
  const heatRefs = useRef<Record<string, THREE.Group | null>>({});
  const stackRefs = useRef<Record<string, THREE.Group | null>>({});
  const fxRef = useRef<
    Record<StationId, { prevStop: StopReason | null; joltAge: number }>
  >({
    filler: { prevStop: null, joltAge: JOLT_DURATION },
    capper: { prevStop: null, joltAge: JOLT_DURATION },
    inspection: { prevStop: null, joltAge: JOLT_DURATION },
    packer: { prevStop: null, joltAge: JOLT_DURATION },
    palletizer: { prevStop: null, joltAge: JOLT_DURATION },
  });
  const simRef = useRef({ state, paused, reduced });

  useEffect(() => () => sh.dispose(), [sh]);
  useEffect(() => () => mats.all.forEach((m) => m.dispose()), [mats]);
  useEffect(() => {
    for (const id of STATION_IDS)
      setHeatGroupMaterials(heatGroups[id], mats.heat);
  }, [heatGroups, mats]);

  useEffect(() => {
    simRef.current = { state, paused, reduced };
    const noMotion = paused || reduced;
    for (const st of state.stations) {
      const id = st.spec.id;
      applyHeatTint(
        mats.bodyById[id],
        mats.baseColor,
        mats.faultColor,
        st.z.temperature,
      );
      const fx = fxRef.current[id];
      if (st.stopReason === "jam" && fx.prevStop !== "jam") {
        fx.joltAge = noMotion ? JOLT_DURATION : 0;
      } else if (st.stopReason !== "jam") {
        fx.joltAge = JOLT_DURATION;
      }
      fx.prevStop = st.stopReason;
      if (noMotion) {
        bodyRefs.current[id]?.position.set(0, 0, 0);
        applyStationHeatGroup(heatRefs.current[id], id, false, TMP_PHASES);
      }
      const grp = stackRefs.current[id];
      if (!grp) continue;
      const [idx, blink] = lightMode(st);
      for (const k of IDX) {
        if (k === idx && blink && !paused) continue;
        paintLight(grp, sh.segMats, k, idx === k ? 0 : 1);
      }
    }
    invalidate();
  }, [state, paused, reduced, selectedId, hoveredId, sh, mats, invalidate]);

  useFrame(({ clock }, delta) => {
    const { state: s, paused: p, reduced: r } = simRef.current;
    if (p) return;
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const on = t % 1 < 0.5 ? 0 : 1;
    if (!r) stepHeatMaterials(mats.heat, t, TMP_PHASES);
    for (const st of s.stations) {
      const id = st.spec.id;
      if (id === "capper" && st.flow === "running" && capperRef.current)
        capperRef.current.rotation.y += dt * 6;
      const [idx, blink] = lightMode(st);
      if (blink) paintLight(stackRefs.current[id], sh.segMats, idx, on);

      const body = bodyRefs.current[id];
      const hw = heatRefs.current[id];
      if (r) {
        body?.position.set(0, 0, 0);
        applyStationHeatGroup(hw, id, false, TMP_PHASES);
        continue;
      }
      const fx = fxRef.current[id];
      const vibAmp = shakeAmplitude(st.z.vibration, st.stopReason);
      let joltAmp = 0;
      if (st.stopReason === "jam" && fx.joltAge < JOLT_DURATION) {
        joltAmp = joltAmplitude(fx.joltAge);
        fx.joltAge += dt;
      }
      if (body) {
        shakeOffset(Math.max(vibAmp, joltAmp), t, TMP_OFF);
        body.position.x = TMP_OFF[0];
        body.position.z = TMP_OFF[1];
      }
      applyStationHeatGroup(
        hw,
        id,
        showHeatLines(st.z.temperature, true),
        TMP_PHASES,
      );
    }
  });

  const parts = (
    specs: readonly PartSpec[],
    stationId?: StationId,
    noHit = false,
  ) => {
    const bodyMat = stationId ? mats.bodyById[stationId] : mats.conveyorBody;
    return specs.map(([k, r, d, pos, rot, thr = 15], i) => {
      const mat = r === 0 ? bodyMat : r === 1 ? mats.secondary : mats.pole;
      return (
        <mesh
          key={i}
          geometry={sh.geom(k, d)}
          material={mat}
          position={pos}
          rotation={rot}
          raycast={noHit ? NOOP : undefined}
        >
          {thr < 80 && (
            <Edges
              color={mats.edge}
              threshold={thr}
              raycast={noHit ? NOOP : undefined}
            />
          )}
        </mesh>
      );
    });
  };

  const stack = (id: StationId) => {
    const { pos, h } = LIGHT_MOUNT[id];
    const pm = mats.edgeMat;
    return (
      <group position={pos} ref={(g) => void (stackRefs.current[id] = g)}>
        <mesh geometry={sh.pole} material={pm} position={[0, h / 2, 0]} />
        {IDX.map((k) => (
          <mesh
            key={k}
            geometry={sh.seg}
            material={sh.segMats[k][1]}
            position={[0, h + LIGHT_Y[k], 0]}
          />
        ))}
        <mesh geometry={sh.cap} material={pm} position={[0, h + 0.295, 0]} />
      </group>
    );
  };

  const selIdx = state.stations.findIndex((s) => s.spec.id === selectedId);
  const hovIdx =
    hoveredId && hoveredId !== selectedId
      ? state.stations.findIndex((s) => s.spec.id === hoveredId)
      : -1;

  return (
    <group>
      <group position={[L.ENTRY_BELT_CENTER_X, 0, 0]}>
        {parts(ENTRY_BELT_PARTS, undefined, true)}
      </group>
      {state.stations.map(({ spec: { id } }, i) => (
        <Fragment key={id}>
          {i < state.stations.length - 1 && (
            <group
              position={[
                i === BOX_BUFFER_INDEX
                  ? L.BOX_BELT_CENTER_X
                  : L.conveyorSegment(i).centerX,
                0,
                0,
              ]}
            >
              {parts(
                i === BOX_BUFFER_INDEX ? OUTFEED_BELT_PARTS : CONVEYOR_PARTS,
                undefined,
                true,
              )}
            </group>
          )}
          <group position={[L.stationX(i), 0, 0]} {...pick(id)}>
            {id === "palletizer" ? (
              <>
                {parts(STATION_PARTS.palletizer, id)}
                <RobotPalletizer
                  state={state}
                  paused={paused}
                  reduced={reduced}
                  mats={mats}
                  armRef={(g) => void (bodyRefs.current[id] = g)}
                  placedBoxRef={placedBoxRef}
                />
              </>
            ) : (
              <group ref={(g) => void (bodyRefs.current[id] = g)}>
                {parts(STATION_PARTS[id], id)}
                {id === "capper" && (
                  <group ref={capperRef} position={[0, 1.12, 0]}>
                    {parts(CAPPER_HEAD, id)}
                  </group>
                )}
              </group>
            )}
            {stack(id)}
            <group ref={(g) => void (heatRefs.current[id] = g)} visible={false}>
              <primitive object={heatGroups[id]} dispose={null} />
            </group>
          </group>
        </Fragment>
      ))}
      {hovIdx >= 0 && (
        <mesh
          geometry={sh.ring}
          material={sh.hoverRingMat}
          position={[L.stationX(hovIdx), 0.005, 0]}
          rotation={ROT_NEG_90}
          raycast={NOOP}
        />
      )}
      {selIdx >= 0 && (
        <mesh
          geometry={sh.ring}
          material={sh.ringMat}
          position={[L.stationX(selIdx), 0.006, 0]}
          rotation={ROT_NEG_90}
          raycast={NOOP}
        />
      )}
    </group>
  );
}
