import { ristretto255, ristretto255_oprf } from '@noble/curves/ed25519.js';
import { fromText, toText } from './bytes.ts';
import { FraudListError } from './errors.ts';
import { MAX_BATCH, type EvaluationAnswer, type EvaluationRequest } from './lookup.ts';
import type { Quota } from './quota.ts';
import type { HolderKey } from './shares.ts';

/** Reject anything that is not a proper point, including the neutral one. */
function readPoint(text: unknown): Uint8Array {
  const bytes = fromText(text, 32);
  try {
    if (!ristretto255.Point.fromBytes(bytes).equals(ristretto255.Point.ZERO)) return bytes;
  } catch {
    // Handled below.
  }
  throw new FraudListError('INVALID_REQUEST', 'A blinded value is not a valid point');
}

export function createHolder(key: HolderKey, quota: Quota) {
  const secretKey = fromText(key.secretKey, 32);
  const publicKey = fromText(key.publicKey, 32);
  return {
    evaluate(member: string, request: EvaluationRequest): EvaluationAnswer {
      const values = request?.blinded;
      if (!Array.isArray(values) || values.length < 1 || values.length > MAX_BATCH) {
        throw new FraudListError('INVALID_REQUEST', `Send between 1 and ${MAX_BATCH} blinded values`);
      }
      const points = values.map(readPoint);
      quota.take(member, points.length);
      const { evaluated, proof } = ristretto255_oprf.voprf.blindEvaluateBatch(secretKey, publicKey, points);
      return { index: key.index, evaluated: evaluated.map(toText), proof: toText(proof) };
    },
  };
}

export type Holder = ReturnType<typeof createHolder>;
