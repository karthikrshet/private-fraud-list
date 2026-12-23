import { createServer, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { FraudListError, type Identifier } from '../src/index.ts';
import { blue, city, modes, received, seenByOperator, type Mode } from './network.ts';

function identify(text: string): Identifier {
  const value = text.trim();
  if (value.startsWith('+')) return { kind: 'phone', value };
  if (/@[^.]+$/.test(value)) return { kind: 'upi', value };
  return value.includes('@') ? { kind: 'email', value } : { kind: 'iban', value };
}

const views = () => ({
  holders: received.map((value, i) => ({ value, mode: modes[i] })),
  operator: seenByOperator().map(({ tag, member }) => ({ tag, member })),
  misbehaving: city.misbehavingHolders,
});
