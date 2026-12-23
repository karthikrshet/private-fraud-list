import test from 'node:test';
import { checkNetwork, createQuota, type Network } from '../src/index.ts';
import { rejects, testNetwork } from './network.ts';

test('inconsistent networks are refused', async () => {
  const { network } = testNetwork();
  const [one, two, three] = network.holders;
  const [acme, blue] = network.members;
  const wrong: Array<Partial<Network>> = [
    { version: 2 as never }, { threshold: 0 }, { threshold: 4 }, { holders: [one!, one!, three!] }, { holders: [one!, { ...two!, publicKey: one!.publicKey }] },
    { holders: [{ ...one!, index: 0 }, two!] }, { members: [acme!, acme!] }, { members: [acme!, { ...blue!, publicKey: acme!.publicKey }] },
  ];
  for (const change of wrong) await rejects('INVALID_NETWORK', () => checkNetwork({ ...network, ...change }));
  await rejects('INVALID_NETWORK', () => createQuota({ perDay: 0, burst: 1 }));
});
