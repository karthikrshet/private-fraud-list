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
