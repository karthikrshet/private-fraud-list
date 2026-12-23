import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import {
  combineShares, createClient, createHolder, createListOperator, createQuota, dealShares, publicKeyText,
  type ErrorCode, type FraudList, type Network, type Report, type Transport,
} from '../src/index.ts';
import type { EvaluationRequest } from '../src/lookup.ts';

export const HOUR = 3_600_000;

export function createKeys(threshold = 2, holders = 3) {
  const dealings = Array.from({ length: holders }, (_, i) => dealShares(i + 1, threshold, holders));
  return dealings.map((_, i) => combineShares(i + 1, { threshold, holders }, dealings));
}

export function testNetwork({ perDay = 100_000, burst = 1_000 } = {}) {
  const clock = { now: 1_800_000_000_000 };
  const now = () => clock.now;
  const keys = createKeys();
  const listKey = generateKeyPairSync('ed25519').privateKey;
  const authors = ['acme-bank', 'blue-wallet', 'city-pay'].map((id) => ({ id, key: generateKeyPairSync('ed25519').privateKey }));
  const network: Network = {
    version: 1,
    threshold: 2,
    holders: keys.map(({ index, publicKey }) => ({ index, publicKey })),
    list: { publicKey: publicKeyText(listKey) },
    members: authors.map(({ id, key }) => ({ id, publicKey: publicKeyText(key) })),
  };
  const holders = keys.map((key) => createHolder(key, createQuota({ perDay, burst, now })));
  const operator = createListOperator({ network, key: listKey, now });

  /** Everything that ever left a company, for the privacy tests. */
  const seen: { requests: EvaluationRequest[]; reports: Report[]; lists: FraudList[] } = { requests: [], reports: [], lists: [] };
  const transportFor = (member: string): Transport => ({
    async evaluate(index, request) {
      seen.requests.push(request);
      return holders[index - 1]!.evaluate(member, request);
    },
    async download() {
      const list = operator.publish();
      seen.lists.push(list);
      return JSON.parse(JSON.stringify(list)) as FraudList;
    },
    async submit(report) {
      seen.reports.push(report);
      operator.add(report);
    },
  });
  const [acme, blue, city] = authors.map((author) =>
    createClient({ network, author, transport: transportFor(author.id), now })) as [Client, Client, Client];
  return { network, keys, listKey, authors, holders, operator, clock, seen, transportFor, acme, blue, city };
}
type Client = ReturnType<typeof createClient>;

export async function rejects(code: ErrorCode, action: () => unknown): Promise<void> {
  await assert.rejects(async () => action(), (error: { code?: string; message?: string }) => {
    assert.equal(error.code, code, error.message);
    return true;
  });
}
