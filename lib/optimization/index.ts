/**
 * Deterministic heuristic-priority planning, not flood prediction.
 * Exhaustive search uses O(2^n · n) time for at most 20 valid sites.
 * Two-dimensional 0/1 DP core uses O(n · B · H) time and memory, with a typed keep
 * table limited to 60M cells. Lexical tie reconstruction adds O(n log n) per
 * tied state; final reconstruction adds O(n · B · H) time.
 * CEIL resource discretization guarantees feasibility;
 * DP is globally optimal only when all valid resources are exact unit multiples.
 * Units coarsen up to 32 times before a non-optimal greedy fallback is used.
 * Optimization methods prioritize integer hundredths of risk, then real cost,
 * real hours, and finally the lexicographically sorted ID list.
 * Zero budget or zero work capacity selects nothing, including free sites.
 */
import type { ScoredSite } from "../../types/floodzero";
import { COMPARISON_DISCLAIMER, COVERAGE_DISCLAIMER } from "./types";
import type {
  InterventionPlanResult,
  OptimizationMetadata,
  PlanComparison,
  PlanningConstraints,
} from "./types";
export * from "./types";

const MAX_CELLS = 60_000_000;
const round = (value: number) => Math.round(value * 100) / 100;
const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byId = (a: ScoredSite, b: ScoredSite) => compareIds(a.id, b.id);
interface Choice {
  indices: number[];
  value: number;
  cost: number;
  hours: number;
}
const emptyChoice = (): Choice => ({ indices: [], value: 0, cost: 0, hours: 0 });

function lexLess(a: number[], b: number[], sites: ScoredSite[]): boolean {
  const left = a.map((i) => sites[i]!.id).sort(compareIds);
  const right = b.map((i) => sites[i]!.id).sort(compareIds);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return compareIds(left[i]!, right[i]!) < 0;
  }
  return left.length < right.length;
}

function better(a: Choice, b: Choice, sites: ScoredSite[]): boolean {
  if (a.value !== b.value) return a.value > b.value;
  if (a.cost !== b.cost) return a.cost < b.cost;
  if (a.hours !== b.hours) return a.hours < b.hours;
  return lexLess(a.indices, b.indices, sites);
}

function exhaustive(sites: ScoredSite[], budget: number, capacity: number): Choice {
  let best = emptyChoice();
  const indices: number[] = [];
  function visit(i: number, value: number, cost: number, hours: number) {
    if (i === sites.length) {
      const candidate = { indices, value, cost, hours };
      if (better(candidate, best, sites)) best = { ...candidate, indices: [...indices] };
      return;
    }
    visit(i + 1, value, cost, hours);
    const site = sites[i]!;
    if (cost + site.estimatedCost <= budget && hours + site.estimatedHours <= capacity) {
      indices.push(i);
      visit(
        i + 1,
        value + Math.round(site.riskScore * 100),
        cost + site.estimatedCost,
        hours + site.estimatedHours,
      );
      indices.pop();
    }
  }
  visit(0, 0, 0, 0);
  return best;
}

