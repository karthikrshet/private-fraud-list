import { FraudListError } from './errors.ts';

export interface Member {
  readonly id: string;
  readonly publicKey: string;
}

/** Public and identical for everyone. Distribute it over a trusted channel. */
export interface Network {
  readonly version: 1;
  /** Holders needed for a lookup. Fewer than this learn nothing. */
  readonly threshold: number;
  readonly holders: ReadonlyArray<{ readonly index: number; readonly publicKey: string; readonly url?: string }>;
  readonly list: { readonly publicKey: string; readonly url?: string };
  readonly members: readonly Member[];
}

export function checkNetwork(network: Network): Network {
  const invalid = (reason: string): never => {
    throw new FraudListError('INVALID_NETWORK', reason);
  };
  if (network?.version !== 1) invalid('Unsupported network version');
  const { threshold, holders, members } = network;
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > holders.length) invalid('The threshold cannot be reached');
  if (new Set(holders.map(({ index }) => index)).size !== holders.length) invalid('Two holders share an index');
  if (holders.some(({ index }) => !Number.isInteger(index) || index < 1)) invalid('Holder indexes start at 1');
  if (new Set(holders.map(({ publicKey }) => publicKey)).size !== holders.length) invalid('Two holders share a key');
  if (new Set(members.map(({ id }) => id)).size !== members.length) invalid('Two members share an id');
  // One company with two names could otherwise confirm its own reports.
  if (new Set(members.map(({ publicKey }) => publicKey)).size !== members.length) invalid('Two members share a key');
  return network;
}

export function findMember(network: Network, id: unknown): Member {
  const member = network.members.find((candidate) => candidate.id === id);
  if (!member) throw new FraudListError('NOT_AUTHENTIC', 'This is not a member of the network');
  return member;
}
