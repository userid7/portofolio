"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  errorMessage,
  formatWakeTime,
  type ChatTurn,
  type ProposalItem,
  type StepItem,
} from "@/lib/assistant/chat";
import { OFFLINE_LABEL } from "@/lib/assistant/offline";
import { clock } from "./OperatorPanel";

function StepTrail({ steps }: { steps: readonly StepItem[] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (steps.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center text-small text-muted underline decoration-1 underline-offset-4 hover:text-ink"
      >
        Checked {steps.length} {steps.length === 1 ? "step" : "steps"}
      </button>
      {open && (
        <ol
          id={panelId}
          className="mt-1 space-y-2 border-l border-rule pl-3 text-small"
        >
          {steps.map((step, i) => (
            <li key={`${step.tool}-${i}`} className="min-w-0">
              <p>{step.label}</p>
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs text-muted">
                {`${step.tool}(${JSON.stringify(step.args)})\n${JSON.stringify(step.result)}`}
              </pre>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ProposalCard({
  proposal,
  onApply,
  onDismiss,
}: {
  proposal: ProposalItem;
  onApply: () => void;
  onDismiss: () => void;
}) {
  const resultRef = useRef<HTMLParagraphElement>(null);
  const prevStatus = useRef(proposal.state.status);

  useEffect(() => {
    if (
      prevStatus.current === "pending" &&
      proposal.state.status !== "pending"
    ) {
      resultRef.current?.focus();
    }
    prevStatus.current = proposal.state.status;
  }, [proposal.state.status]);

  const st = proposal.state;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-rule bg-bg px-4 py-2.5">
      <div>
        <p
          className={
            st.status === "dismissed" ? "font-medium text-muted" : "font-medium"
          }
        >
          {proposal.change}
        </p>
        {st.status === "pending" && (
          <p className="text-small text-muted">Proposed, not applied</p>
        )}
      </div>
      {st.status === "pending" ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onApply}
            className="btn btn-primary py-2"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="btn btn-secondary py-2"
          >
            Dismiss
          </button>
        </div>
      ) : (
        <p
          ref={resultRef}
          tabIndex={-1}
          className={`w-full text-small ${st.status === "applied" ? "text-ink" : "text-muted"}`}
        >
          {st.status === "applied" && `Applied: ${st.message}`}
          {st.status === "not_applicable" && `Not applicable: ${st.message}`}
          {st.status === "dismissed" && "Dismissed"}
        </p>
      )}
    </div>
  );
}

/** Render one question-and-answer turn with live steps, answer, folded trace, proposals, or offline state. */
export function AssistantTurnView({
  turn,
  onApplyProposal,
  onDismissProposal,
}: {
  turn: ChatTurn;
  onApplyProposal: (turnId: string, proposal: ProposalItem) => void;
  onDismissProposal: (turnId: string, proposalId: string) => void;
}) {
  return (
    <li className="py-4 first:pt-0">
      <p className="font-medium">{turn.question}</p>

      {turn.status === "streaming" && (
        <div className="mt-2 text-small text-muted">
          {turn.steps.length === 0 ? (
            <p>Checking the line...</p>
          ) : (
            <ol className="space-y-1">
              {turn.steps.map((step, i) => (
                <li key={`${step.tool}-${i}`}>{step.label}</li>
              ))}
            </ol>
          )}
        </div>
      )}

      {turn.status === "done" && turn.answer !== null && (
        <>
          <p className="mt-2 whitespace-pre-line">{turn.answer}</p>
          {turn.proposals.length > 0 && (
            <div className="mt-3 space-y-2">
              {turn.proposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  proposal={p}
                  onApply={() => onApplyProposal(turn.id, p)}
                  onDismiss={() => onDismissProposal(turn.id, p.id)}
                />
              ))}
            </div>
          )}
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-small text-muted tabular-nums">
            {turn.tick !== null && (
              <span>Based on the line at {clock(turn.tick)}</span>
            )}
            {turn.model && <span>Answered by {turn.model}</span>}
          </p>
          <StepTrail steps={turn.steps} />
        </>
      )}

      {turn.status === "asleep" && (
        <>
          <p className="mt-2 text-small text-muted">
            The assistant is asleep.
            {turn.wakeAt ? ` It wakes at ${formatWakeTime(turn.wakeAt)}.` : ""}
            {turn.errorCode === "region"
              ? " The AI assistant is not offered in your region."
              : ""}
          </p>
          {turn.offlineAnswer && (
            <div className="mt-3 rounded-2xl border border-rule bg-bg p-4">
              <p className="text-small text-muted">{OFFLINE_LABEL}</p>
              <p className="mt-1">{turn.offlineAnswer}</p>
            </div>
          )}
          <StepTrail steps={turn.steps} />
        </>
      )}

      {turn.status === "error" && turn.errorCode && (
        <>
          <p className="mt-2 text-small text-muted">
            {errorMessage(turn.errorCode)}
          </p>
          <StepTrail steps={turn.steps} />
        </>
      )}
    </li>
  );
}
