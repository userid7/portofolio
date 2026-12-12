import {
  explainStation,
  type FactoryState,
  type StationState,
} from "../factory/factory";

export const SUGGESTED = [
  "Why did the line stop?",
  "Which station is closest to failing?",
  "Slow the line to 80%",
] as const;

export const OFFLINE_LABEL = "Offline answer: the AI is resting.";

export type WakeCode = "daily_limit" | "quota";

const LA_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function stopDescription(st: StationState): string {
  if (st.stopReason === "repair") return `${st.spec.name} is under repair.`;
  if (st.stopReason === "tripped")
    return `${st.spec.name} stopped itself for safety.`;
  return `${st.spec.name} is stopped by a jam.`;
}

function describeStop(state: FactoryState): string {
  const stopped = state.stations.filter(
    (st) => st.flow === "stopped" || st.stopReason !== null,
  );
  if (stopped.length > 0) return stopped.map(stopDescription).join(" ");
  const flagged = state.stations.filter((st) => st.status !== "healthy");
  if (flagged.length === 0) {
    return "The line is running normally, with no stopped stations, warnings, or faults.";
  }
  const details = flagged.map(
    (st) =>
      `${st.spec.name} shows ${st.status === "faulty" ? "a fault" : "a warning"}`,
  );
  return `The line is running. ${details.join(", ")}.`;
}

function describeClosest(state: FactoryState): string {
  const [first, ...rest] = state.stations;
  if (!first) return "No stations are available.";
  let worst = first;
  for (const st of rest) {
    if (st.score > worst.score) worst = st;
  }
  return `${worst.spec.name} is closest to failing (score ${worst.score.toFixed(1)}). ${explainStation(worst)}`;
}

function isStopped(st: StationState): boolean {
  return st.flow === "stopped" || st.stopReason !== null;
}

/** Up to three questions that fit the line right now; each has an offline answer. */
export function suggestionsFor(state: FactoryState): string[] {
  const stopped = state.stations.find(isStopped);
  if (stopped) {
    const name = stopped.spec.name;
    return [`Why did the ${name} stop?`, `Fix the ${name}`, SUGGESTED[1]];
  }
  const flagged = state.stations
    .filter((st) => st.status !== "healthy")
    .sort((a, b) => b.score - a.score)[0];
  if (flagged) {
    const name = flagged.spec.name;
    return [`Is the ${name} about to fail?`, `Fix the ${name}`, SUGGESTED[2]];
  }
  return [SUGGESTED[1], SUGGESTED[2]];
}

function byName(state: FactoryState, name: string | undefined) {
  return state.stations.find((st) => st.spec.name === name);
}

/** Answer a suggested question offline from detector state, else null. */
export function offlineAnswer(
  question: string,
  state: FactoryState,
): string | null {
  const why = /^Why did the (.+) stop\?$/.exec(question);
  const at = byName(state, why?.[1]);
  if (at) return isStopped(at) ? stopDescription(at) : describeStop(state);
  const risk = /^Is the (.+) about to fail\?$/.exec(question);
  const st = byName(state, risk?.[1]);
  if (st) return explainStation(st);
  const fix = byName(state, /^Fix the (.+)$/.exec(question)?.[1]);
  if (fix)
    return `Pick the ${fix.spec.name} in Controls and press its main button.`;
  if (question === SUGGESTED[0]) return describeStop(state);
  if (question === SUGGESTED[1]) return describeClosest(state);
  if (question === SUGGESTED[2]) {
    return "Use the Line speed slider in Controls to set the line speed to 80%.";
  }
  return null;
}

function laParts(d: Date) {
  const map: Record<string, number> = {};
  for (const part of LA_FMT.formatToParts(d)) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return {
    year: map.year ?? 0,
    month: map.month ?? 1,
    day: map.day ?? 1,
    hour: (map.hour ?? 0) % 24,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

function laOffsetMs(d: Date): number {
  const p = laParts(d);
  const wallUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  const flooredSec = Math.floor(d.getTime() / 1000) * 1000;
  return wallUtc - flooredSec;
}

/** Return the next reset instant: 00:00 UTC for daily_limit, 00:00 Pacific for quota. */
export function wakeTime(code: WakeCode, now: Date): Date {
  if (code === "daily_limit") {
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
    );
  }
  const p = laParts(now);
  const targetWallUtc = Date.UTC(p.year, p.month - 1, p.day + 1, 0, 0, 0);
  let utcMs = targetWallUtc - laOffsetMs(new Date(targetWallUtc));
  utcMs = targetWallUtc - laOffsetMs(new Date(utcMs));
  return new Date(utcMs);
}
