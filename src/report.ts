import { createCipheriv, createDecipheriv, randomBytes, type KeyObject } from 'node:crypto';
import { encodeFields, isSigned, signBytes, toText } from './bytes.ts';
import { FraudListError } from './errors.ts';
import type { EntrySecret } from './lookup.ts';

export const REASONS = ['money_mule', 'purchase_scam', 'account_takeover', 'fake_merchant', 'stolen_card', 'other'] as const;
export type Reason = (typeof REASONS)[number];

export interface ReportDetails {
  readonly reason: Reason;
  /** Month of the incident, `2026-12`. No exact dates, they can identify people. */
  readonly month: string;
}
