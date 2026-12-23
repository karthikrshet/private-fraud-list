import { FraudListError } from './errors.ts';
import type { FraudList, ListCheck } from './list.ts';
import { verifyList } from './list.ts';
import type { Identifier } from './identifiers.ts';
import { blindIdentifiers, toRequest, unblind, type EvaluationAnswer, type EvaluationRequest, type Unblinded } from './lookup.ts';
import { checkNetwork, type Network } from './network.ts';
import { createReport, createWithdrawal, openBox, type Author, type Report, type ReportDetails } from './report.ts';

/** Replace this to use another protocol, or to test without a network. */
export interface Transport {
  evaluate(holder: number, request: EvaluationRequest): Promise<EvaluationAnswer>;
  download(): Promise<FraudList>;
  submit(report: Report): Promise<void>;
}

export interface CheckResult {
  readonly listed: boolean;
  /** Enough different companies reported it. One alone could be wrong. */
  readonly confirmed: boolean;
  readonly reports: ReadonlyArray<ReportDetails & { readonly member: string; readonly at: number }>;
}

export interface ClientOptions {
  network: Network;
  author: Author;
  transport: Transport;
  /** Companies that must agree before an entry counts as confirmed. Default 2. */
  minReports?: number;
  now?: () => number;
}

async function lookUp(identifiers: readonly Identifier[], network: Network, transport: Transport): Promise<Unblinded> {
  const blinded = blindIdentifiers(identifiers);
  const request = toRequest(blinded);
  const settled = await Promise.allSettled(network.holders.map(({ index }) => transport.evaluate(index, request)));
  const answers = settled.filter((result) => result.status === 'fulfilled').map(({ value }) => value);
  // "Quota used up" helps more than "not enough answers".
  const overQuota = settled.find((result) =>
    result.status === 'rejected' && result.reason instanceof FraudListError && result.reason.code === 'QUOTA_EXCEEDED');
  if (answers.length < network.threshold && overQuota?.status === 'rejected') throw overQuota.reason;
  return unblind(blinded, answers, network);
}
