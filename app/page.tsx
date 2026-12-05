const workspaceSections = [
  ["Scenario inputs", "Planning controls", "Budget, rainfall severity, crew count, and shift capacity will be configured here."],
  ["Neighborhood view", "Risk map", "Candidate sites and selected interventions will appear on an interactive map."],
  ["Decision summary", "Plan metrics", "Cost, capacity, selected sites, and heuristic risk-score coverage will be summarized here."],
  ["Field operations", "Intervention plan", "A prioritized, constraint-aware action list will help crews prepare before a storm."],
] as const;

export default function Home() {
  return (
    <main>
      <header className="hero">
        <div className="shell hero__content">
          <div>
            <p className="kicker">Neighborhood flood-preparation prototype</p>
            <h1>FloodZero AI</h1>
            <p className="subtitle">Urban resilience command center</p>
          </div>
          <span className="status">Foundation ready</span>
        </div>
      </header>

      <div className="shell content">
        <aside className="disclaimer" aria-label="Prototype disclaimer">
          <strong>Planning prototype:</strong> Results are heuristic priorities, not flood predictions.
          Risk-score coverage must not be interpreted as flooding prevented.
        </aside>

        <section className="intro" aria-labelledby="workspace-heading">
          <div>
            <p className="section-label">Shared workspace</p>
            <h2 id="workspace-heading">Prepare a neighborhood before severe rainfall</h2>
          </div>
          <p>The completed flow connects candidate data, transparent risk scoring, constrained optimization, and an optional AI explanation.</p>
        </section>

        <section className="workspace-grid" aria-label="Application feature placeholders">
          {workspaceSections.map(([eyebrow, title, description], index) => (
            <article className="workspace-card" key={title}>
              <div className="workspace-card__topline"><span>{eyebrow}</span><span aria-hidden="true">0{index + 1}</span></div>
              <h3>{title}</h3>
              <p>{description}</p>
              <div className="placeholder" aria-hidden="true"><span /><span /><span /></div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
