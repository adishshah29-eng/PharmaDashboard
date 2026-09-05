// Portfolio Fit % -> scorecard score (0-5) band mapping. The reference
// scorecard only documents one data point ("<5% -> 1 point"); the rest of
// this band is an assumption — adjust the thresholds here if ADIUVO's real
// rubric bands differ.
const FIT_BANDS: { max: number; score: number }[] = [
  { max: 5, score: 1 },
  { max: 15, score: 2 },
  { max: 30, score: 3 },
  { max: 50, score: 4 },
  { max: Infinity, score: 5 },
];

export function fitPercentToScore(fitPercent: number): number {
  for (const band of FIT_BANDS) {
    if (fitPercent < band.max) return band.score;
  }
  return 5;
}

export function portfolioFitPercent(
  exactMatches: number,
  totalPriorityProducts: number,
): number {
  if (totalPriorityProducts === 0) return 0;
  return (exactMatches / totalPriorityProducts) * 100;
}
