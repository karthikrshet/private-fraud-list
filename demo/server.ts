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

const files: Readonly<Record<string, [string, string]>> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/fonts/familjen.woff2': ['fonts/familjen.woff2', 'font/woff2'],
  '/fonts/dm-mono.woff2': ['fonts/dm-mono.woff2', 'font/woff2'],
};

function send(response: ServerResponse, status: number, type: string, body: string | Buffer): void {
  response.writeHead(status, {
    'content-type': type,
    'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

const port = Number(process.env['PORT'] ?? 4243);
createServer(async (request, response) => {
  const path = request.url ?? '/';
  try {
    const file = Object.hasOwn(files, path) ? files[path] : undefined;
    if (request.method === 'GET' && file) return send(response, 200, file[1], await readFile(new URL(file[0], import.meta.url)));
    const route = Object.hasOwn(routes, path) ? routes[path] : undefined;
    if (request.method !== 'POST' || !route) return send(response, 404, 'text/plain', 'Not found');
    let body = '';
    for await (const chunk of request) if ((body += chunk).length > 4_000) throw new Error('Too large');
    send(response, 200, 'application/json', JSON.stringify(await route(JSON.parse(body || '{}'))));
  } catch (error) {
    const message = error instanceof FraudListError ? error.message : 'The request could not be read';
    send(response, 400, 'application/json', JSON.stringify({ message, ...views() }));
  }
}).listen(port, 'localhost', () => console.log(`Demo running at http://localhost:${port}`));
