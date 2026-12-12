import type { ToolResult } from "../factory/tools";
import type { AssistantEvent, StreamErrorCode } from "./toolTurn";

type Obj = Record<string, unknown>;

const STREAM_ERROR_CODES: ReadonlySet<StreamErrorCode> = new Set([
  "quota",
  "rate_limited",
  "timeout",
  "model_down",
]);

export interface NdjsonReader {
  push(chunk: string): void;
  flush(): void;
}

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseAssistantEvent(raw: unknown): AssistantEvent | null {
  if (!isObj(raw) || typeof raw.type !== "string") return null;
  switch (raw.type) {
    case "step":
      if (
        typeof raw.label === "string" &&
        typeof raw.tool === "string" &&
        isObj(raw.args) &&
        isObj(raw.result) &&
        typeof raw.result.ok === "boolean"
      ) {
        return {
          type: "step",
          label: raw.label,
          tool: raw.tool,
          args: raw.args,
          result: raw.result as unknown as ToolResult,
        };
      }
      return null;
    case "proposal":
      if (
        typeof raw.id === "string" &&
        typeof raw.tool === "string" &&
        isObj(raw.args) &&
        typeof raw.change === "string"
      ) {
        return {
          type: "proposal",
          id: raw.id,
          tool: raw.tool,
          args: raw.args,
          change: raw.change,
        };
      }
      return null;
    case "answer":
      if (
        typeof raw.text === "string" &&
        typeof raw.model === "string" &&
        typeof raw.tick === "number" &&
        Number.isFinite(raw.tick)
      ) {
        return {
          type: "answer",
          text: raw.text,
          model: raw.model,
          tick: raw.tick,
        };
      }
      return null;
    case "error": {
      const code =
        typeof raw.code === "string" &&
        STREAM_ERROR_CODES.has(raw.code as StreamErrorCode)
          ? (raw.code as StreamErrorCode)
          : "model_down";
      return { type: "error", code };
    }
    default:
      return null;
  }
}

/** Create an incremental NDJSON reader that buffers partial lines across text chunks. */
export function createNdjsonReader(
  onEvent: (event: AssistantEvent) => void,
): NdjsonReader {
  let buffer = "";

  function emitLine(raw: string) {
    const line = raw.trim();
    if (!line) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      onEvent({ type: "error", code: "model_down" });
      return;
    }
    const event = parseAssistantEvent(parsed);
    onEvent(event ?? { type: "error", code: "model_down" });
  }

  return {
    push(chunk: string) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) emitLine(line);
    },
    flush() {
      const rem = buffer;
      buffer = "";
      emitLine(rem);
    },
  };
}

/** Read a streaming NDJSON HTTP response body using TextDecoder in stream mode. */
export async function readNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: AssistantEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const ndjson = createNdjsonReader(onEvent);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) ndjson.push(decoder.decode(value, { stream: true }));
    }
    const tail = decoder.decode();
    if (tail) ndjson.push(tail);
    ndjson.flush();
  } finally {
    reader.releaseLock();
  }
}
