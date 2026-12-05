import type { PlanningConstraints, RainfallScenario } from "@/types/floodzero";

export const demoConstraints: PlanningConstraints = {
  budget: 25_000,
  availableCrews: 3,
  hoursPerCrew: 8,
  rainfallScenario: "extreme",
};

export const rainfallLabels: Record<RainfallScenario, string> = {
  moderate: "Moderate",
  heavy: "Heavy",
  extreme: "Extreme",
};

export function parseConstraints(form: FormData): PlanningConstraints | undefined {
  const budget = readNumber(form, "budget");
  const availableCrews = readNumber(form, "availableCrews");
  const hoursPerCrew = readNumber(form, "hoursPerCrew");
  const rainfallScenario = form.get("rainfallScenario");

  if (
    budget === undefined || budget < 0 || budget > Number.MAX_SAFE_INTEGER ||
    availableCrews === undefined || availableCrews < 0 || !Number.isSafeInteger(availableCrews) ||
    hoursPerCrew === undefined || hoursPerCrew < 0 || hoursPerCrew > Number.MAX_SAFE_INTEGER ||
    availableCrews * hoursPerCrew > Number.MAX_SAFE_INTEGER ||
    (rainfallScenario !== "moderate" && rainfallScenario !== "heavy" && rainfallScenario !== "extreme")
  ) {
    return undefined;
  }

  return { budget, availableCrews, hoursPerCrew, rainfallScenario };
}

function readNumber(form: FormData, name: string): number | undefined {
  const entry = form.get(name);
  if (typeof entry !== "string" || !entry.trim()) return undefined;
  const value = Number(entry);
  return Number.isFinite(value) ? value : undefined;
}