function dynamicProgramming(
  sites: ScoredSite[],
  budget: number,
  capacity: number,
  costUnit: number,
  hourUnit: number,
): Choice {
  const B = Math.floor(budget / costUnit);
  const H = Math.floor(capacity / hourUnit);
  const width = H + 1;
  const size = (B + 1) * width;
  const costs = sites.map((s) => Math.ceil(s.estimatedCost / costUnit));
  const hours = sites.map((s) => Math.ceil(s.estimatedHours / hourUnit));
  const keep = new Uint8Array(sites.length * size);
  let values = new Float64Array(size).fill(-Infinity);
  let realCosts = new Float64Array(size);
  let realHours = new Float64Array(size);
  values[0] = 0;
  function trace(row: number, state: number): number[] {
    const result: number[] = [];
    for (let i = row; i >= 0; i--) {
      if (keep[i * size + state]) {
        result.push(i);
        state -= costs[i]! * width + hours[i]!;
      }
    }
    return result.reverse();
  }
  for (let i = 0; i < sites.length; i++) {
    const site = sites[i]!;
    const dc = costs[i]!;
    const dh = hours[i]!;
    const nextValues = values.slice();
    const nextCosts = realCosts.slice();
    const nextHours = realHours.slice();
    for (let b = dc; b <= B; b++) {
      for (let h = dh; h <= H; h++) {
        const state = b * width + h;
        const previous = state - dc * width - dh;
        if (values[previous] === -Infinity) continue;
        const value = values[previous]! + Math.round(site.riskScore * 100);
        const cost = realCosts[previous]! + site.estimatedCost;
        const time = realHours[previous]! + site.estimatedHours;
        const currentValue = nextValues[state]!;
        const currentCost = nextCosts[state]!;
        const currentHours = nextHours[state]!;
        const wins =
          value > currentValue ||
          (value === currentValue &&
            (cost < currentCost ||
              (cost === currentCost &&
                (time < currentHours ||
                  (time === currentHours &&
                    lexLess([...trace(i - 1, previous), i], trace(i - 1, state), sites))))));
        if (wins) {
          nextValues[state] = value;
          nextCosts[state] = cost;
          nextHours[state] = time;
          keep[i * size + state] = 1;
        }
      }
    }
    values = nextValues;
    realCosts = nextCosts;
    realHours = nextHours;
  }
  let best = emptyChoice();
  for (let state = 0; state < size; state++) {
    if (values[state] === -Infinity) continue;
    const candidate = {
      value: values[state]!,
      cost: realCosts[state]!,
      hours: realHours[state]!,
      indices: trace(sites.length - 1, state),
    };
    if (better(candidate, best, sites)) best = candidate;
  }
  return best;
}

function greedy(sites: ScoredSite[], budget: number, capacity: number): Choice {
  const ranked = sites
    .map((site, i) => {
      const value = Math.round(site.riskScore * 100);
      const resource = site.estimatedCost / budget + site.estimatedHours / capacity;
      return { i, ratio: resource === 0 ? (value > 0 ? Infinity : 0) : value / resource };
    })
    .sort((a, b) => (a.ratio === b.ratio ? a.i - b.i : a.ratio > b.ratio ? -1 : 1));
  const result = emptyChoice();
  for (const { i } of ranked) {
    const site = sites[i]!;
    const value = Math.round(site.riskScore * 100);
    if (
      value > 0 &&
      result.cost + site.estimatedCost <= budget &&
      result.hours + site.estimatedHours <= capacity
    ) {
      result.indices.push(i);
      result.value += value;
      result.cost += site.estimatedCost;
      result.hours += site.estimatedHours;
    }
  }
  return result;
}

function validateInputs(sites: ScoredSite[], constraints: PlanningConstraints) {
  const warnings: string[] = [];
  function normalize(name: string, value: number): number {
    if (!Number.isFinite(value) || value < 0) {
      warnings.push(`${name} must be finite and nonnegative; treated as 0.`);
      return 0;
    }
    return value;
  }
  const budget = normalize("budget", constraints.budget);
  const crews = normalize("availableCrews", constraints.availableCrews);
  const hoursPerCrew = normalize("hoursPerCrew", constraints.hoursPerCrew);
  if (!Number.isInteger(crews))
    warnings.push("availableCrews is not an integer; using the supplied value.");
  const capacity = normalize("capacityHours", crews * hoursPerCrew);
  const excludedSiteIds: string[] = [];
  const seen = new Set<string>();
  const valid: ScoredSite[] = [];
  // Stable sorting preserves the first occurrence for duplicate IDs.
  for (const site of [...sites].sort(byId)) {
    if (seen.has(site.id)) {
      warnings.push(`Duplicate site ID ${site.id}; only the first occurrence is kept.`);
      continue;
    }
    seen.add(site.id);
    if (
      !Number.isFinite(site.estimatedCost) ||
      site.estimatedCost < 0 ||
      !Number.isFinite(site.estimatedHours) ||
      site.estimatedHours < 0 ||
      !Number.isFinite(site.riskScore)
    ) {
      excludedSiteIds.push(site.id);
      warnings.push(
        `Site ${site.id} excluded: invalid estimatedCost, estimatedHours, or riskScore.`,
      );
      continue;
    }
    if (site.estimatedCost === 0 || site.estimatedHours === 0)
      warnings.push(`Site ${site.id} has suspicious zero cost or hours; allowed.`);
    valid.push(site);
  }
  const oversized = valid.filter(
    (s) => s.estimatedCost > budget || s.estimatedHours > capacity,
  ).length;
  if (oversized)
    warnings.push(
      `${oversized} sites individually exceed budget or capacity; retained in candidate risk-score.`,
    );
  if (budget === 0) warnings.push("Zero budget: no interventions selected.");
  if (capacity === 0) warnings.push("Zero work capacity: no interventions selected.");
  const metadata: OptimizationMetadata = {
    algorithm: "empty",
    globallyOptimal: true,
    costUnit: 1,
    hourUnit: 0.25,
    capacityHours: capacity,
    candidateCount: valid.length,
    excludedSiteIds,
    disclaimers: [COVERAGE_DISCLAIMER],
  };
  return { budget, capacity, valid, warnings, metadata };
}

