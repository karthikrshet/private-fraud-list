import { ristretto255 } from '@noble/curves/ed25519.js';
import { randomBytes } from 'node:crypto';
import { FraudListError } from './errors.ts';
import { fromText, toText } from './bytes.ts';

const { Point } = ristretto255;
const { Fn } = Point;

/** What one holder sends to all others when the network is created. */
export interface Dealing {
  readonly from: number;
  /** Public commitments, the same for everyone. */
  readonly commitments: readonly string[];
  /** Secret share per holder. Send each one privately to its holder only. */
  readonly shares: Readonly<Record<number, string>>;
}

const randomScalar = (): bigint => {
  for (;;) {
    const bytes = randomBytes(32);
    bytes[31]! &= 0x1f;
    const value = Buffer.from(bytes).reverse().toString('hex');
    const scalar = BigInt(`0x${value}`);
    if (scalar > 0n && scalar < Fn.ORDER) return scalar;
  }
};

/**
 * Everyone picks a random polynomial. The network key is the sum of all of
 * them, so no single holder, and no setup computer, ever knows it.
 */
export function dealShares(from: number, threshold: number, holders: number): Dealing {
  if (!(Number.isInteger(threshold) && Number.isInteger(holders) && threshold >= 1 && threshold <= holders && holders <= 50)) {
    throw new FraudListError('INVALID_NETWORK', 'The threshold must be between 1 and the number of holders');
  }
  const coefficients = Array.from({ length: threshold }, randomScalar);
  const evaluate = (x: number): bigint =>
    coefficients.reduceRight((sum, coefficient) => Fn.add(Fn.mul(sum, BigInt(x)), coefficient), 0n);
  return {
    from,
    commitments: coefficients.map((coefficient) => toText(Point.BASE.multiply(coefficient).toBytes())),
    shares: Object.fromEntries(
      Array.from({ length: holders }, (_, i) => [i + 1, toText(Fn.toBytes(evaluate(i + 1)))]),
    ),
  };
}

function readPoint(text: string): InstanceType<typeof Point> {
  try {
    return Point.fromBytes(fromText(text, 32));
  } catch {
    throw new FraudListError('BAD_SHARE', 'A commitment is not a valid point');
  }
}

/** The public counterpart of the share that belongs to `index`. */
function commitmentAt(commitments: readonly string[], index: number): InstanceType<typeof Point> {
  return commitments.map(readPoint).reduceRight(
    (sum, point) => sum.multiplyUnsafe(BigInt(index)).add(point),
    Point.ZERO,
  );
}

function readShare(dealing: Dealing, index: number): bigint {
  const share = Fn.fromBytes(fromText(dealing.shares[index], 32));
  if (!Point.BASE.multiply(share).equals(commitmentAt(dealing.commitments, index))) {
    throw new FraudListError('BAD_SHARE', `Holder ${dealing.from} sent a share that does not match`);
  }
  return share;
}

/** Send this over a private channel. The commitments are public anyway. */
export function dealingFor(dealing: Dealing, index: number): Dealing {
  return { ...dealing, shares: { [index]: dealing.shares[index]! } };
}

export interface GroupSize {
  readonly threshold: number;
  readonly holders: number;
}

function checkDealings(dealings: ReadonlyArray<Pick<Dealing, 'from' | 'commitments'>>, { threshold, holders }: GroupSize): void {
  const senders = new Set(dealings.map(({ from }) => from));
  const complete = dealings.length === holders && Array.from({ length: holders }, (_, i) => i + 1).every((i) => senders.has(i));
  if (!complete) throw new FraudListError('BAD_SHARE', 'Expected one dealing from every holder');
  if (dealings.some(({ commitments }) => commitments.length !== threshold)) {
    throw new FraudListError('BAD_SHARE', 'A dealing was made for another threshold');
  }
}

export interface HolderKey {
  readonly index: number;
  readonly secretKey: string;
  readonly publicKey: string;
}

export function combineShares(index: number, size: GroupSize, dealings: readonly Dealing[]): HolderKey {
  checkDealings(dealings, size);
  const secret = dealings.map((dealing) => readShare(dealing, index)).reduce((sum, share) => Fn.add(sum, share), 0n);
  return { index, secretKey: toText(Fn.toBytes(secret)), publicKey: toText(Point.BASE.multiply(secret).toBytes()) };
}

/** Members use this to check that the published holder keys belong together. */
export function holderPublicKeys(dealings: ReadonlyArray<Pick<Dealing, 'from' | 'commitments'>>, size: GroupSize): string[] {
  checkDealings(dealings, size);
  return Array.from({ length: size.holders }, (_, i) => toText(
    dealings.reduce((sum, { commitments }) => sum.add(commitmentAt(commitments, i + 1)), Point.ZERO).toBytes(),
  ));
}

/** Any `threshold` correct answers give the same point. */
export function combinePoints(answers: ReadonlyArray<{ index: number; point: Uint8Array }>): Uint8Array {
  const total = answers.reduce((sum, { index, point }) => {
    let weight = 1n;
    for (const other of answers) {
      if (other.index === index) continue;
      const x = BigInt(other.index);
      weight = Fn.mul(weight, Fn.mul(x, Fn.inv(Fn.sub(x, BigInt(index)))));
    }
    return sum.add(Point.fromBytes(point).multiply(weight));
  }, Point.ZERO);
  return total.toBytes();
}
