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

function iban(value: string): string {
  const text = value.replace(/[ -]/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(text)) return invalid('This is not an IBAN');
  const digits = (text.slice(4) + text.slice(0, 4)).replace(/[A-Z]/g, (char) => String(char.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1 ? text : invalid('The IBAN has wrong check digits');
}