function summarizePlan(
  input: ReturnType<typeof validateInputs>,
  selectedSites: ScoredSite[],
): InterventionPlanResult {
  const { budget, capacity, valid, warnings, metadata } = input;
  const totalCost = selectedSites.reduce((sum, s) => sum + s.estimatedCost, 0);
  const totalHours = selectedSites.reduce((sum, s) => sum + s.estimatedHours, 0);
  // Re-summing in canonical ID order can differ from DP's accumulation by an
  // ulp. Tolerance applies only to this post-check, never to search feasibility.
  const costTolerance = 1e-9 * Math.max(1, budget);
  const hourTolerance = 1e-9 * Math.max(1, capacity);
  if (totalCost - budget > costTolerance || totalHours - capacity > hourTolerance)
    throw new Error("Optimizer selected an infeasible plan against real budget or capacity.");
  const candidateRiskScore = valid.reduce((sum, s) => sum + s.riskScore, 0);
  const riskScoreCovered = selectedSites.reduce((sum, s) => sum + s.riskScore, 0);
  const coveragePercentage =
    candidateRiskScore === 0 ? 0 : (riskScoreCovered / candidateRiskScore) * 100;
  const numericOutputs = [
    totalCost,
    budget - totalCost,
    totalHours,
    candidateRiskScore,
    riskScoreCovered,
    coveragePercentage,
  ];
  if (numericOutputs.some((v) => !Number.isFinite(v) || !Number.isFinite(round(v))))
    throw new Error("Plan totals exceed the finite numeric range.");
  return {
    selectedSites,
    totalCost: round(totalCost),
    budgetRemaining: round(budget - totalCost),
    totalHours: round(totalHours),
    riskScoreCovered: round(riskScoreCovered),
    candidateRiskScore: round(candidateRiskScore),
    coveragePercentage: round(coveragePercentage),
    warnings,
    metadata,
  };
}

