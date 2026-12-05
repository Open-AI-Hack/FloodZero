import type { PlanComparison } from "@/lib/optimization";

const numbers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const signedNumbers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const signedDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", signDisplay: "exceptZero" });

export function PlanComparisonPanel({ comparison }: { comparison: PlanComparison }) {
  const { optimized, firstCome, difference, disclaimers } = comparison;
  const { metadata } = optimized;
  const siteNames = new Map(
    [...optimized.selectedSites, ...firstCome.selectedSites].map((site) => [site.id, site.name]),
  );
  const groups = [
    { label: "Selected by both", ids: difference.inBoth },
    { label: "Optimized only", ids: difference.onlyInOptimized },
    { label: "First-come only", ids: difference.onlyInFirstCome },
  ];
  const metrics = [
    [
      "Heuristic risk-score coverage",
      `${numbers.format(optimized.coveragePercentage)}%`,
      `${numbers.format(firstCome.coveragePercentage)}%`,
      `${signedNumbers.format(difference.coveragePointsGain)} pp`,
    ],
    ["Sites selected", numbers.format(optimized.selectedSites.length), numbers.format(firstCome.selectedSites.length), signedNumbers.format(difference.additionalSitesSelected)],
    ["Total cost", dollars.format(optimized.totalCost), dollars.format(firstCome.totalCost), signedDollars.format(difference.costDifference)],
    ["Crew hours", numbers.format(optimized.totalHours), numbers.format(firstCome.totalHours), signedNumbers.format(difference.hoursDifference)],
  ];

  return (
    <section className="panel comparison" aria-labelledby="comparison-heading">
      <h2 id="comparison-heading">Plan comparison</h2>
      <p className="muted">First-come checks sites in the order received from the data source.</p>
      <table>
        <caption>Difference is optimized minus first-come. Coverage differences are in percentage points (pp).</caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Optimized</th>
            <th scope="col">First-come</th>
            <th scope="col">Difference</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([label, optimized, firstCome, difference]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{optimized}</td>
              <td>{firstCome}</td>
              <td>{difference}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {metadata && metadata.algorithm !== "empty" && (
        <p className="comparison-note">
          {metadata.globallyOptimal
            ? "The optimized plan has the highest heuristic score under these constraints."
            : "The optimizer used an approximation. A higher-scoring feasible plan may exist."}
        </p>
      )}
      <details className="comparison-sites">
        <summary>Compare selected sites</summary>
        <div className="comparison-groups">
          {groups.map(({ label, ids }) => (
            <div key={label}>
              <h3>{label}</h3>
              {ids.length > 0 ? (
                <ul>{ids.map((id) => <li key={id}>{siteNames.get(id) ?? id}</li>)}</ul>
              ) : (
                <p className="muted">None</p>
              )}
            </div>
          ))}
        </div>
      </details>
      <ul className="data-warnings" aria-label="Comparison limitations">
        {disclaimers.map((disclaimer) => <li key={disclaimer}>{disclaimer}</li>)}
      </ul>
    </section>
  );
}
