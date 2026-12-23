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
