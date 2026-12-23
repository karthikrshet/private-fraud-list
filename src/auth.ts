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

export function createRequestCheck(network: Network, audience: string, now: () => number = Date.now) {
  const seen = new Map<string, number>();
  return (headers: Readonly<Record<string, string | string[] | undefined>>, path: string, body: string): string => {
    const get = (name: string): string => (typeof headers[name] === 'string' ? headers[name] : '');
    const member = findMember(network, get('x-member'));
    const [time, nonce] = [get('x-time'), get('x-nonce')];
    const at = now();
    if (!/^\d{13}$/.test(time) || Math.abs(at - Number(time)) > WINDOW) {
      throw new FraudListError('NOT_AUTHENTIC', 'The request is too old or the clocks differ');
    }
    if (!isSigned(requestBytes(audience, path, body, time, nonce), get('x-signature'), member.publicKey)) {
      throw new FraudListError('NOT_AUTHENTIC', 'The request signature does not match');
    }
    for (const [key, expires] of seen) if (expires < at) seen.delete(key);
    const key = `${member.id}/${nonce}`;
    if (seen.has(key)) throw new FraudListError('NOT_AUTHENTIC', 'The request was already used');
    seen.set(key, at + 2 * WINDOW);
    return member.id;
  };
}
