import { createHash, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { FraudListError } from './errors.ts';

/** Encode fields as `u32 length || bytes` so text cannot move between fields. */
export function encodeFields(purpose: string, fields: ReadonlyArray<string | Uint8Array>): Buffer {
  return Buffer.concat([`private-fraud-list/${purpose}/v1`, ...fields].flatMap((field) => {
    const bytes = Buffer.from(field as string);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return [length, bytes];
  }));
}

export const sha256 = (data: string | Uint8Array): Buffer => createHash('sha256').update(data).digest();

export const toText = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

/** Decode base64url and insist on the expected length. */
export function fromText(text: unknown, length: number): Uint8Array {
  const bytes = typeof text === 'string' ? Buffer.from(text, 'base64url') : Buffer.alloc(0);
  if (bytes.length !== length || bytes.toString('base64url') !== text) {
    throw new FraudListError('INVALID_REQUEST', `Expected ${length} bytes in base64url`);
  }
  return new Uint8Array(bytes);
}
