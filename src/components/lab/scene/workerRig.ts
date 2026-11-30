import * as THREE from "three";

export type WorkerTheme = "light" | "dark";
export type BubbleKind = "?" | "!" | "!!";

export const WORKER_SCALE = 0.85;
export const WALKWAY_Z = 1.25;

const { PI, sin, cos, abs, sqrt } = Math;
const NOOP: THREE.Object3D["raycast"] = () => {};
const PALETTE = {
  light: { floor: "#f4f4f2", edge: "#111111", shadow: 0.13 },
  dark: { floor: "#181818", edge: "#a3a3a0", shadow: 0.35 },
} as const;

function drawTex(kind: BubbleKind | "drop", floor: string, edge: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = floor;
    g.strokeStyle = edge;
    if (kind === "drop") {
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(80, 16);
      g.bezierCurveTo(98, 56, 124, 78, 124, 104);
      g.arc(80, 104, 44, 0, PI);
      g.bezierCurveTo(36, 78, 62, 56, 80, 16);
      g.fill();
      g.stroke();
    } else {
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(14, 12, 132, 108, 34);
      g.moveTo(66, 118);
      g.lineTo(80, 146);
      g.lineTo(94, 118);
      g.fill();
      g.stroke();
      g.fillStyle = floor;
      g.fillRect(64, 112, 32, 9);
      g.fillStyle = edge;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const size = kind.length > 1 ? 62 : 84;
      g.font = `600 ${size}px "Schibsted Grotesk", system-ui, sans-serif`;
      g.fillText(kind, 80, 70);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Theme-matched materials and canvas textures for the worker rig. */
export function createWorkerMats(theme: WorkerTheme) {
  const T = THREE;
  const p = PALETTE[theme];
  const flat = new T.MeshBasicMaterial({ color: p.floor });
  const line = new T.MeshBasicMaterial({ color: p.edge, side: T.BackSide });
  const ink = new T.MeshBasicMaterial({ color: p.edge, side: T.DoubleSide });
  const edge = new T.LineBasicMaterial({ color: p.edge });
  const shadow = new T.MeshBasicMaterial({
    color: "#000000",
    transparent: true,
    opacity: p.shadow,
    depthWrite: false,
  });
  const tex = {
    "?": drawTex("?", p.floor, p.edge),
    "!": drawTex("!", p.floor, p.edge),
    "!!": drawTex("!!", p.floor, p.edge),
    drop: drawTex("drop", p.floor, p.edge),
  };
  const spr = (map: THREE.Texture) =>
    new T.SpriteMaterial({ map, transparent: true, depthTest: false });
  const say = spr(tex["?"]);
  const drop = spr(tex.drop);
  const all = [flat, line, ink, edge, shadow, say, drop];
  return {
    flat,
    line,
    ink,
    edge,
    shadow,
    tex,
    say,
    drop,
    dispose: () => {
      all.forEach((m) => m.dispose());
      Object.values(tex).forEach((t) => t.dispose());
    },
  };
}

export type WorkerMats = ReturnType<typeof createWorkerMats>;

/** Build the line-drawn worker geometry hierarchy with no-op raycasting. */
export function buildWorkerRig() {
  const T = THREE;
  const geos: THREE.BufferGeometry[] = [];
  const track = <G extends THREE.BufferGeometry>(g: G) => {
    geos.push(g);
    return g;
  };
  const flatM: THREE.Mesh[] = [];
  const lineM: THREE.Mesh[] = [];
  const inkM: THREE.Mesh[] = [];
  const edgeL: THREE.LineSegments[] = [];
  const scene = new T.Group();
  const root = new T.Group();
  const body = new T.Group();
  root.scale.setScalar(WORKER_SCALE);
  root.position.set(0, 0, WALKWAY_Z);
  root.add(body);
  scene.add(root);

  const add = (
    g: THREE.BufferGeometry,
    b: THREE.Mesh[],
    p: THREE.Object3D = body,
  ) => {
    const m = new T.Mesh(g);
    p.add(m);
    b.push(m);
    return m;
  };
  const edged = (g: THREE.BufferGeometry, p: THREE.Object3D) => {
    const m = add(track(g), flatM, p);
    const l = new T.LineSegments(track(new T.EdgesGeometry(g, 20)));
    m.add(l);
    edgeL.push(l);
    return m;
  };

  const r = 0.3;
  const by = 0.32;
  const hr = 0.215;
  const hh = 0.17;
  const ballG = track(new T.SphereGeometry(1, 32, 24));
  const ball = add(ballG, flatM);
  ball.position.set(0, by, 0);
  ball.scale.setScalar(r);
  add(ballG, lineM, ball).scale.setScalar(1 + 0.018 / r);

  const fz = (dx: number, dy: number) =>
    sqrt(r * r - dx * dx - dy * dy) + 0.004;
  for (const s of [-1, 1] as const) {
    const e = add(ballG, inkM);
    e.position.set(s * r * 0.3, by + r * 0.18, fz(r * 0.3, r * 0.18));
    e.scale.set(r * 0.1, r * 0.15, r * 0.06);
  }
  const smG = track(new T.TorusGeometry(r * 0.17, r * 0.03, 6, 20, PI));
  const sm = add(smG, inkM);
  sm.position.set(0, by - r * 0.08, fz(0, r * 0.08));
  sm.rotation.z = PI;

  const hat = new T.Group();
  hat.position.set(0, 0.56, 0);
  body.add(hat);
  const shG = track(new T.SphereGeometry(1, 32, 16, 0, 2 * PI, 0, PI / 2));
  const sh = add(shG, flatM, hat);
  sh.scale.set(hr, hh, hr * 1.08);
  add(shG, lineM, sh).scale.set(1.08, 1.1, 1.08);
  const rgG = track(new T.TorusGeometry(1, 0.11, 8, 40, PI));
  const rg = add(rgG, flatM, hat);
  rg.rotation.y = PI / 2;
  rg.scale.set(hr * 1.08, hh + 0.006, 0.17);
  add(rgG, lineM, rg).scale.set(1.04, 1.04, 1.35);
  const br = edged(
    new T.CylinderGeometry(hr + 0.035, hr + 0.035, 0.012, 40),
    hat,
  );
  br.position.y = 0.004;
  br.scale.z = 1.08;
  const pkS = new T.Shape();
  pkS.absellipse(0, 0, 0.19, 0.14, 0, PI, false);
  const pk = edged(
    new T.ExtrudeGeometry(pkS, {
      depth: 0.014,
      bevelEnabled: false,
      curveSegments: 24,
    }),
    hat,
  );
  pk.position.set(0, 0.012, hr * 1.08 - 0.03);
  pk.rotation.x = PI / 2;

  const makeArm = (s: -1 | 1) => {
    const pivot = new T.Group();
    pivot.position.set(s * 0.29, 0.3, 0);
    const hand = new T.Group();
    hand.rotation.z = s * 0.5;
    pivot.add(hand);
    const c = new T.QuadraticBezierCurve3(
      new T.Vector3(0, 0, 0),
      new T.Vector3(s * 0.22 * 0.28, -0.11, 0),
      new T.Vector3(0, -0.22, 0),
    );
    add(track(new T.TubeGeometry(c, 12, 0.012, 6, false)), inkM, hand);
    body.add(pivot);
    return { pivot, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const hammer = new T.Group();
  hammer.position.set(0, -0.23, 0);
  hammer.visible = false;
  armR.hand.add(hammer);
  const hnd = add(
    track(new T.CylinderGeometry(0.018, 0.018, 0.3, 8)),
    inkM,
    hammer,
  );
  hnd.position.z = 0.12;
  hnd.rotation.x = PI / 2;
  add(track(new T.BoxGeometry(0.16, 0.08, 0.08)), inkM, hammer).position.z =
    0.27;

  const drop = new T.Sprite();
  const say = new T.Sprite();
  drop.scale.set(0.13, 0.13, 1);
  say.position.y = 1.08;
  say.scale.set(0.6, 0.6, 1);
  drop.renderOrder = say.renderOrder = 9;
  drop.visible = say.visible = false;
  root.add(drop, say);

  const shadow = new T.Mesh(
    track(new T.CircleGeometry(0.26 * WORKER_SCALE, 24)),
  );
  shadow.rotation.x = -PI / 2;
  shadow.position.set(0, 0.004, WALKWAY_Z);
  shadow.renderOrder = 1;
  scene.add(shadow);

  const spG = track(new T.BoxGeometry(0.042, 0.042, 0.042));
  const sparks = Array.from({ length: 6 }, () => {
    const m = add(spG, inkM, scene);
    m.visible = false;
    return m;
  });

  scene.traverse((o) => {
    o.raycast = NOOP;
  });
  return {
    scene,
    root,
    body,
    armL,
    armR,
    hammer,
    drop,
    say,
    shadow,
    sparks,
    applyMats: (m: WorkerMats) => {
      flatM.forEach((x) => (x.material = m.flat));
      lineM.forEach((x) => (x.material = m.line));
      inkM.forEach((x) => (x.material = m.ink));
      edgeL.forEach((x) => (x.material = m.edge));
      shadow.material = m.shadow;
      drop.material = m.drop;
      say.material = m.say;
    },
    resetPose: () => {
      root.position.y = 0;
      root.scale.setScalar(WORKER_SCALE);
      body.rotation.set(0, 0, 0);
      armL.pivot.rotation.set(0, 0, 0);
      armR.pivot.rotation.set(0, 0, 0);
      armL.hand.scale.y = armR.hand.scale.y = 1;
      hammer.visible = drop.visible = say.visible = false;
      drop.material.opacity = 1;
      sparks.forEach((m) => (m.visible = false));
    },
    setBubble: (m: WorkerMats, k: BubbleKind) => {
      if (say.material.map !== m.tex[k]) {
        say.material.map = m.tex[k];
        say.material.needsUpdate = true;
      }
      say.visible = true;
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

export type WorkerRig = ReturnType<typeof buildWorkerRig>;

/** Apply walking arm swing, vertical hop, and body tilt. */
export function walkPose(rig: WorkerRig, p: number, amp = 0.6, armAmp = 0.5) {
  rig.armL.pivot.rotation.x = -armAmp * sin(p);
  rig.armR.pivot.rotation.x = armAmp * sin(p);
  rig.root.position.y = 0.09 * amp * WORKER_SCALE * abs(sin(p));
  rig.body.rotation.z = 0.06 * sin(p);
}

/** Swing the hammer arm and emit 6 edge-coloured sparks on the downstroke. */
export function swingPose(
  rig: WorkerRig,
  t: number,
  f: number,
  amp: number,
  y: number,
  sx: number,
  dx: number,
  sz: number,
) {
  const s = sin(t * f);
  rig.armR.pivot.rotation.x = -1.55 - amp * s;
  rig.sparks.forEach((m, k) => {
    m.visible = s < -0.55;
    m.position.set(
      sx + dx + 0.22 * sin(k * 2.1 + t * 7),
      (y + 0.1 * cos(k * 1.7 + t * 5)) * WORKER_SCALE,
      sz,
    );
  });
}
