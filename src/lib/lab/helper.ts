import type { StationId } from "../factory/factory";

/** Duration in ms that the helper highlights an applied job on the line. */
export const JOB_DURATION_MS = 6000;

/** Duration in ms that the helper lingers in the answering pose after a reply arrives. */
export const ANSWER_LINGER_MS = 4000;

export type HelperMood = "idle" | "thinking" | "answering" | "asleep" | "job";

export type HelperLastStatus = "none" | "done" | "asleep" | "error";

export interface HelperJobInput {
  readonly id: StationId;
  readonly sinceMs: number;
}

export interface HelperMoodInput {
  readonly busy: boolean;
  readonly hasSteps: boolean;
  readonly lastStatus: HelperLastStatus;
  readonly answeredAgoMs: number | null;
  readonly job: HelperJobInput | null;
}

export interface HelperInfo {
  readonly busy: boolean;
  readonly hasSteps: boolean;
  readonly lastStatus: HelperLastStatus;
  readonly answeredAt: number | null;
}

export interface HelperJob {
  readonly id: StationId;
  readonly at: number;
}

export interface HelperState {
  readonly info: HelperInfo;
  readonly job: HelperJob | null;
}

export const INITIAL_HELPER_INFO: HelperInfo = {
  busy: false,
  hasSteps: false,
  lastStatus: "none",
  answeredAt: null,
};

const HOVER_TEXT: Record<HelperMood, string> = {
  idle: "Ask it about the line below",
  thinking: "Reading the line",
  answering: "Answering your question",
  asleep: "Asleep. The AI is resting.",
  job: "Showing the job",
};

/** Compute the AI helper mood in priority order from assistant and job state. */
export function helperMood(input: HelperMoodInput): HelperMood {
  if (
    input.job !== null &&
    input.job.sinceMs >= 0 &&
    input.job.sinceMs < JOB_DURATION_MS
  ) {
    return "job";
  }
  if (input.busy && !input.hasSteps) {
    return "thinking";
  }
  const recentAnswer =
    input.answeredAgoMs !== null &&
    input.answeredAgoMs >= 0 &&
    input.answeredAgoMs < ANSWER_LINGER_MS;
  if ((input.busy && input.hasSteps) || recentAnswer) {
    return "answering";
  }
  if (input.lastStatus === "asleep") {
    return "asleep";
  }
  return "idle";
}

/** Resolve the AI helper mood at a given wall-clock timestamp in milliseconds. */
export function helperMoodAt(helper: HelperState, nowMs: number): HelperMood {
  const { info, job } = helper;
  const answeredAgoMs =
    info.answeredAt !== null ? Math.max(0, nowMs - info.answeredAt) : null;
  const jobInput: HelperJobInput | null = job
    ? { id: job.id, sinceMs: Math.max(0, nowMs - job.at) }
    : null;
  return helperMood({
    busy: info.busy,
    hasSteps: info.hasSteps,
    lastStatus: info.lastStatus,
    answeredAgoMs,
    job: jobInput,
  });
}

/** One plain line describing the AI helper mood for the 3D hover card. */
export function helperHoverText(mood: HelperMood): string {
  return HOVER_TEXT[mood];
}
