"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TICK_SECONDS, type FactoryState } from "../../../lib/factory/factory";
import * as L from "./layout";

const TMP_MAT = new THREE.Matrix4();
const TMP_SET = new Set<string>();

type Vec3Tuple = [number, number, number];

interface Sim {
  pos: Map<string, Vec3Tuple>;
  start: Map<string, Vec3Tuple>;
  elapsed: number;
  targets: readonly L.BottleTarget[];
  paused: boolean;
  synced: readonly L.BottleTarget[] | null;
}

function setTuple(
  map: Map<string, Vec3Tuple>,
  key: string,
  x: number,
  y: number,
  z: number,
): Vec3Tuple {
  const existing = map.get(key);
  if (existing) {
    existing[0] = x;
    existing[1] = y;
    existing[2] = z;
    return existing;
  }
  const created: Vec3Tuple = [x, y, z];
  map.set(key, created);
  return created;
}

function syncTargets(sim: Sim, snap: boolean) {
  sim.synced = sim.targets;
  sim.elapsed = snap ? TICK_SECONDS : 0;
  TMP_SET.clear();
  const count = Math.min(sim.targets.length, L.MAX_BOTTLES);
  for (let i = 0; i < count; i++) {
    const t = sim.targets[i];
    if (!t) continue;
    TMP_SET.add(t.key);
    const cur = sim.pos.get(t.key);
    if (!cur || snap || t.x < cur[0] - 0.5) {
      setTuple(sim.pos, t.key, t.x, t.y, t.z);
      setTuple(sim.start, t.key, t.x, t.y, t.z);
    } else {
      setTuple(sim.start, t.key, cur[0], cur[1], cur[2]);
    }
  }
  for (const k of sim.pos.keys()) {
    if (!TMP_SET.has(k)) {
      sim.pos.delete(k);
      sim.start.delete(k);
    }
  }
}

function writeBottles(mesh: THREE.InstancedMesh, sim: Sim, alpha: number) {
  const count = Math.min(sim.targets.length, L.MAX_BOTTLES);
  let written = 0;
  for (let i = 0; i < count; i++) {
    const t = sim.targets[i];
    if (!t) continue;
    const s = sim.start.get(t.key);
    const p = sim.pos.get(t.key);
    if (!s || !p) continue;
    p[0] = s[0] + (t.x - s[0]) * alpha;
    p[1] = s[1] + (t.y - s[1]) * alpha;
    p[2] = s[2] + (t.z - s[2]) * alpha;
    TMP_MAT.makeTranslation(p[0], p[1], p[2]);
    mesh.setMatrixAt(written++, TMP_MAT);
  }
  mesh.count = written;
  mesh.instanceMatrix.needsUpdate = true;
}

type Props = { state: FactoryState; paused: boolean };

/** Instanced bottles moving linearly toward their current simulation targets over one tick. */
export function Bottles({ state, paused }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const targets = useMemo(() => L.bottleTargets(state), [state]);
  const r = L.BOTTLE_RADIUS;
  const geo = useMemo(
    () => new THREE.CylinderGeometry(r * 0.86, r, L.BOTTLE_HEIGHT, 10),
    [r],
  );
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#f2c200", roughness: 0.45 }),
    [],
  );

  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const simRef = useRef<Sim>({
    pos: new Map(),
    start: new Map(),
    elapsed: TICK_SECONDS,
    targets,
    paused,
    synced: null,
  });

  useEffect(() => {
    const sim = simRef.current;
    sim.targets = targets;
    sim.paused = paused;
    const mesh = meshRef.current;
    if (!mesh) return;
    if (paused) {
      if (sim.synced === targets && sim.elapsed >= TICK_SECONDS) return;
      syncTargets(sim, true);
      writeBottles(mesh, sim, 1);
      invalidate();
      return;
    }
    if (sim.synced !== targets) {
      const firstMount = sim.synced === null;
      syncTargets(sim, firstMount);
      writeBottles(mesh, sim, firstMount ? 1 : 0);
    }
  }, [targets, paused, invalidate]);

  useFrame((_, d) => {
    const { current: sim } = simRef;
    if (!sim.paused && meshRef.current) {
      sim.elapsed = Math.min(TICK_SECONDS, sim.elapsed + Math.min(d, 0.1));
      writeBottles(
        meshRef.current,
        sim,
        Math.min(1, sim.elapsed / TICK_SECONDS),
      );
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geo, mat, L.MAX_BOTTLES]}
      frustumCulled={false}
    />
  );
}
