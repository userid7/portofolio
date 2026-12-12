"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import {
  MAX_QUESTION_CHARS,
  buildHistory,
  chatReducer,
  initialChatState,
  isAsleepCode,
  isBusy,
  type ChatErrorCode,
  type ProposalItem,
} from "@/lib/assistant/chat";
import { SUGGESTED, offlineAnswer } from "@/lib/assistant/offline";
import { toSnapshot } from "@/lib/assistant/snapshot";
import type { FactoryState } from "@/lib/factory/factory";
import { AssistantTurnView } from "./AssistantTurn";
import { streamAssistantQuestion } from "./assistantRequest";
import { TurnstileError, useTurnstile } from "./turnstile";

export interface ApplyResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface AssistantProps {
  readonly state: FactoryState;
  readonly onApply: (
    tool: string,
    args: Record<string, unknown>,
  ) => ApplyResult;
}

function mapTurnstileError(err: TurnstileError): ChatErrorCode {
  if (err.kind === "load") return "network";
  if (err.kind === "expired") return "turnstile_expired";
  return "turnstile";
}

/** Chat interface for asking questions about the live simulated factory line. */
export default function Assistant({ state, onApply }: AssistantProps) {
  const [chat, dispatch] = useReducer(chatReducer, initialChatState);
  const [draft, setDraft] = useState("");
  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstile = useTurnstile(turnstileRef);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const busy = isBusy(chat);

  async function send(raw: string, fromInput: boolean) {
    const question = raw.trim().slice(0, MAX_QUESTION_CHARS);
    if (!question || busy) return;
    if (fromInput) setDraft("");
    turnstile.clearNotice();

    const snapState = stateRef.current;
    const history = buildHistory(chat.turns);
    const turnId = String(++seqRef.current);
    dispatch({ type: "start", id: turnId, question });

    const ac = new AbortController();
    abortRef.current = ac;

    const fail = (code: ChatErrorCode) => {
      dispatch({
        type: "fail",
        id: turnId,
        code,
        offlineAnswer: isAsleepCode(code)
          ? offlineAnswer(question, stateRef.current)
          : null,
      });
    };

    try {
      const turnstileToken = await turnstile.execute(ac.signal);
      const errorCode = await streamAssistantQuestion({
        question,
        history,
        snapshot: toSnapshot(snapState),
        turnstileToken,
        signal: ac.signal,
        onSent: turnstile.reset,
        onEvent: (event) =>
          dispatch({
            type: "event",
            id: turnId,
            event,
            offlineAnswer:
              event.type === "error"
                ? offlineAnswer(question, stateRef.current)
                : null,
          }),
      });
      if (errorCode) fail(errorCode);
    } catch (err) {
      if (
        ac.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      fail(err instanceof TurnstileError ? mapTurnstileError(err) : "network");
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  }

  function handleApplyProposal(turnId: string, proposal: ProposalItem) {
    const res = onApply(proposal.tool, proposal.args);
    dispatch({
      type: "apply",
      turnId,
      proposalId: proposal.id,
      ok: res.ok,
      message: res.message,
    });
  }

  function handleDismissProposal(turnId: string, proposalId: string) {
    dispatch({ type: "dismiss", turnId, proposalId });
  }

  return (
    <div className="flex flex-col gap-6 text-body">
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {chat.liveAnnouncement}
      </p>

      {chat.turns.length === 0 ? (
        <p className="text-small text-muted">
          Ask what the line is doing, why a station stopped, or ask it to
          suggest a repair or speed change.
        </p>
      ) : (
        <ol className="divide-y divide-rule border-b border-rule">
          {chat.turns.map((turn) => (
            <AssistantTurnView
              key={turn.id}
              turn={turn}
              onApplyProposal={handleApplyProposal}
              onDismissProposal={handleDismissProposal}
            />
          ))}
        </ol>
      )}

      <div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => void send(q, false)}
              className="btn btn-secondary whitespace-normal py-2 text-left disabled:cursor-not-allowed disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft, true);
          }}
        >
          <label htmlFor="lab-question" className="block text-small text-muted">
            Ask a question
          </label>
          <textarea
            id="lab-question"
            rows={2}
            maxLength={MAX_QUESTION_CHARS}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send(draft, true);
              }
            }}
            disabled={busy}
            placeholder="Ask about a station, alarm, or speed"
            className="mt-2 block w-full resize-y rounded-2xl border border-rule bg-bg px-3.5 py-2.5 text-body text-ink placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            {draft.length > 400 ? (
              <span className="text-small text-muted tabular-nums">
                {draft.length}/{MAX_QUESTION_CHARS}
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={busy || draft.trim().length === 0}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              Ask
            </button>
          </div>
        </form>

        <div ref={turnstileRef} className="mt-2" />
        {turnstile.notice && (
          <p className="mt-2 text-small text-muted" role="status">
            {turnstile.notice}
          </p>
        )}

        <p className="mt-3 text-small text-muted">
          Questions are sent to Google Gemini, which may use them to improve its
          products. Don&apos;t type personal information.
        </p>
      </div>
    </div>
  );
}
