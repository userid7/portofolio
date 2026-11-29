/** Copy for The Lab section. The demo itself lives in src/components/lab. */
export const lab = {
  title: "A small factory you can break",
  note: "Everything here is simulated in your browser. No real machines, and nothing is sent anywhere.",
  intro:
    "A five-station bottling line with a tiny anomaly detector on every machine. Pick a station, inject a fault, and watch the line back up, the detector raise an alarm and the machine trip. Then send a repair.",
  /** Text alternative for the 3D view and the 2D fallback drawing. */
  diagramDescription:
    "A drawing of a bottling line: infeed conveyor, filler, capper, vision inspection with a reject bin, and case packer, with bottles moving between them and a status light on each station.",
  whyTitle: "Why a small model",
  why: [
    "The detector learns each machine's normal readings from 60 healthy samples and keeps 6 numbers per machine, so it fits on the device next to the machine.",
    "It keeps working when the network does not, and it can check every reading instead of a sample.",
    "Its alarms are explainable: each one says which sensor moved and by how much.",
  ],
};
