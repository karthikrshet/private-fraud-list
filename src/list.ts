import type { KeyObject } from 'node:crypto';
import { encodeFields, fromText, isSigned, sha256, signBytes } from './bytes.ts';
import { FraudListError } from './errors.ts';
import { findMember, type Network } from './network.ts';
import { isGenuine, type Report } from './report.ts';

/**
 * Members download all of it. Asking for one entry would tell the operator
 * which entry is interesting.
 */
export interface FraudList {
  readonly version: 1;
  /** Goes up by one with every edition. */
  readonly edition: number;
  readonly createdAt: number;
  readonly reports: readonly Report[];
  readonly signature: string;
}

const listBytes = (list: Omit<FraudList, 'signature'>): Buffer => encodeFields('list', [
  String(list.edition), String(list.createdAt), String(list.reports.length),
  sha256(encodeFields('reports', list.reports.map(({ signature }) => signature))),
]);
