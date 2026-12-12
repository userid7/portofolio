import type { ErrorCode } from "./checks";
import { wakeTime } from "./offline";
import type { AssistantEvent, HistoryTurn, StreamErrorCode } from "./toolTurn";

export const MAX_HISTORY_TURNS = 4;
export const MAX_QUESTION_CHARS = 500;
export const MAX_ANSWER_CHARS = 1000;

export type ChatErrorCode =
  ErrorCode | StreamErrorCode | "network" | "turnstile_expired";

const SERVER_CODES = new Set(
  "bad_request forbidden region turnstile daily_limit misconfigured quota rate_limited timeout model_down".split(
    " ",
  ),
);

export const ASLEEP_CODES: ReadonlySet<ChatErrorCode> = new Set(
  "daily_limit quota model_down region misconfigured network".split(
    " ",
  ) as ChatErrorCode[],
);

const ERROR_TEXT: Partial<Record<ChatErrorCode, string>> = {
  rate_limited: "The assistant is busy. Try again in a minute.",
  timeout: "That took too long. Try again.",
  bad_request: "That question could not be sent. Try again.",
  turnstile: "The check failed. Try again.",
  turnstile_expired: "The check expired. Try again.",
  forbidden: "This page is not allowed to reach the assistant.",
};

export type TurnStatus = "streaming" | "done" | "asleep" | "error";
export type StepItem = Omit<Extract<AssistantEvent, { type: "step" }>, "type">;

export type ProposalState =
  | { readonly status: "pending" }
  | { readonly status: "applied"; readonly message: string }
  | { readonly status: "not_applicable"; readonly message: string }
  | { readonly status: "dismissed" };

export type ProposalItem = Omit<
  Extract<AssistantEvent, { type: "proposal" }>,
  "type"
> & { readonly state: ProposalState };

export interface ChatTurn {
  readonly id: string;
  readonly question: string;
  readonly steps: readonly StepItem[];
  readonly proposals: readonly ProposalItem[];
  readonly answer: string | null;
  readonly model: string | null;
  readonly tick: number | null;
  readonly errorCode: ChatErrorCode | null;
  readonly wakeAt: Date | null;
  readonly offlineAnswer: string | null;
  readonly status: TurnStatus;
}

export interface ChatState {
  readonly turns: readonly ChatTurn[];
  readonly liveAnnouncement: string;
}

type FailMeta = { offlineAnswer?: string | null; now?: Date };
type Act<T extends string, P> = Readonly<{ type: T } & P>;

export type ChatAction =
  | Act<"start", { id: string; question: string }>
  | Act<"event", { id: string; event: AssistantEvent } & FailMeta>
  | Act<"fail", { id: string; code: ChatErrorCode } & FailMeta>
  | Act<
      "apply",
      { turnId: string; proposalId: string; ok: boolean; message: string }
    >
  | Act<"dismiss", { turnId: string; proposalId: string }>;

export const initialChatState: ChatState = { turns: [], liveAnnouncement: "" };

/** Return true when an error code should put the assistant into the asleep state. */
export const isAsleepCode = (c: ChatErrorCode) => ASLEEP_CODES.has(c);

/** Validate an unknown error code from a non-200 server response body. */
export const parseErrorCode = (raw: unknown): ChatErrorCode | null =>
  typeof raw === "string" && SERVER_CODES.has(raw)
    ? (raw as ChatErrorCode)
    : null;

/** Map a chat error code to a single plain-English status line. */
export const errorMessage = (c: ChatErrorCode): string =>
  ERROR_TEXT[c] ?? "The assistant is asleep.";

/** Format a wake instant in the visitor's local timezone (hour and minute). */
export const formatWakeTime = (date: Date): string =>
  new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

/** Return true while any turn is currently streaming a response. */
export const isBusy = (s: ChatState) =>
  s.turns.some((t) => t.status === "streaming");

