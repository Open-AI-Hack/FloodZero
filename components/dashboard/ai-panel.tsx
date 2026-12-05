"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { analyzeDrain } from "@/lib/ai/drain";
import type { CandidateSite, PlanningConstraints } from "@/types/floodzero";

interface Explanation {
  summary: string;
  priorities: string[];
  assumptions: string[];
  warnings: string[];
}

type DrainScreening = Awaited<ReturnType<typeof analyzeDrain>>;
type RequestState<T> =
  | { status: "idle" | "pending" }
  | { status: "error"; message: string }
  | { status: "success"; result: T };

export function AiPanel({
  configured, constraints, sites,
}: {
  configured: boolean;
  constraints: PlanningConstraints;
  sites: CandidateSite[];
}) {
  return (
    <section className="panel assistant-panel" aria-labelledby="assistant-heading">
      <h2 id="assistant-heading">Plan assistant</h2>
      <PlanExplanation key={JSON.stringify(constraints)} configured={configured} constraints={constraints} sites={sites} />
      <DrainPhotoScreening configured={configured} />
    </section>
  );
}

function PlanExplanation({
  configured, constraints, sites,
}: {
  configured: boolean;
  constraints: PlanningConstraints;
  sites: CandidateSite[];
}) {
  const { state, send } = useAssistantRequest<Explanation>();
  const pending = state.status === "pending";
  const buttonLabel = configured ? "Explain plan" : "Get basic explanation";

  function explain() {
    void send("/api/ai/plan", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objective: "Explain the current storm preparation plan.", constraints, sites }),
    });
  }

  return (
    <div className="assistant-feature">
      <h3>Plan explanation</h3>
      {!configured && <p className="muted">AI explanations are unavailable. A basic explanation is available.</p>}
      <button type="button" onClick={explain} disabled={pending}>{buttonLabel}</button>
      {pending && <p role="status">Preparing the plan explanation…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "success" && (
        <div role="status">
          <p>{state.result.summary}</p>
          <ResultList title="Priorities" items={state.result.priorities} />
          <ResultList title="Assumptions" items={state.result.assumptions} />
          <ResultList title="Notes" items={state.result.warnings} />
        </div>
      )}
    </div>
  );
}

function DrainPhotoScreening({ configured }: { configured: boolean }) {
  const { state, send, reset } = useAssistantRequest<DrainScreening>();
  const pending = state.status === "pending";

  function screen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || pending) return;
    void send("/api/ai/analyze-drain", { body: new FormData(event.currentTarget) });
  }

  return (
    <div className="assistant-feature">
      <h3>Drain photo screening</h3>
      {configured ? (
        <form onSubmit={screen}>
          <label htmlFor="drain-image">Drain photo</label>
          <p id="drain-image-hint" className="muted">JPEG or PNG, up to 4 MiB.</p>
          <input
            id="drain-image"
            name="image"
            type="file"
            accept="image/jpeg,image/png"
            aria-describedby="drain-image-hint"
            onChange={reset}
            disabled={pending}
            required
          />
          <button type="submit" disabled={pending}>Screen photo</button>
        </form>
      ) : (
        <p className="muted">Drain photo screening is unavailable until AI is configured.</p>
      )}
      {pending && <p role="status">Screening the photo…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "success" && (
        <div role="status">
          <p>
            {state.result.obstructionScore === null
              ? "Visible obstruction could not be assessed."
              : `Estimated visible obstruction ${state.result.obstructionScore}/100.`}
            {" "}Confidence is {state.result.confidence}.
          </p>
          {state.result.inspectionRecommended && <p><strong>Inspection recommended.</strong></p>}
          <p>{state.result.reasoning}</p>
          <ResultList title="Visible conditions" items={state.result.visibleConditions} />
          <ResultList title="Screening notes" items={state.result.warnings} />
        </div>
      )}
    </div>
  );
}

function ResultList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </>
  );
}

function useAssistantRequest<T>() {
  const [state, setState] = useState<RequestState<T>>({ status: "idle" });
  const pendingRequest = useRef<AbortController | null>(null);

  useEffect(() => () => pendingRequest.current?.abort(), []);

  async function send(url: string, options: RequestInit) {
    if (pendingRequest.current) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setState({ status: "pending" });

    try {
      const response = await fetch(url, { ...options, method: "POST", signal: controller.signal });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        const message = data?.error?.message;
        setState({ status: "error", message: typeof message === "string" ? message : "The request failed. Try again." });
        return;
      }
      setState({ status: "success", result: data as T });
    } catch {
      if (!controller.signal.aborted) setState({ status: "error", message: "The request failed. Try again." });
    } finally {
      pendingRequest.current = null;
    }
  }

  return { state, send, reset: () => setState({ status: "idle" }) };
}
