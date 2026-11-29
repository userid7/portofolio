/** Copy for The Lab (section 03). The demo itself lives in src/components/lab. */
export const lab = {
  intro:
    "Three simulated machines and one very small anomaly detector. Pick a fault, then choose a machine to inject it and watch the detector react.",
  /** Text alternative for the production line drawing. */
  diagramDescription:
    "A production line drawing: a motor, a pump and a conveyor connected in a row, each with a status marker.",
  simulated:
    "All data on this panel is simulated in your browser. No real machines, and nothing is sent anywhere.",
  why: [
    "A model this small runs on the device next to the machine, so it keeps working when the network does not.",
    "It answers in microseconds and costs nothing per prediction, so it can check every reading instead of a sample.",
    "It is only averages and deviations, so an engineer on the floor can see exactly why it raised an alarm.",
  ],
};
