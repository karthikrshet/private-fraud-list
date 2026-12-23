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

test('no identifier, reason or match ever leaves the company', async () => {
  const { acme, city, seen } = testNetwork();
  await acme.report(mule, details);
  await city.refresh();
  await city.check([mule]);
  const traffic = JSON.stringify(seen);
  const raw = 'GB82WEST12345698765432';
  const { createHash } = await import('node:crypto');
  for (const secret of [raw, 'money_mule', ...['hex', 'base64url'].map((format) => createHash('sha256').update(`iban:${raw}`).digest(format as 'hex'))]) {
    assert.ok(!traffic.includes(secret), secret);
  }
  const lookups = seen.requests.flatMap(({ blinded }) => blinded);
  assert.equal(new Set(lookups).size, 2, 'the report and the check use unrelated values');
  assert.ok(!lookups.includes(seen.reports[0]!.tag));
});

test('checks work while one of three holders is offline, not two', async () => {
  const { acme, city, network, authors, transportFor, clock } = testNetwork();
  await acme.report(mule, details);
  await city.refresh();
  const withOffline = (offline: number[]) => {
    const transport = transportFor('city-pay');
    return createClient({
      network, author: authors[2]!, now: () => clock.now,
      transport: { ...transport, evaluate: async (index, request) => {
        if (offline.includes(index)) throw new Error('offline');
        return transport.evaluate(index, request);
      } },
    });
  };
  assert.equal((await withOffline([1]).check([mule]))[0]!.listed, true);
  await rejects('NOT_ENOUGH_HOLDERS', () => withOffline([1, 2]).check([mule]));
});

test('a holder that lies is named and does not change the result', async () => {
  const { acme, network, authors, transportFor, clock } = testNetwork();
  const liar = testNetwork().holders[0]!;
  await acme.report(mule, details);
  const transport = transportFor('city-pay');
  const client = createClient({
    network, author: authors[2]!, now: () => clock.now,
    transport: { ...transport, evaluate: async (index, request) => (index === 1 ? liar.evaluate('x', request) : transport.evaluate(index, request)) },
  });
  assert.equal((await client.check([mule]))[0]!.listed, true);
  assert.deepEqual(client.misbehavingHolders, [1]);
});

test('reports accept only known reasons and whole months', async () => {
  const { acme } = testNetwork();
  for (const bad of [{ reason: 'John Smith did it', month: '2026-12' }, { reason: 'other', month: '2026-12-23' }, { reason: 'other', month: '2026-13' }]) {
    await rejects('INVALID_REQUEST', () => acme.report(mule, bad as never));
  }
});

test('a member learns that its quota is used up', async () => {
  const { acme } = testNetwork({ perDay: 1, burst: 2 });
  await acme.check([mule, clean]);
  await rejects('QUOTA_EXCEEDED', () => acme.check([mule]));
});
