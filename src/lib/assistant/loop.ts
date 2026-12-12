import type { FactoryState } from "../factory/factory";
import {
  DEFAULT_BASE_URL,
  callModel,
  toModelTools,
  type AssistantMessage,
  type ChatMessage,
  type FetchFn,
  type ModelErrorKind,
  type ModelTool,
} from "./gemini";
import { guardAnswer } from "./grounding";
import {
  buildMessages,
  runTools,
  withIds,
  type AssistantEvent,
  type HistoryTurn,
  type StreamErrorCode,
} from "./toolTurn";

export type { AssistantEvent, HistoryTurn, StreamErrorCode };

export const MAX_CALLS = 4;
export const WALL_BUDGET_MS = 25_000;
export const CALL_TIMEOUT_MS = 15_000;
const MAX_ANSWER_CHARS = 1000;

export interface LoopConfig {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly models: readonly string[];
  readonly deadModels?: ReadonlySet<string>;
}

export interface LoopDeps {
  readonly fetch: FetchFn;
  readonly now: () => number;
}

export interface RunLoopInput {
  readonly question: string;
  readonly history: readonly HistoryTurn[];
  readonly state: FactoryState;
  readonly config: LoopConfig;
  readonly deps: LoopDeps;
  readonly emit: (event: AssistantEvent) => void;
}

export interface LoopResult {
  readonly calls: number;
  readonly quotaModels: string[];
  readonly outcome: "answer" | "error";
}

function pickError(
  failures: readonly ModelErrorKind[],
  budgetOut: boolean,
): StreamErrorCode {
  if (budgetOut) return "timeout";
  if (failures.length > 0 && failures.every((k) => k === "quota")) {
    return "quota";
  }
  if (failures.includes("rate")) return "rate_limited";
  if (failures.length > 0 && failures.every((k) => k === "timeout")) {
    return "timeout";
  }
  return "model_down";
}

async function timedCall(
  input: RunLoopInput,
  model: string,
  messages: readonly ChatMessage[],
  tools: readonly ModelTool[] | undefined,
  remainingMs: number,
) {
  const controller = new AbortController();
  const timeoutMs = Math.min(CALL_TIMEOUT_MS, remainingMs);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await callModel({
      fetch: input.deps.fetch,
      baseUrl: input.config.baseUrl ?? DEFAULT_BASE_URL,
      key: input.config.apiKey,
      model,
      messages,
      tools,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Run up to 4 Gemini tool-calling turns against a simulated FactoryState snapshot. */
export async function runLoop(input: RunLoopInput): Promise<LoopResult> {
  const { question, history, state, config, deps, emit } = input;
  const candidates = config.models.filter((m) => !config.deadModels?.has(m));
  let [calls, proposals, modelIdx, budgetOut] = [0, 0, 0, false];
  const [quotaModels, failures]: [string[], ModelErrorKind[]] = [[], []];

  const emitError = (code: StreamErrorCode): LoopResult => {
    emit({ type: "error", code });
    return { calls, quotaModels, outcome: "error" };
  };
  const emitAnswer = (text: string, model: string): LoopResult => {
    emit({ type: "answer", text, model, tick: state.tick });
    return { calls, quotaModels, outcome: "answer" };
  };

  if (candidates.length === 0) {
    return emitError(config.models.length > 0 ? "quota" : "model_down");
  }

  const messages = buildMessages(question, history);
  const [startedAt, modelTools] = [deps.now(), toModelTools()];

  for (let turn = 1; turn <= MAX_CALLS; turn++) {
    let reply: AssistantMessage | null = null;
    let activeModel = candidates[modelIdx] ?? "";

    while (modelIdx < candidates.length) {
      const remaining = WALL_BUDGET_MS - (deps.now() - startedAt);
      if (remaining <= 0) {
        budgetOut = true;
        break;
      }
      activeModel = candidates[modelIdx] ?? "";
      calls++;
      const tools = turn < MAX_CALLS ? modelTools : undefined;
      const res = await timedCall(
        input,
        activeModel,
        messages,
        tools,
        remaining,
      );

      if (!res.ok) {
        failures.push(res.kind);
        if (res.kind === "quota" && !quotaModels.includes(activeModel)) {
          quotaModels.push(activeModel);
        }
        if (res.kind === "bad") {
          modelIdx = candidates.length;
          break;
        }
        if (
          res.kind === "timeout" &&
          WALL_BUDGET_MS - (deps.now() - startedAt) <= 0
        ) {
          budgetOut = true;
          break;
        }
        modelIdx++;
        continue;
      }

      if (turn < MAX_CALLS && res.message.tool_calls?.length) {
        reply = res.message;
        break;
      }
      const raw =
        typeof res.message.content === "string"
          ? res.message.content.trim()
          : "";
      if (raw === "") {
        failures.push("down");
        modelIdx++;
        continue;
      }
      const guarded = guardAnswer(raw, proposals > 0).slice(
        0,
        MAX_ANSWER_CHARS,
      );
      return emitAnswer(guarded, activeModel);
    }

    if (!reply?.tool_calls) return emitError(pickError(failures, budgetOut));
    const verbatim = withIds(reply, turn);
    messages.push(verbatim);
    const tcList = verbatim.tool_calls ?? reply.tool_calls;
    const step = runTools(tcList, turn, state, proposals, emit);
    proposals = step.proposals;
    messages.push(...step.out);
    if (step.allAct && step.turnProposals > 0) {
      // The model may write its answer next to the act call; use it, else a template.
      const said =
        typeof reply.content === "string" ? reply.content.trim() : "";
      const press =
        proposals === 1
          ? "Press Apply on the card."
          : "Press Apply on each card.";
      return emitAnswer(
        said
          ? `${guardAnswer(said, true)} ${said.includes("Apply") ? "" : press}`
              .trim()
              .slice(0, MAX_ANSWER_CHARS)
          : proposals === 1
            ? `I suggest 1 change. ${press}`
            : `I suggest ${proposals} changes. ${press}`,
        activeModel,
      );
    }
  }

  return emitError("model_down");
}
