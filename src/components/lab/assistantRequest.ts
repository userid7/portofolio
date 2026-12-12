"use client";

import { parseErrorCode, type ChatErrorCode } from "@/lib/assistant/chat";
import { readNdjsonStream } from "@/lib/assistant/ndjson";
import type { Snapshot } from "@/lib/assistant/snapshot";
import type { AssistantEvent, HistoryTurn } from "@/lib/assistant/toolTurn";

export interface StreamQuestionParams {
  readonly question: string;
  readonly history: readonly HistoryTurn[];
  readonly snapshot: Snapshot;
  readonly turnstileToken: string;
  readonly signal: AbortSignal;
  readonly onSent?: () => void;
  readonly onEvent: (event: AssistantEvent) => void;
}

/** POST to /api/assistant and stream NDJSON events, returning an error code on failure. */
export async function streamAssistantQuestion({
  question,
  history,
  snapshot,
  turnstileToken,
  signal,
  onSent,
  onEvent,
}: StreamQuestionParams): Promise<ChatErrorCode | null> {
  const req = fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, history, snapshot, turnstileToken }),
    signal,
  });
  onSent?.();

  const res = await req;
  if (!res.ok) {
    if (res.status === 404) return "network";
    let code: ChatErrorCode = "model_down";
    try {
      const data: unknown = await res.json();
      if (typeof data === "object" && data !== null && "code" in data) {
        code = parseErrorCode(data.code) ?? "model_down";
      }
    } catch {
      /* ignore unparseable non-200 body */
    }
    return code;
  }

  if (!res.body) return "model_down";

  let settled = false;
  await readNdjsonStream(res.body, (event) => {
    if (signal.aborted) return;
    if (event.type === "answer" || event.type === "error") settled = true;
    onEvent(event);
  });

  return !settled && !signal.aborted ? "model_down" : null;
}
