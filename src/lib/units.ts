// Units inside a building: naming, commercial units and floor plans.

export const MAX_UNITS = 500;
export const MAX_FLOORS = 200;

export const isCommercial = (u: { type: string }) => u.type === "commercial";

/** Listing title of a unit, e.g. "Casa Verde – Unit 201", "Villa Rosa – Room 201", "Casa Verde – Commercial Unit 101". */
export const unitTitle = (buildingName: string, label: string, type: string, dorm = false) =>
  `${buildingName} – ${type === "commercial" ? "Commercial Unit" : dorm ? "Room" : "Unit"} ${label}`;

/** How many units a floor has: rooms or apartments, plus commercial units. */
export type FloorPlan = { floor: number; units: number; commercial: number };

/** Numbers the units on a floor (201, 202, …), commercial ones last, skipping numbers already used. */
export function unitsOnFloor(plan: FloorPlan, used: Set<string> = new Set()): { label: string; floor: number; commercial: boolean }[] {
  const out = [];
  for (let n = 1; out.length < plan.units + plan.commercial; n++) {
    const label = `${plan.floor}${String(n).padStart(2, "0")}`;
    if (used.has(label)) continue;
    used.add(label);
    out.push({ label, floor: plan.floor, commercial: out.length >= plan.units });
  }
  return out;
}
