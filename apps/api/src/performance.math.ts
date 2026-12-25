export const performanceKeys = ['quality', 'timeliness', 'price', 'compliance', 'service'] as const;
export type PerformanceDimension = (typeof performanceKeys)[number];
export type PerformanceValues = Record<PerformanceDimension, number>;
export type PerformancePolicy = PerformanceValues & { continueMin: number; improveMin: number };

export function scorePerformance(scores: PerformanceValues, policy: PerformancePolicy) {
  const weightTotal = performanceKeys.reduce((sum, key) => sum + policy[key], 0);
  if (Math.abs(weightTotal - 100) > 0.0001 || policy.improveMin < 0 || policy.continueMin > 100 || policy.improveMin >= policy.continueMin) throw new Error('Invalid performance policy');
  if (performanceKeys.some(key => scores[key] < 0 || scores[key] > 100)) throw new Error('Score must be between 0 and 100');
  const total = Math.round(performanceKeys.reduce((sum, key) => sum + scores[key] * policy[key], 0)) / 100;
  const recommendation = total >= policy.continueMin ? 'CONTINUE' : total >= policy.improveMin ? 'IMPROVE' : 'REVIEW';
  return { total, recommendation } as const;
}
