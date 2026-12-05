"use client";

import { useEffect, useState, type FormEvent } from "react";
import { fetchCandidates, type CandidateState } from "./candidate-data";
import { CandidateResults } from "./candidate-results";
import { demoConstraints, parseConstraints, rainfallLabels } from "./constraints";

export function Dashboard({ aiConfigured }: { aiConfigured: boolean }) {
  const [constraints, setConstraints] = useState(demoConstraints);
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<CandidateState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const sourceLabel = candidates.status === "ready"
    ? (candidates.data.metadata.mode === "live" ? "Live NYC data" : "Sample data")
    : (candidates.status === "loading" ? "Loading data" : "Data unavailable");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetchCandidates(signal).then(
      (data) => {
        if (!signal.aborted) setCandidates({ status: "ready", data });
      },
      () => {
        if (!signal.aborted) setCandidates({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setCandidates({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  function updatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const inputs = parseConstraints(new FormData(event.currentTarget));
    if (!inputs) {
      setError("Enter a nonnegative budget and shift length, and a whole number of crews. Budget and crew hours must be within the supported range.");
      return;
    }
    setError("");
    setConstraints(inputs);
  }

  return (
    <main>
      <header className="hero">
        <div className="shell hero-content">
          <div>
            <h1>FloodZero AI</h1>
            <p>Urban resilience command center</p>
          </div>
          <span className="source">{sourceLabel}</span>
        </div>
      </header>

      <div className="shell content">
        <aside className="disclaimer" aria-label="Prototype disclaimer">
          Risk scores are heuristic planning priorities, not flood predictions. Coverage measures the share of the total heuristic score addressed by the selected sites.
        </aside>

        <div className="workspace">
          <section className="panel controls" aria-labelledby="controls-heading">
            <h2 id="controls-heading">Planning controls</h2>
            <form onSubmit={updatePlan}>
              <label>
                Rainfall scenario
                <select name="rainfallScenario" defaultValue={demoConstraints.rainfallScenario}>
                  {Object.entries(rainfallLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              <label>
                Available budget ($)
                <input name="budget" type="number" min="0" step="0.01" defaultValue={demoConstraints.budget} required />
              </label>
              <label>
                Maintenance crews
                <input name="availableCrews" type="number" min="0" step="1" defaultValue={demoConstraints.availableCrews} required />
              </label>
              <label>
                Hours per crew
                <input name="hoursPerCrew" type="number" min="0" step="any" defaultValue={demoConstraints.hoursPerCrew} required />
              </label>
              <button type="submit">Update plan</button>
              {error && <p role="alert">{error}</p>}
            </form>
          </section>

          <CandidateResults candidates={candidates} constraints={constraints} aiConfigured={aiConfigured} retry={retry} />
        </div>
      </div>
    </main>
  );
}
