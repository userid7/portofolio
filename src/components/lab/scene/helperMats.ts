import * as T from "three";
import type { HelperBubbleKind } from "./helperPose";
import type { WorkerTheme } from "./workerRig";

const TWO_PI = Math.PI * 2;
const PALETTE = {
  light: {
    floor: "#f4f4f2",
    edge: "#111111",
    desk: "#e3e3e0",
    body: "#ffffff",
    shadow: 0.13,
  },
  dark: {
    floor: "#181818",
    edge: "#a3a3a0",
    desk: "#222222",
    body: "#2a2a2a",
    shadow: 0.35,
  },
} as const;

function drawHelperTex(
  kind: HelperBubbleKind,
  { floor, edge }: (typeof PALETTE)[WorkerTheme],
) {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = floor;
    g.strokeStyle = edge;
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
    if (kind === "talk") {
      g.lineCap = "round";
      g.lineWidth = 9;
      for (const [y, w] of [
        [48, 70],
        [68, 82],
        [88, 50],
      ] as const) {
        g.beginPath();
        g.moveTo(39, y);
        g.lineTo(39 + w, y);
        g.stroke();
      }
    } else if (kind.startsWith("d")) {
      const count = Number(kind[1]);
      for (let k = 0; k < count; k++) {
        g.beginPath();
        g.arc(52 + k * 28, 68, 9, 0, TWO_PI);
        g.fill();
      }
    } else {
      g.font = '600 84px "Schibsted Grotesk", system-ui, sans-serif';
      g.fillText("z", 80, 70);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawGlowTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, "rgba(242, 194, 0, 0.36)");
    grad.addColorStop(0.55, "rgba(242, 194, 0, 0.16)");
    grad.addColorStop(1, "rgba(242, 194, 0, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/** Theme-matched materials and textures for the AI helper, its desk, and floor job glow. */
export function createHelperMats(theme: WorkerTheme) {
  const p = PALETTE[theme];
  const basic = (color: string, side: T.Side = T.FrontSide) =>
    new T.MeshBasicMaterial({ color, side });
  const std = (color: string) =>
    new T.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.04 });
  const tex: Record<HelperBubbleKind, T.CanvasTexture> = {
    d1: drawHelperTex("d1", p),
    d2: drawHelperTex("d2", p),
    d3: drawHelperTex("d3", p),
    talk: drawHelperTex("talk", p),
    z: drawHelperTex("z", p),
  };
  const glowTex = drawGlowTex();
  const mats = {
    flat: basic(p.floor),
    line: basic(p.edge, T.BackSide),
    ink: basic(p.edge, T.DoubleSide),
    edge: new T.LineBasicMaterial({ color: p.edge }),
    desk: std(p.desk),
    body: std(p.body),
    shadow: new T.MeshBasicMaterial({
      color: "#000000",
      transparent: true,
      opacity: p.shadow,
      depthWrite: false,
    }),
    say: new T.SpriteMaterial({
      map: tex.talk,
      transparent: true,
      depthTest: false,
    }),
    glow: new T.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    glowRing: new T.MeshBasicMaterial({
      color: "#f2c200",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  };
  return {
    ...mats,
    tex,
    dispose: () => {
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(tex).forEach((t) => t.dispose());
      glowTex.dispose();
    },
  };
}

export type HelperMats = ReturnType<typeof createHelperMats>;
