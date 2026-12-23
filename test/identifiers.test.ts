import assert from 'node:assert/strict';
import test from 'node:test';
import { canonical, type Identifier } from '../src/index.ts';
import { rejects } from './network.ts';

const same = (...list: Identifier[]) => assert.equal(new Set(list.map(canonical)).size, 1, list.map(canonical).join(' '));

test('spaces, dashes, case and leading zeros make no difference', () => {
  same({ kind: 'iban', value: 'GB82 WEST 1234 5698 7654 32' }, { kind: 'iban', value: 'gb82west12345698765432' });
  same({ kind: 'account', country: 'US', bank: '021000021', value: '0001234567' }, { kind: 'account', country: 'US', bank: '021-000-021', value: '1234567' });
});
