"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FactoryState } from "../../../lib/factory/factory";
import * as L from "./layout";

const TMP_MAT = new THREE.Matrix4();
const TMP_SET = new Set<string>();

interface Sim {
  pos: Map<string, [number, number, number]>;
  targets: readonly L.BottleTarget[];
  paused: boolean;
  synced: readonly L.BottleTarget[] | null;
}

function stepBottles(mesh: THREE.InstancedMesh, sim: Sim, alpha: number) {
  sim.synced = sim.targets;
  TMP_SET.clear();
  const count = Math.min(sim.targets.length, L.MAX_BOTTLES);
  for (let i = 0; i < count; i++) {
    const t = sim.targets[i];
    if (!t) continue;
    TMP_SET.add(t.key);
    let p = sim.pos.get(t.key);
    if (!p || alpha >= 1 || t.x < p[0] - 0.5)
      sim.pos.set(t.key, (p = [t.x, t.y, t.z]));
    else {
      p[0] += (t.x - p[0]) * alpha;
      p[1] += (t.y - p[1]) * alpha;
      p[2] += (t.z - p[2]) * alpha;
    }
    TMP_MAT.makeTranslation(p[0], p[1], p[2]);
    mesh.setMatrixAt(i, TMP_MAT);
  }
  for (const k of sim.pos.keys()) if (!TMP_SET.has(k)) sim.pos.delete(k);
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

type Props = { state: FactoryState; paused: boolean };

/** Instanced bottles easing smoothly toward their current simulation targets. */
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
  const simRef = useRef<Sim>({ pos: new Map(), targets, paused, synced: null });

  useEffect(() => {
    const sim = simRef.current;
    sim.targets = targets;
    sim.paused = paused;
    const mesh = meshRef.current;
    if (!mesh) return;
    if (sim.synced === null && !paused) mesh.count = 0;
    if (!paused || sim.synced === targets) return;
    stepBottles(mesh, sim, 1);
    invalidate();
  }, [targets, paused, invalidate]);

  useFrame((_, d) => {
    const { current: sim } = simRef;
    if (!sim.paused && meshRef.current)
      stepBottles(meshRef.current, sim, 1 - Math.exp(-Math.min(d, 0.1) * 20));
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geo, mat, L.MAX_BOTTLES]}
      frustumCulled={false}
    />
  );
}
