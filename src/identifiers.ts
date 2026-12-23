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

function account(country: string, bank: string, value: string): string {
  const clean = (text: string): string => text.replace(/[ -]/g, '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return invalid('country must be two upper case letters');
  if (!/^[A-Z0-9]{3,15}$/.test(clean(bank))) return invalid('The bank code is not valid');
  // Leading zeros are often dropped, so they must not make a difference.
  const number = clean(value).replace(/^0+/, '');
  if (!/^[A-Z0-9]{3,34}$/.test(number)) return invalid('The account number is not valid');
  return `${country}/${clean(bank)}/${number}`;
}
