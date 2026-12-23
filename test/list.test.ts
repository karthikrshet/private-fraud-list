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

test('reports from outsiders or in a false name are refused', async () => {
  const { operator, authors: [acme, blue], clock: { now } } = testNetwork();
  const outsider = { id: 'mallory', key: generateKeyPairSync('ed25519').privateKey };
  await rejects('NOT_AUTHENTIC', () => operator.add(createReport(secret, details, outsider, now)));
  await rejects('NOT_AUTHENTIC', () => operator.add(createReport(secret, details, { id: 'acme-bank', key: outsider.key }, now)));
  await rejects('NOT_AUTHENTIC', () => operator.add({ ...createReport(secret, details, acme!, now), member: blue!.id }));
});

test('malformed and future reports are refused', async () => {
  const { operator, authors: [acme], clock: { now } } = testNetwork();
  const report = createReport(secret, details, acme!, now);
  await rejects('INVALID_REQUEST', () => operator.add(createReport(secret, details, acme!, now + HOUR)));
  for (const change of [{ tag: 'short' }, { at: NaN }, { action: 'delete' }, { box: 'AAAA' }, { action: 'withdraw' }]) {
    await rejects('INVALID_REQUEST', () => operator.add({ ...report, ...change } as never));
  }
});

test('members notice invented and changed reports', async () => {
  const { network, listKey, operator, authors: [acme], clock: { now } } = testNetwork();
  operator.add(createReport(secret, details, acme!, now));
  const list = operator.publish();
  verifyList(list, network, { now });
  await rejects('NOT_AUTHENTIC', () => verifyList({ ...list, reports: [] }, network, { now }));
  await rejects('NOT_AUTHENTIC', () => verifyList({ ...list, edition: 99 }, network, { now }));

  // The operator signs with its real key, but cannot sign for acme-bank.
  const fake = { id: 'acme-bank', key: generateKeyPairSync('ed25519').privateKey };
  const lenient = createListOperator({
    network: { ...network, members: [{ id: 'acme-bank', publicKey: publicKeyText(fake.key) }] },
    key: listKey, now: () => now,
  });
  lenient.add(createReport(secret, details, fake, now));
  await rejects('NOT_AUTHENTIC', () => verifyList(lenient.publish(), network, { now }));
});

test('old editions and stale lists are refused', async () => {
  const { network, operator, clock: { now } } = testNetwork();
  const first = operator.publish();
  const second = operator.publish();
  verifyList(second, network, { now, lastEdition: 1 });
  await rejects('OLD_LIST', () => verifyList(first, network, { now, lastEdition: 2 }));
  await rejects('STALE_LIST', () => verifyList(second, network, { now: now + 49 * HOUR }));
});

test('a report opens only with the key of its identifier', async () => {
  const { authors: [acme, blue], clock: { now } } = testNetwork();
  const report = createReport(secret, details, acme!, now);
  assert.deepEqual(openBox(report, secret.key), details);
  await rejects('NOT_AUTHENTIC', () => openBox(report, new Uint8Array(32)));
  await rejects('NOT_AUTHENTIC', () => openBox({ ...report, member: blue!.id }, secret.key));
});

test('all reports have the same size and are sorted by tag', () => {
  const { operator, authors: [acme], clock: { now } } = testNetwork();
  for (let i = 9; i > 0; i--) {
    const tag = Buffer.alloc(16, i * 20).toString('base64url');
    operator.add(createReport({ ...secret, tag }, { reason: i % 2 ? 'other' : 'account_takeover', month: '2026-01' }, acme!, now + i));
  }
  const { reports }: FraudList = operator.publish();
  assert.equal(new Set(reports.map(({ box }) => box.length)).size, 1);
  assert.deepEqual(reports.map(({ tag }) => tag), reports.map(({ tag }) => tag).sort());
});

test('two genuine reports of one company do not count as two companies', async () => {
  const net = testNetwork();
  const { network, listKey, authors: [acme], clock, acme: client, seen } = net;
  const mule = { kind: 'iban', value: 'GB82WEST12345698765432' } as const;
  await client.report(mule, details);
  clock.now += 1;
  await client.report(mule, details);
  const reports = seen.reports;
  assert.equal(new Set(reports.map(({ member }) => member)).size, 1);
  const body = { version: 1 as const, edition: 50, createdAt: clock.now, reports };
  const signature = signBytes(encodeFields('list', [
    '50', String(clock.now), '2', sha256(encodeFields('reports', reports.map((report) => report.signature))),
  ]), listKey);
  const forged = createClient({
    network, author: acme!, now: () => clock.now,
    transport: { ...net.transportFor('acme-bank'), download: async () => ({ ...body, signature }) },
  });
  const [result] = await forged.check([mule]);
  assert.equal(result!.reports.length, 2);
  assert.equal(result!.confirmed, false);
});
