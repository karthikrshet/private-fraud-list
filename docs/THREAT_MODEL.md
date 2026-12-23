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
