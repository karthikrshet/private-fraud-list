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

test('the result equals RFC 9497 with one undivided key', () => {
  const keys = createKeys();
  const secret = [1, 2].reduce((sum, i) => {
    const other = BigInt(i === 1 ? 2 : 1);
    const weight = Fn.mul(other, Fn.inv(Fn.sub(other, BigInt(i))));
    return Fn.add(sum, Fn.mul(weight, Fn.fromBytes(read(keys[i - 1]!.secretKey))));
  }, 0n);
  const input = new TextEncoder().encode('iban:GB82WEST12345698765432');
  const { voprf, oprf } = ristretto255_oprf;
  const { blind, blinded } = voprf.blind(input);
  const publicKey = Point.BASE.multiply(secret).toBytes();
  const single = voprf.blindEvaluate(Fn.toBytes(secret), publicKey, blinded);
  const parts = keys.slice(1).map(({ index, secretKey, publicKey: pk }) =>
    ({ index, point: voprf.blindEvaluate(read(secretKey), read(pk), blinded).evaluated }));
  assert.deepEqual(
    oprf.finalize(input, blind, combinePoints(parts)),
    voprf.finalize(input, blind, single.evaluated, blinded, publicKey, single.proof),
  );
});

test('one share alone gives a wrong result', () => {
  const base = Point.BASE.multiply(7n);
  const answers = createKeys().map(({ index, secretKey }) => ({ index, point: base.multiply(Fn.fromBytes(read(secretKey))).toBytes() }));
  assert.notDeepEqual(combinePoints(answers.slice(0, 1)), combinePoints(answers.slice(0, 2)));
});

test('a wrong share is traced to its sender', async () => {
  const dealings = deal();
  const wrong = { ...dealings[1]!, shares: { ...dealings[1]!.shares, 1: dealings[0]!.shares[1]! } };
  await assert.rejects(async () => combineShares(1, size, [dealings[0]!, wrong, dealings[2]!]), /Holder 2 sent a share/);
});

test('missing, repeated or mismatched dealings are refused', async () => {
  const [a, b, c] = deal() as [ReturnType<typeof dealShares>, ReturnType<typeof dealShares>, ReturnType<typeof dealShares>];
  await rejects('BAD_SHARE', () => combineShares(1, size, [a, b]));
  await rejects('BAD_SHARE', () => combineShares(1, size, [a, b, b]));
  await rejects('BAD_SHARE', () => combineShares(1, size, [a, b, dealShares(3, 1, 3)]));
  await rejects('BAD_SHARE', () => combineShares(1, size, [a, b, { ...c, commitments: [c.commitments[0]!, 'AAAA'] }]));
});

test('public keys can be recomputed from public data only', () => {
  const dealings = deal();
  const keys = [1, 2, 3].map((i) => combineShares(i, size, dealings.map((dealing) => dealingFor(dealing, i))));
  const open = dealings.map(({ from, commitments }) => ({ from, commitments }));
  assert.deepEqual(holderPublicKeys(open, size), keys.map(({ publicKey }) => publicKey));
});

test('impossible thresholds are refused', async () => {
  for (const [threshold, holders] of [[0, 3], [4, 3], [1.5, 3], [2, 51]] as const) {
    await rejects('INVALID_NETWORK', () => dealShares(1, threshold, holders));
  }
});
