# Threat model

## What is protected

1. Which accounts a member checks or reports.
2. Which accounts are on the list, from everyone who does not already know the account.
3. The truth about who reported what.

## Who we assume attacks

| Attacker | Can do |
| --- | --- |
| Fewer key holders than the threshold | Share their keys, log everything, answer wrongly or not at all |
| List operator | Read and change its storage, serve any list |
| Member | Use a modified client and a valid key |
| Network attacker | Read, change and replay traffic |

## Defences

| Attack | Defence | Where |
| --- | --- | --- |
| Learn the account from a lookup | Blinding with a fresh random number | `src/lookup.ts` |
| Link two lookups of one account | Same | `src/lookup.ts` |
| Learn the match from the download | Members always download the whole list | `src/list.ts` |
| Test guesses offline | A tag needs answers from enough holders | `src/shares.ts` |
| Test guesses online | Quota per member at every holder | `src/quota.ts` |
| Mark members with special keys | Every answer has a proof for the registered key | `src/lookup.ts` |
| Plant a wrong share during setup | Shares are checked against public commitments | `src/shares.ts` |
| Learn from sizes or order | Reports have one size and are sorted by tag | `src/report.ts`, `src/list.ts` |
| Forge, move or replay reports | Signatures, bound encryption, newest entry wins | `src/report.ts`, `src/list.ts` |

## Not covered

- **Enough key holders working together.** They can rebuild the key and test every phone number. Choose holders that would not cooperate.
- **Metadata.** A key holder sees who asks, when and how often. The operator sees who reports and when.
- **False reports.** Signatures show who made them, not whether they are true. Members need rules, and people who are listed need a way to object.
- **An operator that hides or brings back reports.** Compare editions between members if this matters to you.
- **Members who share what they learn.** Someone who checks an account may tell others about the result.
- **Transport encryption.** Run the servers behind HTTPS. Requests are signed but not encrypted.

## Assumptions

- The network description reaches members over a trusted channel.
- Curve operations and the OPRF come from [`@noble/curves`](https://github.com/paulmillr/noble-curves). Signatures, HKDF and AES-GCM come from Node.js.
- JavaScript cannot guarantee constant-time code. Run key holders on machines that others do not share.
