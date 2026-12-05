import type { PlanComparison } from "@/lib/optimization";

const numbers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const signedNumbers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const signedDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", signDisplay: "exceptZero" });

export function PlanComparisonPanel({ comparison }: { comparison: PlanComparison }) {
  const { optimized, firstCome, difference, disclaimers } = comparison;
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
      <ul className="data-warnings" aria-label="Comparison limitations">
        {disclaimers.map((disclaimer) => <li key={disclaimer}>{disclaimer}</li>)}
      </ul>
    </section>
  );
}
