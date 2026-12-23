import assert from 'node:assert/strict';
import test from 'node:test';
import type { Identifier } from '../src/index.ts';
import { blindIdentifiers, toRequest, unblind, type EvaluationAnswer } from '../src/lookup.ts';
import { rejects, testNetwork } from './network.ts';

const iban: Identifier = { kind: 'iban', value: 'GB82WEST12345698765432' };

test('a holder cannot tell whether a question was asked before', () => {
  const requests = Array.from({ length: 50 }, () => toRequest(blindIdentifiers([iban])).blinded[0]);
  assert.equal(new Set(requests).size, 50);
});

test('different companies and holders derive the same entry', () => {
  const { network, holders } = testNetwork();
  const tagFrom = (pair: number[]) => {
    const blinded = blindIdentifiers([iban]);
    return unblind(blinded, pair.map((i) => holders[i]!.evaluate('acme-bank', toRequest(blinded))), network).secrets[0]!.tag;
  };
  assert.equal(new Set([[0, 1], [1, 2], [2, 0]].map(tagFrom)).size, 1);
});

test('a holder that uses another key is caught and skipped', () => {
  const { network, holders } = testNetwork();
  const { holders: strangers } = testNetwork();
  const blinded = blindIdentifiers([iban]);
  const ask = (holder: (typeof holders)[0]) => holder.evaluate('acme-bank', toRequest(blinded));
  const honest = unblind(blinded, [ask(holders[1]!), ask(holders[2]!)], network);
  const mixed = unblind(blinded, [ask(strangers[0]!), ask(holders[1]!), ask(holders[2]!)], network);
  assert.deepEqual(mixed.rejected, [1]);
  assert.equal(mixed.secrets[0]!.tag, honest.secrets[0]!.tag);
});

test('reordered, copied or damaged answers are refused', async () => {
  const { network, holders } = testNetwork();
  const blinded = blindIdentifiers([iban, { kind: 'phone', value: '+14155550123' }]);
  const [one, two] = holders.map((holder) => holder.evaluate('acme-bank', toRequest(blinded))) as [EvaluationAnswer, EvaluationAnswer];
  const bad: unknown[] = [
    { ...two, evaluated: [...two.evaluated].reverse() }, { ...two, evaluated: one.evaluated }, { ...two, evaluated: two.evaluated.slice(1) },
    { ...two, proof: one.proof }, { ...two, index: 3 }, { ...two, index: 9 }, one, null, {},
  ];
  for (const answer of bad) await rejects('NOT_ENOUGH_HOLDERS', () => unblind(blinded, [one, answer as EvaluationAnswer], network));
});

test('empty and oversized batches are refused', async () => {
  await rejects('INVALID_REQUEST', () => blindIdentifiers([]));
  await rejects('INVALID_REQUEST', () => blindIdentifiers(Array(101).fill(iban)));
});
