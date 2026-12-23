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
