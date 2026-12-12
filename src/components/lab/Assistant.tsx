"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
import { offlineAnswer, suggestionsFor } from "@/lib/assistant/offline";
import { toSnapshot } from "@/lib/assistant/snapshot";
import type { FactoryState } from "@/lib/factory/factory";
import type { HelperInfo, HelperLastStatus } from "@/lib/lab/helper";
import { AssistantTurnView } from "./AssistantTurn";
import { streamAssistantQuestion } from "./assistantRequest";
import { TurnstileError, useTurnstile } from "./turnstile";

export interface ApplyResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface AssistantProps {
  readonly state: FactoryState;
  /** Where the ask bar renders: under the 3D picture (inside it on desktop, top of the panel on phones). */
  readonly slot: HTMLElement | null;
  readonly onApply: (
    tool: string,
    args: Record<string, unknown>,
  ) => ApplyResult;
  readonly onHelper?: (info: HelperInfo) => void;
}

function mapTurnstileError(err: TurnstileError): ChatErrorCode {
  if (err.kind === "load") return "network";
  if (err.kind === "expired") return "turnstile_expired";
  return "turnstile";
}

/** Ask bar and latest answer for the live simulated line. State lives here; the view is portalled into `slot`. */
export default function Assistant({
  state,
  slot,
  onApply,
  onHelper,
}: AssistantProps) {
  const [chat, dispatch] = useReducer(chatReducer, initialChatState);
  const [draft, setDraft] = useState("");
  const [armed, setArmed] = useState(false);
  const [closedId, setClosedId] = useState<string | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstile = useTurnstile(turnstileRef, armed);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const stateRef = useRef(state);
  const answeredRef = useRef<{ turnId: string | null; at: number | null }>({
    turnId: null,
    at: null,
  });
  const lastHelperRef = useRef<HelperInfo | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const busy = isBusy(chat);

  useEffect(() => {
    if (!onHelper) return;
    const latestTurn = chat.turns.at(-1);
    let lastStatus: HelperLastStatus = "none";
    for (let i = chat.turns.length - 1; i >= 0; i--) {
      const st = chat.turns[i]?.status;
      if (st && st !== "streaming") {
        lastStatus = st;
        break;
      }
    }
    let answeredAt: number | null = null;
    if (latestTurn?.status === "done") {
      if (answeredRef.current.turnId !== latestTurn.id) {
        answeredRef.current = { turnId: latestTurn.id, at: Date.now() };
      }
      answeredAt = answeredRef.current.at;
    } else if (
      latestTurn?.status === "asleep" ||
      latestTurn?.status === "error"
    ) {
      answeredRef.current = { turnId: null, at: null };
    }
    const next: HelperInfo = {
      busy,
      hasSteps: (latestTurn?.steps.length ?? 0) > 0,
      lastStatus,
      answeredAt,
    };
    const prev = lastHelperRef.current;
    if (
      !prev ||
      prev.busy !== next.busy ||
      prev.hasSteps !== next.hasSteps ||
      prev.lastStatus !== next.lastStatus ||
      prev.answeredAt !== next.answeredAt
    ) {
      lastHelperRef.current = next;
      onHelper(next);
    }
  }, [chat, busy, onHelper]);

  async function send(raw: string, fromInput: boolean) {
    const question = raw.trim().slice(0, MAX_QUESTION_CHARS);
    if (!question || busy) return;
    if (fromInput) setDraft("");
    setArmed(true);
    setShowEarlier(false);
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

  const latest = chat.turns.at(-1);
  const earlier = chat.turns.length - 1;
  const shown = showEarlier ? chat.turns : latest ? [latest] : [];
  const arm = () => setArmed(true);

  const view = (
    <div
      onFocusCapture={arm}
      onPointerDownCapture={arm}
      className="flex flex-col gap-3"
    >
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {chat.liveAnnouncement}
      </p>

      <div className="flex flex-wrap gap-2">
        {suggestionsFor(state).map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => void send(q, false)}
            className="rounded-full border border-rule bg-bg px-3 py-1.5 text-small hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="flex items-center gap-2 rounded-full border border-rule bg-bg py-1.5 pr-1.5 pl-4 focus-within:border-ink"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft, true);
        }}
      >
        <label htmlFor="lab-question" className="shrink-0 font-medium">
          Ask AI
        </label>
        <input
          id="lab-question"
          type="text"
          maxLength={MAX_QUESTION_CHARS}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
          placeholder="Why did it stop? What fails next?"
          className="min-w-0 flex-1 bg-transparent py-2 text-body text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
        />
        {draft.length > 400 && (
          <span className="text-small text-muted tabular-nums">
            {draft.length}/{MAX_QUESTION_CHARS}
          </span>
        )}
        <button
          type="submit"
          disabled={busy || draft.trim().length === 0}
          className="btn btn-primary py-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Asking" : "Ask"}
        </button>
      </form>

      <div ref={turnstileRef} />
      {turnstile.notice && (
        <p
          className="rounded-2xl bg-bg px-3 py-1 text-small text-muted"
          role="status"
        >
          {turnstile.notice}
        </p>
      )}
      {latest && latest.id !== closedId && (
        <section
          aria-label="Latest answer"
          className="relative overflow-y-auto rounded-2xl lg:max-h-[34vh] border border-rule bg-bg p-4 pr-12 text-body"
        >
          <button
            type="button"
            aria-label="Close the answer"
            onClick={() => setClosedId(latest.id)}
            className="absolute top-2 right-2 inline-flex size-10 items-center justify-center rounded-full text-lead text-muted hover:text-ink"
          >
            ×
          </button>
          {earlier > 0 && (
            <button
              type="button"
              aria-expanded={showEarlier}
              onClick={() => setShowEarlier((v) => !v)}
              className="mb-3 inline-flex min-h-10 items-center text-small text-muted underline decoration-1 underline-offset-4 hover:text-ink"
            >
              {showEarlier ? "Hide" : "Show"} earlier questions ({earlier})
            </button>
          )}
          <ol className="divide-y divide-rule">
            {shown.map((turn) => (
              <AssistantTurnView
                key={turn.id}
                turn={turn}
                onApplyProposal={handleApplyProposal}
                onDismissProposal={handleDismissProposal}
              />
            ))}
          </ol>
        </section>
      )}
    </div>
  );

  return slot ? createPortal(view, slot) : null;
}
