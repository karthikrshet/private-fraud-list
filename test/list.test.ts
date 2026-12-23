import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { createClient, createListOperator, verifyList, type FraudList } from '../src/index.ts';
import { encodeFields, publicKeyText, sha256, signBytes } from '../src/bytes.ts';
import type { EntrySecret } from '../src/lookup.ts';
import { createReport, createWithdrawal, openBox } from '../src/report.ts';
import { HOUR, rejects, testNetwork } from './network.ts';

const secret: EntrySecret = { tag: Buffer.alloc(16, 5).toString('base64url'), key: new Uint8Array(32).fill(9) };
const details = { reason: 'money_mule', month: '2026-12' } as const;

test('a withdrawn report cannot be replayed', async () => {
  const { operator, authors: [acme], clock: { now } } = testNetwork();
  const report = createReport(secret, details, acme!, now);
  operator.add(report);
  operator.add(createWithdrawal(secret, acme!, now + 1));
  await rejects('INVALID_REQUEST', () => operator.add(report));
  assert.equal(operator.publish().reports.length, 0);
});
