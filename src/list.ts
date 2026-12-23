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

export function createListOperator(options: {
  network: Network;
  key: KeyObject;
  /** Reports disappear after this many days unless they are repeated. */
  keepDays?: number;
  now?: () => number;
}) {
  const { network, key, keepDays = 180, now = Date.now } = options;
  const latest = new Map<string, Report>();
  let edition = 0;
  return {
    /** Withdrawals are remembered, so an old report cannot be sent again. */
    add(report: Report): void {
      checkReport(report, network, now());
      const slot = `${report.tag}/${report.member}`;
      const known = latest.get(slot);
      if (known && known.at >= report.at) throw new FraudListError('INVALID_REQUEST', 'A newer report exists');
      latest.set(slot, report);
    },

    publish(): FraudList {
      const createdAt = now();
      const oldest = createdAt - keepDays * 86_400_000;
      const reports = [...latest.values()]
        .filter(({ action, at }) => action === 'report' && at >= oldest)
        // Sorted by random-looking tags, so the order says nothing about time.
        .sort((a, b) => (`${a.tag}${a.member}` < `${b.tag}${b.member}` ? -1 : 1));
      const list = { version: 1 as const, edition: ++edition, createdAt, reports };
      return { ...list, signature: signBytes(listBytes(list), key) };
    },
  };
}

export type ListOperator = ReturnType<typeof createListOperator>;

export interface ListCheck {
  /** Highest edition seen before. Older ones are refused. */
  lastEdition?: number;
  maxAgeMs?: number;
  now?: number;
}

/** The operator cannot invent reports: every one needs its member's signature. */
export function verifyList(list: FraudList, network: Network, check: ListCheck = {}): FraudList {
  const { lastEdition = 0, maxAgeMs = 48 * 3_600_000, now = Date.now() } = check;
  if (list?.version !== 1 || !Array.isArray(list.reports) || !isSigned(listBytes(list), list.signature, network.list.publicKey)) {
    throw new FraudListError('NOT_AUTHENTIC', 'The list is not signed by its operator');
  }
  if (list.edition < lastEdition) throw new FraudListError('OLD_LIST', `Edition ${list.edition} is older than ${lastEdition}`);
  if (now - list.createdAt > maxAgeMs) throw new FraudListError('STALE_LIST', 'The list is too old, download it again');
  for (const report of list.reports) checkReport(report, network, now);
  return list;
}
