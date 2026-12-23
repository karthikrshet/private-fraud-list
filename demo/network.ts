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
