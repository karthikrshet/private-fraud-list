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
