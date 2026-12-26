// 1,000 credits = $1.00 of upstream cost, and a request costs at least 1.
// Rounding first stops 0.007 * 1000 = 7.000000000000001 from costing 8.
export function creditsForCost(usd: number) {
  return Math.max(1, Math.ceil(Number((usd * 1000).toFixed(6))));
}
