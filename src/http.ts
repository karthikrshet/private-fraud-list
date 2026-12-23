import { signRequest } from './auth.ts';
import type { Transport } from './client.ts';
import { FraudListError, type ErrorCode } from './errors.ts';
import type { Network } from './network.ts';
import type { Author } from './report.ts';

export function httpTransport(network: Network, author: Author, timeoutMs = 5_000): Transport {
  async function call<T>(base: string | undefined, audience: string, path: string, value: unknown): Promise<T> {
    if (!base) throw new FraudListError('INVALID_NETWORK', `${audience} has no url`);
    const body = JSON.stringify(value);
    const response = await fetch(new URL(path, base), {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', ...signRequest(author, audience, path, body) },
    });
    const json = await response.json() as T & { code: ErrorCode; message: string };
    if (!response.ok) throw new FraudListError(json.code, json.message);
    return json;
  }
  return {
    evaluate: (index, request) =>
      call(network.holders.find((holder) => holder.index === index)?.url, `holder-${index}`, '/evaluate', request),
    download: () => call(network.list.url, 'list', '/list', {}),
    submit: async (report) => void await call(network.list.url, 'list', '/report', report),
  };
}
