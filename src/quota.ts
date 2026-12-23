import { FraudListError } from './errors.ts';

export interface Quota {
  /** Take `count` lookups or throw. */
  take(member: string, count: number): void;
}

/**
 * Phone numbers and account numbers can be guessed one by one. The holders
 * are the only way to test a guess, so this limit is what stops guessing.
 */
export function createQuota(options: { perDay: number; burst: number; now?: () => number }): Quota {
  const { perDay, burst, now = Date.now } = options;
  if (!(Number.isInteger(perDay) && Number.isInteger(burst) && perDay >= 1 && burst >= 1)) throw new FraudListError('INVALID_NETWORK', 'Quotas must be whole numbers of at least 1');
  // Counted in whole units, so no lookup is gained or lost by rounding.
  const lookup = 86_400_000;
  const full = burst * lookup;
  const buckets = new Map<string, { left: number; at: number }>();
  return {
    take(member, count) {
      const at = now();
      const bucket = buckets.get(member) ?? { left: full, at };
      const refill = Math.max(0, at - bucket.at) * perDay;
      const left = Math.min(full, bucket.left + refill);
      if (!Number.isInteger(count) || count < 1 || count * lookup > left) {
        buckets.set(member, { left, at });
        throw new FraudListError('QUOTA_EXCEEDED', 'Too many lookups, try again later');
      }
      buckets.set(member, { left: left - count * lookup, at });
    },
  };
}
