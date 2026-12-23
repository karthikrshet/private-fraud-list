import { ristretto255_oprf } from '@noble/curves/ed25519.js';
import { hkdfSync } from 'node:crypto';
import { fromText, toText } from './bytes.ts';
import { FraudListError } from './errors.ts';
import { canonical, type Identifier } from './identifiers.ts';
import type { Network } from './network.ts';
import { combinePoints } from './shares.ts';

const { oprf, voprf } = ristretto255_oprf;
export const MAX_BATCH = 100;

/** Stays inside the company. `blinded` is the only part that is sent. */
export interface Blinded {
  readonly items: ReadonlyArray<{ readonly input: Uint8Array; readonly blind: Uint8Array; readonly blinded: Uint8Array }>;
}

/**
 * Each identifier becomes a curve point multiplied by a fresh random number.
 * The result is random: it says nothing about the identifier, not even
 * whether the same one was asked before.
 */
export function blindIdentifiers(identifiers: readonly Identifier[]): Blinded {
  if (identifiers.length < 1 || identifiers.length > MAX_BATCH) {
    throw new FraudListError('INVALID_REQUEST', `Look up between 1 and ${MAX_BATCH} identifiers at a time`);
  }
  return {
    items: identifiers.map((identifier) => {
      const input = new TextEncoder().encode(canonical(identifier));
      return { input, ...voprf.blind(input) };
    }),
  };
}

export interface EvaluationRequest {
  readonly blinded: readonly string[];
}

export interface EvaluationAnswer {
  readonly index: number;
  readonly evaluated: readonly string[];
  /** Proves that the holder used its registered key for every item. */
  readonly proof: string;
}

export const toRequest = ({ items }: Blinded): EvaluationRequest => ({ blinded: items.map(({ blinded }) => toText(blinded)) });

function readAnswer({ items }: Blinded, answer: EvaluationAnswer, network: Network): Uint8Array[] {
  const holder = network.holders.find(({ index }) => index === answer?.index);
  if (!holder || answer.evaluated?.length !== items.length) {
    throw new FraudListError('NOT_AUTHENTIC', 'The answer does not fit the request');
  }
  const evaluated = answer.evaluated.map((text) => fromText(text, 32));
  // Throws unless the proof is valid for this holder's public key.
  voprf.finalizeBatch(
    items.map((item, i) => ({ ...item, evaluated: evaluated[i]! })),
    fromText(holder.publicKey, 32),
    fromText(answer.proof, 64),
  );
  return evaluated;
}

/** Known only to someone who knows the identifier and asked the holders. */
export interface EntrySecret {
  /** Where the entry is in the list. */
  readonly tag: string;
  /** Opens the reports of this entry. */
  readonly key: Uint8Array;
}

function toSecret(output: Uint8Array): EntrySecret {
  const derive = (purpose: string, length: number): Uint8Array =>
    new Uint8Array(hkdfSync('sha256', output, '', `private-fraud-list/${purpose}/v1`, length));
  return { tag: toText(derive('tag', 16)), key: derive('box', 32) };
}

export interface Unblinded {
  readonly secrets: readonly EntrySecret[];
  /** Holders whose answers failed the check. Worth investigating. */
  readonly rejected: readonly number[];
}

export function unblind(blinded: Blinded, answers: readonly EvaluationAnswer[], network: Network): Unblinded {
  const valid = new Map<number, Uint8Array[]>();
  const rejected: number[] = [];
  for (const answer of answers) {
    if (valid.size === network.threshold || valid.has(answer?.index)) continue;
    try {
      valid.set(answer.index, readAnswer(blinded, answer, network));
    } catch {
      rejected.push(answer?.index);
    }
  }
  if (valid.size < network.threshold) {
    throw new FraudListError('NOT_ENOUGH_HOLDERS', `Needs ${network.threshold} valid answers, got ${valid.size}`);
  }
  const secrets = blinded.items.map(({ input, blind }, i) => {
    const combined = combinePoints([...valid].map(([index, points]) => ({ index, point: points[i]! })));
    return toSecret(oprf.finalize(input, blind, combined));
  });
  return { secrets, rejected };
}
