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
