"use client";

import { divIcon, layerGroup, map as createMap, marker, tileLayer } from "leaflet";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";
import type { ScoredSite } from "@/types/floodzero";
import "leaflet/dist/leaflet.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function LeafletSiteMap({ sites, selectedIds }: { sites: ScoredSite[]; selectedIds: Set<string> }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const markers = useRef<LayerGroup | null>(null);
  const fittedLocations = useRef("");
  const [tileStatus, setTileStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!container.current) return;

    const view = createMap(container.current, { scrollWheelZoom: false, trackResize: false });
    const tiles = tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    });
    let failed = false;
    tiles.on("loading", () => {
      failed = false;
      setTileStatus("loading");
    });
    tiles.on("tileerror", () => {
      failed = true;
      setTileStatus("error");
    });
    tiles.on("load", () => {
      if (!failed) setTileStatus("ready");
    });
    tiles.addTo(view);
    map.current = view;
    markers.current = layerGroup().addTo(view);

    return () => {
      tiles.off();
      view.remove();
      map.current = null;
      markers.current = null;
      fittedLocations.current = "";
    };
  }, []);

  useEffect(() => {
    if (!map.current || !markers.current || !container.current) return;
    const view = map.current;
    const layer = markers.current;
    const element = container.current;
    const locations = sites.map(({ latitude, longitude }): [number, number] => [latitude, longitude]);
    const locationKey = JSON.stringify(locations);
    function resizeVisibleMap() {
      // Leaflet needs a measurable container to fit the bounds and place tiles.
      if (!element.clientWidth || !element.clientHeight) return;
      view.invalidateSize({ debounceMoveend: true });
      if (locationKey === fittedLocations.current) return;
      view.fitBounds(locations, { padding: [32, 32], maxZoom: 16 });
      fittedLocations.current = locationKey;
    }
    resizeVisibleMap();
    const observer = new ResizeObserver(resizeVisibleMap);
    observer.observe(element);

    layer.clearLayers();
    sites.forEach((site, index) => {
      const selected = selectedIds.has(site.id);
      const label = `${site.name}, ${site.riskLevel} priority, ${selected ? "selected" : "unselected"}`;
      const pin = marker(locations[index], {
        title: label,
        zIndexOffset: selected ? 100 : 0,
        icon: divIcon({
          className: `map-pin map-pin--${site.riskLevel}${selected ? " map-pin--selected" : ""}`,
          html: selected ? "✓" : site.riskLevel[0].toUpperCase(),
          iconSize: [26, 26],
        }),
      }).addTo(layer);
      pin.getElement()?.setAttribute("aria-label", label);
      pin.bindPopup(() => sitePopup(site, selected), { maxWidth: 240 });
    });

    return () => observer.disconnect();
  }, [sites, selectedIds]);

  return (
    <>
      <div className="map-canvas" ref={container} role="region" aria-label="Candidate risk map" />
      {tileStatus === "loading" && <p className="map-status" role="status">Loading street map…</p>}
      {tileStatus === "error" && <p className="map-status" role="status">Some street map tiles are unavailable. Site markers remain interactive.</p>}
    </>
  );
}

function sitePopup(site: ScoredSite, selected: boolean) {
  const popup = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = site.name;
  const score = document.createElement("div");
  score.textContent = `Risk score ${site.riskScore} · ${site.riskLevel} priority`;
  const resources = document.createElement("div");
  resources.textContent = `${dollars.format(site.estimatedCost)} · ${site.estimatedHours} work hours`;
  const status = document.createElement("div");
  status.textContent = selected ? "Selected for the plan" : "Unselected";
  popup.append(title, score, resources, status);
  return popup;
}
