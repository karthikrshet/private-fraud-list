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
