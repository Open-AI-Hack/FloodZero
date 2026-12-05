import dynamic from "next/dynamic";
import { useMemo } from "react";
import type { ScoredSite } from "@/types/floodzero";

const LeafletSiteMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <p className="map-canvas map-placeholder" role="status">Loading risk map…</p>,
});

export function RiskMap({ sites, selectedSites }: { sites: ScoredSite[]; selectedSites: ScoredSite[] }) {
  const selectedIds = useMemo(() => new Set(selectedSites.map((site) => site.id)), [selectedSites]);
  return (
    <section className="panel" aria-labelledby="map-heading">
      <h2 id="map-heading">Risk map</h2>
      {sites.length === 0 ? (
        <p className="muted">No candidate sites to show.</p>
      ) : (
        <>
          <ul className="map-legend" aria-label="Map legend">
            <li><span className="map-pin map-pin--low" aria-hidden="true">L</span> Low risk</li>
            <li><span className="map-pin map-pin--medium" aria-hidden="true">M</span> Medium risk</li>
            <li><span className="map-pin map-pin--high" aria-hidden="true">H</span> High risk</li>
            <li><span className="map-pin map-pin--selected" aria-hidden="true">✓</span> Selected</li>
          </ul>
          <LeafletSiteMap sites={sites} selectedIds={selectedIds} />
        </>
      )}
    </section>
  );
}
