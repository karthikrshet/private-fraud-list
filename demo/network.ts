import { generateKeyPairSync } from 'node:crypto';
import {
  combineShares, createClient, createHolder, createListOperator, createQuota, dealShares, publicKeyText,
  type FraudList, type Network, type Transport,
} from '../src/index.ts';

const size = { threshold: 2, holders: 3 };
const deal = () => Array.from({ length: size.holders }, (_, i) => dealShares(i + 1, size.threshold, size.holders));
const keysFrom = (dealings: ReturnType<typeof deal>) => dealings.map((_, i) => combineShares(i + 1, size, dealings));

const keys = keysFrom(deal());
const listKey = generateKeyPairSync('ed25519').privateKey;
const authors = ['acme-bank', 'blue-wallet', 'city-pay'].map((id) => ({ id, key: generateKeyPairSync('ed25519').privateKey }));
const network: Network = {
  version: 1,
  threshold: size.threshold,
  holders: keys.map(({ index, publicKey }) => ({ index, publicKey })),
  list: { publicKey: publicKeyText(listKey) },
  members: authors.map(({ id, key }) => ({ id, publicKey: publicKeyText(key) })),
};
const quota = { perDay: 200, burst: 200 };
const honest = keys.map((key) => createHolder(key, createQuota(quota)));
const liars = keysFrom(deal()).map((key) => createHolder(key, createQuota(quota)));
const operator = createListOperator({ network, key: listKey });

export type Mode = 'working' | 'offline' | 'lying';
export const modes: Mode[] = ['working', 'working', 'working'];
/** The last value each key holder received. */
export const received: string[] = ['', '', ''];

function transportFor(member: string): Transport {
  return {
    async evaluate(index, request) {
      if (modes[index - 1] === 'offline') {
        received[index - 1] = '';
        throw new Error('offline');
      }
      received[index - 1] = request.blinded[0] ?? '';
      const holder = modes[index - 1] === 'lying' ? liars[index - 1]! : honest[index - 1]!;
      return holder.evaluate(member, request);
    },
    download: async () => operator.publish(),
    submit: async (report) => operator.add(report),
  };
}

export const seenByOperator = (): FraudList['reports'] => operator.publish().reports;

export const [acme, blue, city] = authors.map((author) =>
  createClient({ network, author, transport: transportFor(author.id) })) as [Client, Client, Client];
type Client = ReturnType<typeof createClient>;

await acme.report({ kind: 'iban', value: 'GB82WEST12345698765432' }, { reason: 'money_mule', month: '2026-11' });
await blue.report({ kind: 'iban', value: 'GB82WEST12345698765432' }, { reason: 'purchase_scam', month: '2026-12' });
await acme.report({ kind: 'upi', value: 'quick.refund@okbank' }, { reason: 'purchase_scam', month: '2026-12' });
received.fill('');
