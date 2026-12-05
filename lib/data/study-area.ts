export const STUDY_AREA = {
  id: "gowanus",
  name: "Gowanus study area",
  bounds: { west: -74.003, south: 40.665, east: -73.984, north: 40.684 },
  floodScenario: {
    id: "moderate-current-sea-levels",
    queryUrl:
      "https://services6.arcgis.com/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Stormwater_Flood_Map_Moderate_Flood_With_Current_Sea_Levels/FeatureServer/0/query",
  },
} as const;

export type Point = { latitude: number; longitude: number };

const newYorkYear = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
});

export function previousNewYorkYear(date: Date): number {
  return Number(newYorkYear.format(date)) - 1;
}
