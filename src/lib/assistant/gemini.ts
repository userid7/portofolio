import { TOOLS, type SchemaProp } from "../factory/tools";

export const DEFAULT_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai";

export type FetchFn = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string | URLSearchParams;
    signal?: AbortSignal;
  },
) => Promise<Response>;

export interface ModelTool {
  readonly type: "function";
  readonly function: {
    readonly name: string;
    readonly description: string;
    readonly parameters: {
      readonly type: "object";
      readonly properties: Record<string, SchemaProp>;
      readonly required: readonly string[];
    };
  };
}

export interface ToolCall {
  readonly id?: string;
  readonly type?: string;
  readonly function?: {
    readonly name?: string;
    readonly arguments?: string;
    readonly [key: string]: unknown;
  };
  readonly [key: string]: unknown;
}

export interface AssistantMessage {
  readonly role: "assistant";
  readonly content?: string | null;
  readonly tool_calls?: readonly ToolCall[];
  readonly [key: string]: unknown;
}

export interface ToolMessage {
  readonly role: "tool";
  readonly tool_call_id: string;
  readonly content: string;
}

export type ChatMessage =
  | { readonly role: "system" | "user"; readonly content: string }
  | AssistantMessage
  | ToolMessage;

export type ModelErrorKind = "rate" | "quota" | "down" | "timeout" | "bad";

export interface CallModelParams {
  readonly fetch: FetchFn;
  readonly baseUrl: string;
  readonly key: string;
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly tools: readonly ModelTool[] | undefined;
  readonly signal?: AbortSignal;
}

export type CallModelResult =
  | {
      readonly ok: true;
      readonly message: AssistantMessage;
      readonly finishReason: string | null;
    }
  | { readonly ok: false; readonly kind: ModelErrorKind };

const QUOTA_RE = /per ?day|daily|PerDay/i;

function isAbort(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || err.name === "TimeoutError";
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Map factory TOOLS into OpenAI-compatible function schemas without additionalProperties. */
export function toModelTools(): ModelTool[] {
  return TOOLS.map((tool) => {
    const { type, properties, required } = tool.parameters;
    return {
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type,
          properties: { ...properties },
          required: [...required],
        },
      },
    };
  });
}

/** Call Gemini's OpenAI-compatible chat completions endpoint and classify failures. */
export async function callModel(
  params: CallModelParams,
): Promise<CallModelResult> {
  const url = `${params.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const payload: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    max_tokens: 800,
    temperature: 0.2,
    reasoning_effort: "low",
  };
  if (params.tools !== undefined) payload.tools = params.tools;

  let res: Response;
  try {
    res = await params.fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.key}`,
      },
      body: JSON.stringify(payload),
      signal: params.signal,
    });
  } catch (err) {
    return {
      ok: false,
      kind: isAbort(err, params.signal) ? "timeout" : "down",
    };
  }

  if (!res.ok) {
    if (res.status === 429) {
      let body = "";
      try {
        body = await res.text();
      } catch (err) {
        if (isAbort(err, params.signal)) return { ok: false, kind: "timeout" };
      }
      return { ok: false, kind: QUOTA_RE.test(body) ? "quota" : "rate" };
    }
    if (res.status === 401 || res.status === 403 || res.status >= 500) {
      return { ok: false, kind: "down" };
    }
    if (res.status >= 400 && res.status < 500)
      return { ok: false, kind: "bad" };
    return { ok: false, kind: "down" };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch (err) {
    return {
      ok: false,
      kind: isAbort(err, params.signal) ? "timeout" : "down",
    };
  }
  if (
    !isObject(data) ||
    !Array.isArray(data.choices) ||
    !isObject(data.choices[0])
  ) {
    return { ok: false, kind: "down" };
  }
  const choice = data.choices[0];
  if (!isObject(choice.message)) return { ok: false, kind: "down" };
  const finishReason =
    typeof choice.finish_reason === "string" ? choice.finish_reason : null;
  return {
    ok: true,
    message: choice.message as AssistantMessage,
    finishReason,
  };
}
