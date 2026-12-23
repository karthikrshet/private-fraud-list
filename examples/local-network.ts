import { generateKeyPairSync } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  combineShares, createClient, createHolder, createListOperator, createQuota, dealingFor, dealShares, holderPublicKeys,
  holderServer, httpTransport, listServer, publicKeyText, type Network,
} from '../src/index.ts';

const size = { threshold: 2, holders: 3 };

// 1. Each key holder runs this on its own computer.
const dealings = [1, 2, 3].map((index) => dealShares(index, size.threshold, size.holders));
// 2. It sends every other holder one share, privately.
const inbox = (index: number) => dealings.map((dealing) => dealingFor(dealing, index));
// 3. It combines what it received. Nobody ever has the whole key.
const holderKeys = [1, 2, 3].map((index) => combineShares(index, size, inbox(index)));

const listKey = generateKeyPairSync('ed25519').privateKey;
const acme = { id: 'acme-bank', key: generateKeyPairSync('ed25519').privateKey };
const blue = { id: 'blue-wallet', key: generateKeyPairSync('ed25519').privateKey };

const publicKeys = holderPublicKeys(dealings, size);
const network: Network = {
  version: 1,
  threshold: size.threshold,
  holders: publicKeys.map((publicKey, i) => ({ index: i + 1, publicKey })),
  list: { publicKey: publicKeyText(listKey) },
  members: [acme, blue].map(({ id, key }) => ({ id, publicKey: publicKeyText(key) })),
};

const servers: Server[] = [];
const start = (server: Server) => new Promise<string>((resolve) => {
  servers.push(server);
  server.listen(0, 'localhost', () => resolve(`http://localhost:${(server.address() as AddressInfo).port}`));
});
const holderUrls = await Promise.all(holderKeys.map((key) =>
  start(holderServer(network, key.index, createHolder(key, createQuota({ perDay: 10_000, burst: 1_000 }))))));
const listUrl = await start(listServer(network, createListOperator({ network, key: listKey })));

const live: Network = {
  ...network,
  holders: network.holders.map((holder, i) => ({ ...holder, url: holderUrls[i]! })),
  list: { ...network.list, url: listUrl },
};
const connect = (author: typeof acme) =>
  createClient({ network: live, author, transport: httpTransport(live, author), minReports: 1 });

await connect(acme).report({ kind: 'iban', value: 'GB82 WEST 1234 5698 7654 32' }, { reason: 'money_mule', month: '2026-12' });
const [result] = await connect(blue).check([{ kind: 'iban', value: 'GB82WEST12345698765432' }]);
console.log(result);

for (const server of servers) server.close();
