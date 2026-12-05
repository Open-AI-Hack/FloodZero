import type { InterventionPlan, PlanningConstraints } from "@/types/floodzero";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const numbers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function PlanMetrics({ plan, constraints }: { plan?: InterventionPlan; constraints: PlanningConstraints }) {
  const metrics = [
    ["Sites selected", plan && numbers.format(plan.selectedSites.length)],
    ["Risk-score coverage", plan && `${numbers.format(plan.coveragePercentage)}%`],
    ["Total cost", plan && dollars.format(plan.totalCost)],
    ["Budget remaining", plan && dollars.format(plan.budgetRemaining)],
    ["Work hours used", plan && numbers.format(plan.totalHours)],
    ["Available crew hours", numbers.format(constraints.availableCrews * constraints.hoursPerCrew)],
  ];

  return (
    <section className="panel" aria-labelledby="metrics-heading">
      <h2 id="metrics-heading">Plan metrics</h2>
      <dl className="metrics">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? <span className="unavailable">Pending</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PlanResults({ plan }: { plan?: InterventionPlan }) {
  const sites = plan && [...plan.selectedSites].sort((a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name));

  return (
    <section className="panel" aria-labelledby="plan-heading">
      <h2 id="plan-heading">Intervention plan</h2>
      {plan?.warnings.map((warning) => <p key={warning}>{warning}</p>)}
      {!sites && <p className="muted">An intervention list will appear when a plan is available.</p>}
      {sites?.length === 0 && <p className="muted">No sites were selected for this plan.</p>}
      {!!sites?.length && (
        <ol className="site-list">
          {sites.map((site) => {
            const { floodContribution, obstructionContribution, vulnerabilityContribution, rainfallContribution } = site.scoreExplanation;

            return (
              <li key={site.id}>
                <article>
                  <div className="site-heading">
                    <h3>{site.name}</h3>
                    <span className={`risk risk--${site.riskLevel}`}>
                      {site.riskLevel} priority · {numbers.format(site.riskScore)}
                    </span>
                  </div>
                  <p className="muted">{dollars.format(site.estimatedCost)} · {numbers.format(site.estimatedHours)} estimated work hours</p>
                  <p className="score-detail">
                    Score points by factor · Flood history {numbers.format(floodContribution)} · Obstruction {numbers.format(obstructionContribution)}
                    {" · "}Vulnerability {numbers.format(vulnerabilityContribution)} · Rainfall {numbers.format(rainfallContribution)}
                  </p>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
