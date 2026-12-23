import assert from 'node:assert/strict';
import test from 'node:test';
import { createHolder, createQuota } from '../src/index.ts';
import { blindIdentifiers, toRequest } from '../src/lookup.ts';
import { createKeys, HOUR, rejects } from './network.ts';

const key = createKeys()[0]!;
const holder = createHolder(key, createQuota({ perDay: 1_000, burst: 1_000 }));
const phone = (n: number) => ({ kind: 'phone', value: `+1415555${String(n).padStart(4, '0')}` }) as const;

test('invalid points, the neutral point and odd shapes are refused', async () => {
  const neutral = Buffer.alloc(32).toString('base64url');
  const outside = Buffer.alloc(32, 0xff).toString('base64url');
  for (const blinded of [[neutral], [outside], ['AAAA'], [''], [null], [], 'x', undefined, Array(101).fill(neutral)]) {
    await rejects('INVALID_REQUEST', () => holder.evaluate('a', { blinded } as never));
  }
});

test('guessing stops at the quota and resumes slowly', async () => {
  let now = 0;
  const limited = createHolder(key, createQuota({ perDay: 24, burst: 10, now: () => now }));
  const ask = (member: string, count: number) =>
    limited.evaluate(member, toRequest(blindIdentifiers(Array.from({ length: count }, (_, i) => phone(i)))));
  ask('guesser', 10);
  await rejects('QUOTA_EXCEEDED', () => ask('guesser', 1));
  ask('honest', 10);
  now += 2 * HOUR;
  ask('guesser', 2);
  await rejects('QUOTA_EXCEEDED', () => ask('guesser', 1));
});

test('a batch costs one lookup per item', async () => {
  const limited = createHolder(key, createQuota({ perDay: 1, burst: 5 }));
  await rejects('QUOTA_EXCEEDED', () => limited.evaluate('a', toRequest(blindIdentifiers([1, 2, 3, 4, 5, 6].map(phone)))));
  assert.equal(limited.evaluate('a', toRequest(blindIdentifiers([1, 2, 3, 4, 5].map(phone)))).evaluated.length, 5);
});
