import assert from 'node:assert/strict';
import test from 'node:test';
import { canonical, type Identifier } from '../src/index.ts';
import { rejects } from './network.ts';

const same = (...list: Identifier[]) => assert.equal(new Set(list.map(canonical)).size, 1, list.map(canonical).join(' '));

test('spaces, dashes, case and leading zeros make no difference', () => {
  same({ kind: 'iban', value: 'GB82 WEST 1234 5698 7654 32' }, { kind: 'iban', value: 'gb82west12345698765432' });
  same({ kind: 'account', country: 'US', bank: '021000021', value: '0001234567' }, { kind: 'account', country: 'US', bank: '021-000-021', value: '1234567' });
});

test('UPI, email and phone are normalised', () => {
  same({ kind: 'upi', value: 'Ravi.K@OKBANK' }, { kind: 'upi', value: ' ravi.k@okbank ' });
  same({ kind: 'email', value: 'A.B@Example.com' }, { kind: 'email', value: 'a.b@example.com' });
  same({ kind: 'phone', value: '+1 (415) 555-0123' }, { kind: 'phone', value: '+14155550123' });
});

test('the same digits at another bank are another account', () => {
  const base = { kind: 'account', country: 'US', bank: '021000021', value: '1234567' } as const;
  const list: Identifier[] = [base, { ...base, bank: '011401533' }, { ...base, country: 'CA' }, { kind: 'phone', value: '+1234567' }];
  assert.equal(new Set(list.map(canonical)).size, list.length);
});

test('invalid identifiers are refused instead of never matching', async () => {
  const wrong: unknown[] = [
    { kind: 'iban', value: 'GB82WEST12345698765431' }, { kind: 'iban', value: '1234' }, { kind: 'upi', value: 'a@b.com' },
    { kind: 'email', value: 'a@localhost' }, { kind: 'phone', value: '4155550123' }, { kind: 'phone', value: '+0123456789' },
    { kind: 'account', country: 'usa', bank: '021000021', value: '1234567' }, { kind: 'account', country: 'US', bank: '', value: '1234567' },
    { kind: 'card', value: '4111111111111111' }, { kind: 'iban' }, null, undefined,
  ];
  for (const item of wrong) await rejects('INVALID_IDENTIFIER', () => canonical(item as Identifier));
});
