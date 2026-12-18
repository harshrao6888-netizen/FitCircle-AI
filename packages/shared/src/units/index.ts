import type { UnitSystem } from '../constants/enums';

/** Exact conversion factors. Canonical storage units are kg, cm and seconds. */
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

const round = (value: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
};

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const inToCm = (inches: number) => inches * CM_PER_IN;
export const cmToIn = (cm: number) => cm / CM_PER_IN;

/** Round a canonical kg/cm value for storage (3 decimals keeps lb round-trips exact to 0.01). */
export const toStorage = (value: number) => round(value, 3);

export const weightUnit = (system: UnitSystem) => (system === 'metric' ? 'kg' : 'lb');
export const lengthUnit = (system: UnitSystem) => (system === 'metric' ? 'cm' : 'in');

/** Canonical kg → display number in the user's unit system. */
export function displayWeight(kg: number, system: UnitSystem, decimals = 1): number {
  return round(system === 'metric' ? kg : kgToLb(kg), decimals);
}

/** User-entered weight in their unit system → canonical kg for storage. */
export function parseWeight(value: number, system: UnitSystem): number {
  return toStorage(system === 'metric' ? value : lbToKg(value));
}

export function displayLength(cm: number, system: UnitSystem, decimals = 1): number {
  return round(system === 'metric' ? cm : cmToIn(cm), decimals);
}

export function parseLength(value: number, system: UnitSystem): number {
  return toStorage(system === 'metric' ? value : inToCm(value));
}
