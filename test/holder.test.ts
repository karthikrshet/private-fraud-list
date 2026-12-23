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
