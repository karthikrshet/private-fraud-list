import { randomBytes } from 'node:crypto';
import { encodeFields, isSigned, sha256, signBytes } from './bytes.ts';
import { FraudListError } from './errors.ts';
import { findMember, type Network } from './network.ts';
import type { Author } from './report.ts';

const WINDOW = 60_000;

/** `audience` names the server, so a request to one cannot be sent to another. */
const requestBytes = (audience: string, path: string, body: string, time: string, nonce: string): Buffer =>
  encodeFields('request', [audience, path, sha256(body), time, nonce]);

export function signRequest(author: Author, audience: string, path: string, body: string, now = Date.now()): Record<string, string> {
  const time = String(now);
  const nonce = randomBytes(16).toString('base64url');
  return {
    'x-member': author.id,
    'x-time': time,
    'x-nonce': nonce,
    'x-signature': signBytes(requestBytes(audience, path, body, time, nonce), author.key),
  };
}
