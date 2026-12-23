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
