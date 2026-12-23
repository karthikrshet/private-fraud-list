<p align="center"><img src="docs/images/banner.png" alt="private-fraud-list: ask if an account is on a fraud list without saying which one" width="100%"></p>

# private-fraud-list

Companies share the accounts that fraudsters use, and check new accounts against the shared list. Nobody learns which account was checked: not the operator of the list, not the key holders, not the other companies.

[![CI](https://github.com/karthikrshet/private-fraud-list/actions/workflows/ci.yml/badge.svg)](https://github.com/karthikrshet/private-fraud-list/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 22.18+](https://img.shields.io/badge/node-22.18%2B-339933.svg)

Works with IBANs, national account numbers, UPI addresses, phone numbers and email addresses.

[![Demo: an account is checked while the other parties see only random values](docs/images/demo.gif)](docs/demo.mp4)

[Watch the full video](docs/demo.mp4). It is a recording of the demo in this repository.

## The problem

A fraudster who is blocked by one company moves on to the next. Companies could stop this by comparing notes, but a shared list of bank accounts is a privacy problem, and asking "is this account on your list?" reveals who your customers pay.

Hashing the accounts does not help. There are few enough phone and account numbers that anyone can hash all of them and look up the results.

## How it works

![The account is blinded, two of three key holders answer, and the match happens on your own computer](docs/images/how-it-works.png)

1. **Blind.** Your computer turns the account into a point on a curve and multiplies it with a random number. The result is random and different each time.
2. **Ask.** Three independent key holders each apply their part of a secret key and prove that they did it correctly. Any two answers are enough.
3. **Match.** Your computer removes the random number, gets a tag and a key, finds the tag in the list you already downloaded, and opens the report.

Reporting works the same way, so the operator stores tags and locked boxes and cannot read either.

## Who learns what

| | The account | That it was checked | The result |
| --- | --- | --- | --- |
| You | Yes | Yes | Yes |
| Key holders | No | That you asked something, and how often | No |
| List operator | No | No, you download the whole list | No |
| Other companies | No | No | No |

The operator does see which member reported and when.

## Quick start

```bash
git clone https://github.com/karthikrshet/private-fraud-list.git
cd private-fraud-list
npm install
npm run demo
```

Open http://localhost:4243. Check an account, then switch a key holder to "offline" or "lying" and check again.

## Check and report accounts

```ts
import { createClient, httpTransport } from 'private-fraud-list';

const client = createClient({ network, author, transport: httpTransport(network, author) });

await client.refresh();
const [result] = await client.check([{ kind: 'iban', value: 'GB82 WEST 1234 5698 7654 32' }]);

if (result.confirmed) holdForReview(result.reports);

await client.report({ kind: 'upi', value: 'quick.refund@okbank' }, { reason: 'purchase_scam', month: '2026-12' });
```

`confirmed` means that at least two different companies reported the account. Treat a match as a reason to look closer, never as proof. Real people can end up on such lists by mistake, and they need a way to object. `withdraw` takes a report back.

## Run a network

[examples/local-network.ts](examples/local-network.ts) creates a complete network on your computer: three key holders, a list server and two companies.

```bash
node examples/local-network.ts
```

The key is created together by all holders. No holder, and no setup computer, ever has the whole key, and every member can check with `holderPublicKeys` that the published keys belong together. The holders should be independent organisations: the privacy of the list depends on fewer than two of them working together against it.

## What it withstands

| Attack | Defence |
| --- | --- |
| A key holder answers with a wrong key | Its proof fails, it is named, and the others are used |
| One key holder is offline or was hacked | Two of three still work, one alone learns nothing |
| A member guesses all phone numbers | Every holder limits lookups per member, and batches count per item |
| The operator invents a report | Every report is signed by the member who wrote it |
| One company tries to confirm its own report | Different companies are counted, not reports |
| A withdrawn report is sent again | Withdrawals are remembered |
| An old list is served | Editions only go up, and lists expire |
| A signed request is replayed or sent to another server | Requests carry a time, a nonce and the name of the server |

Each row has at least one test in [test/](test).

## Speed

Measured on a small two-core cloud machine:

| | Your computer | Each key holder |
| --- | --- | --- |
| One account | 15 ms | 5 ms |
| 100 accounts in one request | 0.7 s | 0.15 s |

A list with 20,000 reports is 6.5 MB and takes 2.6 seconds to verify after download.

## Limits

- Version 0.1. **The protocol has not been reviewed by independent cryptographers.** It combines published building blocks (the RFC 9497 OPRF, Shamir sharing, Feldman commitments), but the combination needs a review before real use.
- Two dishonest key holders together can test guesses without a limit.
- The operator can hide reports or keep showing a withdrawn one. It cannot invent or read them.
- Quotas and lists are kept in memory. Add storage before you run it for real.
- Sharing fraud data is regulated in most countries, even in this form. Get legal advice first.

Read the [threat model](docs/THREAT_MODEL.md) and the [protocol](docs/PROTOCOL.md).

## Development

```bash
npm run typecheck
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE), by [Karthik Rajesh Shet](https://github.com/karthikrshet).
