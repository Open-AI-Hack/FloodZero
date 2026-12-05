"use client";

import { useMemo, useState, type FormEvent } from "react";
import { calculatePlan } from "./calculate-plan";
import { demoConstraints, parseConstraints, rainfallLabels } from "./constraints";
import { PlanMetrics, PlanResults } from "./plan-results";
import { sampleCandidates } from "./sample-candidates";

export function Dashboard() {
  const [constraints, setConstraints] = useState(demoConstraints);
  const [error, setError] = useState("");
  const { plan } = useMemo(() => calculatePlan(sampleCandidates, constraints), [constraints]);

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
          <span className="source">Sample data</span>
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

          <div className="results">
            <p className="plan-status" role="status">
              {rainfallLabels[constraints.rainfallScenario]} rainfall · {sampleCandidates.length} sample sites evaluated · {plan.selectedSites.length} selected
            </p>
            <PlanMetrics plan={plan} constraints={constraints} />
            <section className="panel" aria-labelledby="map-heading">
              <h2 id="map-heading">Risk map</h2>
              <p className="muted">The map will show candidate locations and selected interventions when candidate data is connected.</p>
            </section>
            <PlanResults plan={plan} />
          </div>
        </div>
      </div>
    </main>
  );
}
