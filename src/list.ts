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

const FUTURE = 5 * 60_000;

function checkReport(report: Report, network: Network, now: number): void {
  fromText(report?.tag, 16);
  if (!Number.isSafeInteger(report.at) || report.at > now + FUTURE) {
    throw new FraudListError('INVALID_REQUEST', 'The report is dated in the future');
  }
  if (report.action === 'report' ? report.box?.length !== 123 : report.action !== 'withdraw' || report.box !== '') {
    throw new FraudListError('INVALID_REQUEST', 'The report has the wrong shape');
  }
  if (!isGenuine(report, findMember(network, report.member).publicKey)) {
    throw new FraudListError('NOT_AUTHENTIC', 'The report is not signed by this member');
  }
}
