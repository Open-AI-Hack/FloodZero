import type { CandidateSite } from "@/types/floodzero";

// Illustrative dashboard data until the candidate-data endpoint is available.
export const sampleCandidates: CandidateSite[] = [
  {
    id: "sample-01", name: "9th Street at 2nd Avenue", neighborhood: "Gowanus",
    latitude: 40.6727, longitude: -73.9936,
    floodFrequency: 100, obstructionScore: 80, vulnerabilityScore: 64,
    estimatedCost: 7200, estimatedHours: 8,
  },
  {
    id: "sample-02", name: "Carroll Street at Nevins Street", neighborhood: "Gowanus",
    latitude: 40.678, longitude: -73.9897,
    floodFrequency: 80, obstructionScore: 72, vulnerabilityScore: 64,
    estimatedCost: 5100, estimatedHours: 6,
  },
  {
    id: "sample-03", name: "3rd Street at Bond Street", neighborhood: "Gowanus",
    latitude: 40.676, longitude: -73.9911,
    floodFrequency: 60, obstructionScore: 60, vulnerabilityScore: 56,
    estimatedCost: 3400, estimatedHours: 4,
  },
  {
    id: "sample-04", name: "Union Street at Bond Street", neighborhood: "Gowanus",
    latitude: 40.6795, longitude: -73.9892,
    floodFrequency: 55, obstructionScore: 44, vulnerabilityScore: 82,
    estimatedCost: 5700, estimatedHours: 7,
  },
  {
    id: "sample-05", name: "President Street at 3rd Avenue", neighborhood: "Gowanus",
    latitude: 40.6785, longitude: -73.9868,
    floodFrequency: 34, obstructionScore: 29, vulnerabilityScore: 45,
    estimatedCost: 2800, estimatedHours: 4,
  },
  {
    id: "sample-06", name: "Union Street at 4th Avenue", neighborhood: "Gowanus",
    latitude: 40.6775, longitude: -73.9828,
    floodFrequency: 17, obstructionScore: 21, vulnerabilityScore: 29,
    estimatedCost: 3600, estimatedHours: 5,
  },
];