/** Build clipped API history from at most the last 4 finished turns. */
export function buildHistory(turns: readonly ChatTurn[]): HistoryTurn[] {
  return turns
    .filter(
      (t): t is ChatTurn & { readonly answer: string } =>
        t.status === "done" && Boolean(t.answer),
    )
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({
      q: t.question.slice(0, MAX_QUESTION_CHARS),
      a: t.answer.slice(0, MAX_ANSWER_CHARS),
    }));
}

const mapTurn = (
  turns: readonly ChatTurn[],
  id: string,
  fn: (t: ChatTurn) => ChatTurn,
) => turns.map((t) => (t.id === id ? fn(t) : t));

function failTurn(
  s: ChatState,
  id: string,
  code: ChatErrorCode,
  meta: FailMeta,
): ChatState {
  const target = s.turns.find((t) => t.id === id);
  if (!target || target.status !== "streaming") return s;
  const asleep = isAsleepCode(code);
  const wakeAt =
    code === "quota" || code === "daily_limit"
      ? wakeTime(code, meta.now ?? new Date())
      : null;
  const offline = asleep ? (meta.offlineAnswer ?? null) : null;
  return {
    turns: mapTurn(s.turns, id, (t) => ({
      ...t,
      errorCode: code,
      wakeAt,
      offlineAnswer: offline,
      status: asleep ? "asleep" : "error",
    })),
    liveAnnouncement: offline
      ? `The assistant is asleep. ${offline}`
      : errorMessage(code),
  };
}

function applyStream(
  t: ChatTurn,
  ev: Exclude<AssistantEvent, { type: "error" }>,
): ChatTurn {
  if (ev.type === "step") {
    const step: StepItem = {
      label: ev.label,
      tool: ev.tool,
      args: ev.args,
      result: ev.result,
    };
    return { ...t, steps: [...t.steps, step] };
  }
  if (ev.type === "proposal") {
    const item: ProposalItem = {
      id: ev.id,
      tool: ev.tool,
      args: ev.args,
      change: ev.change,
      state: { status: "pending" },
    };
    return { ...t, proposals: [...t.proposals, item] };
  }
  return {
    ...t,
    answer: ev.text,
    model: ev.model,
    tick: ev.tick,
    status: "done",
  };
}

function setProposal(
  s: ChatState,
  turnId: string,
  proposalId: string,
  next: ProposalState,
): ChatState {
  return {
    ...s,
    turns: mapTurn(s.turns, turnId, (t) => ({
      ...t,
      proposals: t.proposals.map((p) =>
        p.id === proposalId && p.state.status === "pending"
          ? { ...p, state: next }
          : p,
      ),
    })),
  };
}

/** Pure reducer driving Lab assistant turns, streaming trail, proposals, and error states. */
export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "start": {
      const turn: ChatTurn = {
        id: action.id,
        question: action.question,
        steps: [],
        proposals: [],
        answer: null,
        model: null,
        tick: null,
        errorCode: null,
        wakeAt: null,
        offlineAnswer: null,
        status: "streaming",
      };
      return { turns: [...state.turns, turn], liveAnnouncement: "" };
    }
    case "event": {
      const target = state.turns.find((t) => t.id === action.id);
      if (!target || target.status !== "streaming") return state;
      const ev = action.event;
      if (ev.type === "error")
        return failTurn(state, action.id, ev.code, action);
      return {
        turns: mapTurn(state.turns, action.id, (t) => applyStream(t, ev)),
        liveAnnouncement:
          ev.type === "answer" ? ev.text : state.liveAnnouncement,
      };
    }
    case "fail":
      return failTurn(state, action.id, action.code, action);
    case "apply":
      return setProposal(state, action.turnId, action.proposalId, {
        status: action.ok ? "applied" : "not_applicable",
        message: action.message,
      });
    case "dismiss":
      return setProposal(state, action.turnId, action.proposalId, {
        status: "dismissed",
      });
  }
}
