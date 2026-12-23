import assert from 'node:assert/strict';
import test from 'node:test';
import { ristretto255, ristretto255_oprf } from '@noble/curves/ed25519.js';
import { combineShares, dealingFor, dealShares, holderPublicKeys } from '../src/index.ts';
import { combinePoints } from '../src/shares.ts';
import { createKeys, rejects } from './network.ts';

const { Point } = ristretto255;
const { Fn } = Point;
const size = { threshold: 2, holders: 3 };
const deal = () => [1, 2, 3].map((from) => dealShares(from, 2, 3));
const read = (text: string) => new Uint8Array(Buffer.from(text, 'base64url'));

test('every pair and all three holders agree', () => {
  const base = Point.BASE.multiply(7n);
  const answers = createKeys().map(({ index, secretKey }) => ({ index, point: base.multiply(Fn.fromBytes(read(secretKey))).toBytes() }));
  const [a, b, c] = answers as [typeof answers[0], typeof answers[0], typeof answers[0]];
  const results = [[a, b], [a, c], [b, c], [c, a], [a, b, c]].map((group) => Buffer.from(combinePoints(group)).toString('hex'));
  assert.equal(new Set(results).size, 1);
});
