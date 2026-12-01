import * as T from "three";

export type WorkerTheme = "light" | "dark";
export type BubbleKind = "?" | "!" | "!!";
type Slot = "flat" | "line" | "ink" | "edge" | "shadow";

export const WORKER_SCALE = 0.85;
export const WALKWAY_Z = 1.25;
/** Hand scale for raised arms, long enough to read at the Lab camera distance. */
const RAISED_ARM = 1.8;

const { PI, sin, cos, abs, sqrt } = Math;
const NOOP: T.Object3D["raycast"] = () => {};
const PALETTE = {
  light: { floor: "#f4f4f2", edge: "#111111", shadow: 0.13 },
  dark: { floor: "#181818", edge: "#a3a3a0", shadow: 0.35 },
} as const;

function drawTex(
  kind: BubbleKind | "drop",
  { floor, edge }: (typeof PALETTE)[WorkerTheme],
) {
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
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Theme-matched materials and canvas textures for the worker rig. */
export function createWorkerMats(theme: WorkerTheme) {
  const p = PALETTE[theme];
  const basic = (color: string, side: T.Side = T.FrontSide) =>
    new T.MeshBasicMaterial({ color, side });
  const tex = {
    "?": drawTex("?", p),
    "!": drawTex("!", p),
    "!!": drawTex("!!", p),
    drop: drawTex("drop", p),
  };
  const sprite = (map: T.Texture) =>
    new T.SpriteMaterial({ map, transparent: true, depthTest: false });
  const mats = {
    flat: basic(p.floor),
    line: basic(p.edge, T.BackSide),
    ink: basic(p.edge, T.DoubleSide),
    edge: new T.LineBasicMaterial({ color: p.edge }),
    shadow: new T.MeshBasicMaterial({
      color: "#000000",
      transparent: true,
      opacity: p.shadow,
      depthWrite: false,
    }),
    say: sprite(tex["?"]),
    drop: sprite(tex.drop),
  };
  return {
    ...mats,
    tex,
    dispose: () => {
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(tex).forEach((t) => t.dispose());
    },
  };
}

export type WorkerMats = ReturnType<typeof createWorkerMats>;

/** Build the line-drawn worker geometry hierarchy with no-op raycasting. */
export function buildWorkerRig() {
  const slots: [T.Mesh | T.LineSegments, Slot][] = [];
  const scene = new T.Group();
  const root = new T.Group();
  const body = new T.Group();
  root.scale.setScalar(WORKER_SCALE);
  root.position.set(0, 0, WALKWAY_Z);
  root.add(body);
  scene.add(root);

  const add = (g: T.BufferGeometry, slot: Slot, p: T.Object3D = body) => {
    const m = new T.Mesh(g);
    p.add(m);
    slots.push([m, slot]);
    return m;
  };
  /** Flat fill plus a slightly larger back-face copy that reads as the outline. */
  const outlined = (
    g: T.BufferGeometry,
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = add(g, "flat", p);
    add(g, "line", m).scale.set(x, y, z);
    return m;
  };
  /** Flat fill plus crease edges drawn as lines. */
  const edged = (g: T.BufferGeometry, p: T.Object3D) => {
    const m = add(g, "flat", p);
    const l = new T.LineSegments(new T.EdgesGeometry(g, 20));
    m.add(l);
    slots.push([l, "edge"]);
    return m;
  };

  const r = 0.3;
  const by = 0.32;
  const hr = 0.215;
  const hh = 0.17;
  const ballG = new T.SphereGeometry(1, 32, 24);
  const grow = 1 + 0.018 / r;
  const ball = outlined(ballG, body, grow, grow, grow);
  ball.position.set(0, by, 0);
  ball.scale.setScalar(r);

  const fz = (dx: number, dy: number) =>
    sqrt(r * r - dx * dx - dy * dy) + 0.004;
  for (const s of [-1, 1] as const) {
    const e = add(ballG, "ink");
    e.position.set(s * r * 0.3, by + r * 0.18, fz(r * 0.3, r * 0.18));
    e.scale.set(r * 0.1, r * 0.15, r * 0.06);
  }
  const sm = add(new T.TorusGeometry(r * 0.17, r * 0.03, 6, 20, PI), "ink");
  sm.position.set(0, by - r * 0.08, fz(0, r * 0.08));
  sm.rotation.z = PI;

  const hat = new T.Group();
  hat.position.set(0, 0.56, 0);
  body.add(hat);
  const shell = new T.SphereGeometry(1, 32, 16, 0, 2 * PI, 0, PI / 2);
  outlined(shell, hat, 1.08, 1.1, 1.08).scale.set(hr, hh, hr * 1.08);
  const rg = outlined(
    new T.TorusGeometry(1, 0.11, 8, 40, PI),
    hat,
    1.04,
    1.04,
    1.35,
  );
  rg.rotation.y = PI / 2;
  rg.scale.set(hr * 1.08, hh + 0.006, 0.17);
  const br = edged(
    new T.CylinderGeometry(hr + 0.035, hr + 0.035, 0.012, 40),
    hat,
  );
  br.position.y = 0.004;
  br.scale.z = 1.08;
  const peak = new T.Shape();
  peak.absellipse(0, 0, 0.19, 0.14, 0, PI, false);
  const pk = edged(
    new T.ExtrudeGeometry(peak, {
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
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(0, 0, 0),
      new T.Vector3(s * 0.22 * 0.28, -0.11, 0),
      new T.Vector3(0, -0.22, 0),
    );
    add(new T.TubeGeometry(curve, 12, 0.012, 6, false), "ink", hand);
    body.add(pivot);
    return { pivot, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const hammer = new T.Group();
  hammer.position.set(0, -0.23, 0);
  hammer.visible = false;
  armR.hand.add(hammer);
  const handle = add(
    new T.CylinderGeometry(0.018, 0.018, 0.3, 8),
    "ink",
    hammer,
  );
  handle.position.z = 0.12;
  handle.rotation.x = PI / 2;
  add(new T.BoxGeometry(0.16, 0.08, 0.08), "ink", hammer).position.z = 0.27;

  const drop = new T.Sprite();
  const say = new T.Sprite();
  drop.scale.set(0.13, 0.13, 1);
  say.position.y = 1.08;
  say.scale.set(0.6, 0.6, 1);
  drop.renderOrder = say.renderOrder = 9;
  drop.visible = say.visible = false;
  root.add(drop, say);

  const shadow = add(
    new T.CircleGeometry(0.26 * WORKER_SCALE, 24),
    "shadow",
    scene,
  );
  shadow.rotation.x = -PI / 2;
  shadow.position.set(0, 0.004, WALKWAY_Z);
  shadow.renderOrder = 1;

  const sparkG = new T.BoxGeometry(0.042, 0.042, 0.042);
  const sparks = Array.from({ length: 6 }, () =>
    Object.assign(add(sparkG, "ink", scene), { visible: false }),
  );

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
    shadow,
    sparks,
    applyMats: (m: WorkerMats) => {
      slots.forEach(([o, k]) => (o.material = m[k]));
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
    dispose: () =>
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments)
          o.geometry.dispose();
      }),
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

/** Stretch both arms up to the given shoulder rotations. */
export function raiseArms(rig: WorkerRig, left: number, right: number) {
  rig.armL.hand.scale.y = rig.armR.hand.scale.y = RAISED_ARM;
  rig.armL.pivot.rotation.z = left;
  rig.armR.pivot.rotation.z = right;
}

/** Swing the hammer arm and emit 6 edge-coloured sparks on the downstroke. */
export function swingPose(
  rig: WorkerRig,
  t: number,
  f: number,
  amp: number,
  y: number,
  x: number,
  z: number,
) {
  const s = sin(t * f);
  rig.armR.pivot.rotation.x = -1.55 - amp * s;
  rig.sparks.forEach((m, k) => {
    m.visible = s < -0.55;
    m.position.set(
      x + 0.22 * sin(k * 2.1 + t * 7),
      (y + 0.1 * cos(k * 1.7 + t * 5)) * WORKER_SCALE,
      z,
    );
  });
}
