import { useMemo } from "react";
import type { CandidatesResponse } from "@/lib/data/candidate-sites";
import type { PlanningConstraints } from "@/types/floodzero";
import { AiPanel } from "./ai-panel";
import { calculatePlan } from "./calculate-plan";
import type { CandidateState } from "./candidate-data";
import { rainfallLabels } from "./constraints";
import { PlanComparisonPanel } from "./plan-comparison";
import { PlanMetrics, PlanResults } from "./plan-results";
import { ResultTabs } from "./result-tabs";
import { RiskMap } from "./risk-map";

export function CandidateResults({
  candidates, constraints, aiConfigured, retry,
}: {
  candidates: CandidateState;
  constraints: PlanningConstraints;
  aiConfigured: boolean;
  retry: () => void;
}) {
  return (
    <div className="results">
      {candidates.status === "loading" && (
        <p className="plan-status" role="status">Loading candidate sites…</p>
      )}
      {candidates.status === "error" && (
        <div className="panel candidate-error">
          <p role="alert">Candidate sites could not be loaded.</p>
          <button type="button" className="retry-button" onClick={retry}>Retry loading sites</button>
        </div>
      )}
      {candidates.status === "ready" && (
        <LoadedResults data={candidates.data} constraints={constraints} aiConfigured={aiConfigured} />
      )}
    </div>
  );
}

function LoadedResults({
  data, constraints, aiConfigured,
}: {
  data: CandidatesResponse;
  constraints: PlanningConstraints;
  aiConfigured: boolean;
}) {
  const { sites, metadata } = data;
  const comparison = useMemo(() => calculatePlan(sites, constraints), [sites, constraints]);
  const { optimized: plan, scoredSites } = comparison;

  return (
    <>
      <div className="plan-status">
        <p role="status">
          {rainfallLabels[constraints.rainfallScenario]} rainfall · {metadata.siteCount} {metadata.mode} {metadata.siteCount === 1 ? "site" : "sites"} evaluated · {plan.selectedSites.length} selected
        </p>
        {metadata.warnings.length > 0 && (
          <ul className="data-warnings" aria-label="Candidate data notes">
            {metadata.warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        )}
      </div>
      <ResultTabs tabs={[
        { id: "metrics", label: "Plan metrics", content: <PlanMetrics plan={plan} constraints={constraints} /> },
        { id: "map", label: "Risk map", content: <RiskMap sites={scoredSites} selectedSites={plan.selectedSites} /> },
        { id: "interventions", label: "Intervention plan", content: <PlanResults plan={plan} /> },
        ...(sites.length > 0 ? [
          { id: "comparison", label: "Plan comparison", content: <PlanComparisonPanel comparison={comparison} /> },
          { id: "assistant", label: "Plan assistant", content: <AiPanel configured={aiConfigured} constraints={constraints} sites={sites} /> },
        ] : []),
      ]} />
    </>
  );
}
