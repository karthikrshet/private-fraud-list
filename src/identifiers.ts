import { FraudListError } from './errors.ts';

export type Identifier =
  | { readonly kind: 'iban'; readonly value: string }
  /** National account number with its bank code, for example a US routing number. */
  | { readonly kind: 'account'; readonly country: string; readonly bank: string; readonly value: string }
  /** UPI address such as `name@bank`. */
  | { readonly kind: 'upi'; readonly value: string }
  | { readonly kind: 'email'; readonly value: string }
  /** International format, for example `+14155550123`. */
  | { readonly kind: 'phone'; readonly value: string };

const invalid = (reason: string): never => {
  throw new FraudListError('INVALID_IDENTIFIER', reason);
};
