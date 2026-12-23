import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { after, before } from 'node:test';
import { createClient, holderServer, httpTransport, listServer, type Network } from '../src/index.ts';
import { createRequestCheck, signRequest } from '../src/auth.ts';
import { rejects, testNetwork } from './network.ts';

const base = testNetwork();
base.clock.now = Date.now();
let network: Network;
const servers: Server[] = [];
const start = (server: Server) => new Promise<string>((resolve) => {
  servers.push(server);
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
});
before(async () => {
  const holders = await Promise.all(base.network.holders.map(async (holder) => ({
    ...holder, url: await start(holderServer(base.network, holder.index, base.holders[holder.index - 1]!)),
  })));
  network = { ...base.network, holders, list: { ...base.network.list, url: await start(listServer(base.network, base.operator)) } };
});
after(() => servers.forEach((server) => server.close()));

test('companies report and check over HTTP', async () => {
  const [acme, blue] = base.authors.map((author) => createClient({ network, author, transport: httpTransport(network, author), minReports: 1 }));
  await acme!.report({ kind: 'upi', value: 'quick.refund@okbank' }, { reason: 'purchase_scam', month: '2026-12' });
  const results = await blue!.check([{ kind: 'upi', value: 'Quick.Refund@okbank' }, { kind: 'upi', value: 'asha@okbank' }]);
  assert.deepEqual(results.map(({ confirmed }) => confirmed), [true, false]);
});

test('unsigned requests and unknown paths are refused', async () => {
  const post = (url: string, headers = {}, body = '{}') => fetch(url, { method: 'POST', body, headers }).then(({ status }) => status);
  const [holder] = network.holders;
  assert.equal(await post(`${holder!.url}/evaluate`), 401);
  assert.equal(await post(`${holder!.url}/constructor`), 404);
  assert.equal((await fetch(`${network.list.url}/list`)).status, 404);
  const headers = signRequest(base.authors[0]!, 'holder-1', '/evaluate', '{');
  assert.equal(await post(`${holder!.url}/evaluate`, headers, '{'), 400);
  assert.equal(await post(`${holder!.url}/evaluate`, headers, 'x'.repeat(20_000)), 400);
});
