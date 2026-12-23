import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient, type Identifier } from '../src/index.ts';
import { HOUR, rejects, testNetwork } from './network.ts';

const mule: Identifier = { kind: 'iban', value: 'GB82 WEST 1234 5698 7654 32' };
const clean: Identifier = { kind: 'iban', value: 'DE89370400440532013000' };
const details = { reason: 'money_mule', month: '2026-12' } as const;

test('one report lists an account, two companies confirm it', async () => {
  const { acme, blue, city } = testNetwork();
  await acme.report(mule, details);
  await city.refresh();
  assert.deepEqual((await city.check([mule, clean])).map(({ listed, confirmed }) => [listed, confirmed]), [[true, false], [false, false]]);
  await blue.report({ ...mule, value: 'gb82west12345698765432' }, { ...details, reason: 'purchase_scam' });
  await city.refresh();
  const [result] = await city.check([mule]);
  assert.equal(result!.confirmed, true);
  assert.deepEqual(result!.reports.map(({ member, reason }) => `${member} ${reason}`).sort(), ['acme-bank money_mule', 'blue-wallet purchase_scam']);
});

test('one company cannot confirm its own report', async () => {
  const { acme, city, clock } = testNetwork();
  for (let i = 0; i < 5; i++) {
    clock.now += 1;
    await acme.report(mule, details);
  }
  await city.refresh();
  const [result] = await city.check([mule]);
  assert.equal(result!.confirmed, false);
  assert.equal(result!.reports.length, 1);
});

test('withdrawn and old reports disappear', async () => {
  const { acme, blue, city, clock } = testNetwork();
  await acme.report(mule, details);
  await blue.report(clean, details);
  clock.now += 1;
  await acme.withdraw(mule);
  await city.refresh();
  assert.deepEqual((await city.check([mule, clean])).map(({ listed }) => listed), [false, true]);
  clock.now += 181 * 24 * HOUR;
  await city.refresh();
  assert.equal((await city.check([clean]))[0]!.listed, false);
});
