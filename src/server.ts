import { createServer, type IncomingMessage, type Server } from 'node:http';
import { createRequestCheck } from './auth.ts';
import { FraudListError, type ErrorCode } from './errors.ts';
import type { Holder } from './holder.ts';
import type { ListOperator } from './list.ts';
import type { EvaluationRequest } from './lookup.ts';
import type { Network } from './network.ts';
import type { Report } from './report.ts';

async function readBody(request: IncomingMessage, limit = 16_384): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new FraudListError('INVALID_REQUEST', 'The request is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const STATUS: Partial<Record<ErrorCode, number>> = { NOT_AUTHENTIC: 401, QUOTA_EXCEEDED: 429 };

type Route = (member: string, body: string) => unknown;

function serve(network: Network, audience: string, routes: Readonly<Record<string, Route>>): Server {
  const check = createRequestCheck(network, audience);
  return createServer(async (request, response) => {
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(body));
    };
    try {
      const path = request.url ?? '';
      const route = Object.hasOwn(routes, path) ? routes[path] : undefined;
      if (!route || request.method !== 'POST') return send(404, { code: 'INVALID_REQUEST', message: 'Not found' });
      const body = await readBody(request);
      send(200, route(check(request.headers, path, body), body) ?? {});
    } catch (error) {
      if (error instanceof FraudListError) return send(STATUS[error.code] ?? 400, { code: error.code, message: error.message });
      send(400, { code: 'INVALID_REQUEST', message: 'The request could not be read' });
    }
  });
}

export function holderServer(network: Network, index: number, holder: Holder): Server {
  return serve(network, `holder-${index}`, {
    '/evaluate': (member, body) => holder.evaluate(member, JSON.parse(body) as EvaluationRequest),
  });
}

export function listServer(network: Network, operator: ListOperator): Server {
  return serve(network, 'list', {
    '/list': () => operator.publish(),
    '/report': (member, body) => {
      const report = JSON.parse(body) as Report;
      if (report.member !== member) throw new FraudListError('NOT_AUTHENTIC', 'Members can only report for themselves');
      operator.add(report);
    },
  });
}
