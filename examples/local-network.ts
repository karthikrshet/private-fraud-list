import { generateKeyPairSync } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  combineShares, createClient, createHolder, createListOperator, createQuota, dealingFor, dealShares, holderPublicKeys,
  holderServer, httpTransport, listServer, publicKeyText, type Network,
} from '../src/index.ts';

const size = { threshold: 2, holders: 3 };

// 1. Each key holder runs this on its own computer.
const dealings = [1, 2, 3].map((index) => dealShares(index, size.threshold, size.holders));
// 2. It sends every other holder one share, privately.
const inbox = (index: number) => dealings.map((dealing) => dealingFor(dealing, index));
// 3. It combines what it received. Nobody ever has the whole key.
const holderKeys = [1, 2, 3].map((index) => combineShares(index, size, inbox(index)));