export function createInterventionPlan(
  sites: ScoredSite[],
  constraints: PlanningConstraints,
): InterventionPlanResult {
  const input = validateInputs(sites, constraints);
  const { budget, capacity, valid, warnings, metadata } = input;
  let choice = emptyChoice();
  if (valid.length && budget > 0 && capacity > 0) {
    if (valid.length <= 20) {
      metadata.algorithm = "exhaustive";
      choice = exhaustive(valid, budget, capacity);
    } else {
      metadata.costUnit = Math.max(1, Math.ceil(budget / 5000));
      const cells = () =>
        valid.length *
        (Math.floor(budget / metadata.costUnit) + 1) *
        (Math.floor(capacity / metadata.hourUnit) + 1);
      for (let attempt = 0; cells() > MAX_CELLS && attempt < 32; attempt++) {
        if (budget / metadata.costUnit >= capacity / metadata.hourUnit) metadata.costUnit *= 2;
        else metadata.hourUnit *= 2;
      }
      if (cells() <= MAX_CELLS) {
        metadata.algorithm = "dynamic-programming";
        metadata.globallyOptimal = valid.every(
          (s) =>
            Number.isInteger(s.estimatedCost / metadata.costUnit) &&
            Number.isInteger(s.estimatedHours / metadata.hourUnit),
        );
        if (!metadata.globallyOptimal)
          metadata.disclaimers.push(
            "Exact only for the discretized problem; CEIL resource rounding can exclude a better real-valued plan.",
          );
        // Descending lexical processing makes a common future ID a prefix in
        // tie comparisons. This preserves lexical optimal substructure even
        // for zero-value, zero-resource sites (empty vs. nonempty ID lists).
        const dpSites = [...valid].sort((a, b) => -byId(a, b));
        choice = dynamicProgramming(
          dpSites,
          budget,
          capacity,
          metadata.costUnit,
          metadata.hourUnit,
        );
        choice.indices = choice.indices.map((i) => valid.indexOf(dpSites[i]!));
      } else {
        metadata.algorithm = "greedy-approximation";
        metadata.globallyOptimal = false;
        warnings.push(
          "DP exceeds the 60M-cell limit after coarsening; using a greedy approximation without a global optimality guarantee.",
        );
        choice = greedy(valid, budget, capacity);
      }
    }
  }
  const selectedSites = choice.indices.map((i) => valid[i]!).sort(byId);
  const plan = summarizePlan(input, selectedSites);
  selectedSites.sort((a, b) => b.riskScore - a.riskScore || byId(a, b));
  return plan;
}

/** Selects feasible sites in input order and returns them in selection order. */
export function createFirstComeBaseline(
  sites: ScoredSite[],
  constraints: PlanningConstraints,
): InterventionPlanResult {
  const input = validateInputs(sites, constraints);
  const { budget, capacity, valid, metadata } = input;
  metadata.algorithm = "first-come";
  metadata.globallyOptimal = false;
  const selectedSites: ScoredSite[] = [];
  if (budget > 0 && capacity > 0) {
    const eligible = new Set(valid);
    let cost = 0;
    let hours = 0;
    for (const site of sites) {
      // Delete on the first encounter, including when later duplicates share the same object.
      if (!eligible.delete(site)) continue;
      const nextCost = cost + site.estimatedCost;
      const nextHours = hours + site.estimatedHours;
      if (nextCost <= budget && nextHours <= capacity) {
        selectedSites.push(site);
        cost = nextCost;
        hours = nextHours;
      }
    }
  }
  return summarizePlan(input, selectedSites);
}

export function comparePlans(sites: ScoredSite[], constraints: PlanningConstraints): PlanComparison {
  const optimized = createInterventionPlan(sites, constraints);
  const firstCome = createFirstComeBaseline(sites, constraints);
  const optimizedIds = new Set(optimized.selectedSites.map((site) => site.id));
  const firstComeIds = new Set(firstCome.selectedSites.map((site) => site.id));
  const delta = (a: number, b: number) => Number((a - b).toFixed(2));
  return {
    optimized,
    firstCome,
    difference: {
      riskScoreCoveredGain: delta(optimized.riskScoreCovered, firstCome.riskScoreCovered),
      coveragePointsGain: delta(optimized.coveragePercentage, firstCome.coveragePercentage),
      additionalSitesSelected: optimizedIds.size - firstComeIds.size,
      costDifference: delta(optimized.totalCost, firstCome.totalCost),
      hoursDifference: delta(optimized.totalHours, firstCome.totalHours),
      onlyInOptimized: [...optimizedIds].filter((id) => !firstComeIds.has(id)).sort(compareIds),
      onlyInFirstCome: [...firstComeIds].filter((id) => !optimizedIds.has(id)).sort(compareIds),
      inBoth: [...optimizedIds].filter((id) => firstComeIds.has(id)).sort(compareIds),
    },
    disclaimers: [COVERAGE_DISCLAIMER, COMPARISON_DISCLAIMER],
  };
}
