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

const routes: Readonly<Record<string, (body: { text?: string; holder?: number; mode?: Mode }) => Promise<unknown>>> = {
  '/api/views': async () => views(),
  '/api/check': async ({ text = '' }) => {
    await city.refresh();
    const [result] = await city.check([identify(text)]);
    return { ...result, ...views() };
  },
  '/api/report': async ({ text = '' }) => {
    await city.report(identify(text), { reason: 'money_mule', month: new Date().toISOString().slice(0, 7) });
    return views();
  },
  '/api/mode': async ({ holder = 0, mode = 'working' }) => {
    if (holder in modes && ['working', 'offline', 'lying'].includes(mode)) modes[holder] = mode;
    return views();
  },
  // Another member guesses, so its quota runs out and yours does not.
  '/api/guess': async () => {
    let tried = 0;
    try {
      for (; tried < 10_000; tried += 10) {
        await blue.check(Array.from({ length: 10 }, (_, i) => ({ kind: 'phone', value: `+1415555${String(tried + i).padStart(4, '0')}` })));
      }
    } catch {
      // Expected: the key holders stop answering.
    }
    return { tried, ...views() };
  },
};
