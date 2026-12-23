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

/** All reports have the same size, so the size reveals nothing either. */
export interface Report {
  readonly tag: string;
  readonly member: string;
  readonly at: number;
  readonly action: 'report' | 'withdraw';
  readonly box: string;
  readonly signature: string;
}

const BOX_SIZE = 64;

const signedBytes = (report: Omit<Report, 'signature'>): Buffer =>
  encodeFields('report', [report.tag, report.member, String(report.at), report.action, report.box]);

const context = (tag: string, member: string): Buffer => encodeFields('box', [tag, member]);

function closeBox(details: ReportDetails, { tag, key }: EntrySecret, member: string): string {
  if (!REASONS.includes(details.reason) || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(details.month)) {
    throw new FraudListError('INVALID_REQUEST', 'The report needs a known reason and a month like 2026-12');
  }
  const plain = Buffer.alloc(BOX_SIZE, ' ');
  plain.write(JSON.stringify([details.reason, details.month]));
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(context(tag, member));
  return toText(Buffer.concat([nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()]));
}

export function openBox(report: Report, key: Uint8Array): ReportDetails {
  const bytes = Buffer.from(report.box, 'base64url');
  try {
    if (bytes.length !== 12 + BOX_SIZE + 16) throw new Error('Wrong size');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(context(report.tag, report.member)).setAuthTag(bytes.subarray(-16));
    const plain = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString();
    const [reason, month] = JSON.parse(plain) as [Reason, string];
    return { reason, month };
  } catch {
    throw new FraudListError('NOT_AUTHENTIC', 'A report could not be opened');
  }
}

export interface Author {
  readonly id: string;
  readonly key: KeyObject;
}

export function createReport(secret: EntrySecret, details: ReportDetails, author: Author, at = Date.now()): Report {
  const body = { tag: secret.tag, member: author.id, at, action: 'report' as const, box: closeBox(details, secret, author.id) };
  return { ...body, signature: signBytes(signedBytes(body), author.key) };
}

/** Take a report back, for example after a dispute. */
export function createWithdrawal(secret: Pick<EntrySecret, 'tag'>, author: Author, at = Date.now()): Report {
  const body = { tag: secret.tag, member: author.id, at, action: 'withdraw' as const, box: '' };
  return { ...body, signature: signBytes(signedBytes(body), author.key) };
}

export const isGenuine = (report: Report, publicKey: string): boolean =>
  isSigned(signedBytes(report), report.signature, publicKey);
