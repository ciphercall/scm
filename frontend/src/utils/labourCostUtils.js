/**
 * Resolve labour cost from sales API price fields.
 * Uses the first positive value in order: fPrice → cPrice → oPrice.
 */
export function resolveLabourCost({ fPrice, cPrice, oPrice } = {}) {
  const candidates = [fPrice, cPrice, oPrice];
  for (const raw of candidates) {
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) {
      return value;
    }
  }
  return 0;
}
