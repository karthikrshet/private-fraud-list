# Protocol

`G` is the ristretto255 base point. `t` is the threshold and `n` the number of key holders.

## Key setup

1. Holder `i` picks a random polynomial `f_i` of degree `t - 1` and publishes a commitment `a * G` for each coefficient `a`.
2. It sends `f_i(j)` privately to holder `j`, who checks it against the commitments.
3. Holder `j` adds all received values. The sum `k_j` is its key share, and `k_j * G` is its public key.

The network key `k` is the sum of all `f_i(0)`. It never exists in one place. The last holder to publish commitments can influence some bits of `k`, which is a known property of this setup and does not reveal the key.

## Lookup

1. The member normalises the identifier to text `x` and computes `P = HashToGroup(x)` as in RFC 9497, mode VOPRF, suite ristretto255-SHA512.
2. It picks a random `r` and sends `B = r * P` to all holders.
3. Holder `j` returns `k_j * B` with a proof that it used the key behind its public key. One proof covers a whole batch.
4. The member checks the proofs and combines `t` valid answers with Lagrange weights. The result is `k * B`.
5. It removes `r` and computes the RFC 9497 output `y`. A test checks that `y` is the same as with one undivided key.

## Entries

- `tag = HKDF-SHA256(y, "private-fraud-list/tag/v1")`, 16 bytes
- `key = HKDF-SHA256(y, "private-fraud-list/box/v1")`, 32 bytes

A report holds the tag, the member, the time, the action and a box. The box is AES-256-GCM over a reason and a month, padded to 64 bytes, with tag and member as associated data. The member signs everything with Ed25519.

## Lists

The operator keeps the newest report or withdrawal per tag and member. It publishes all active reports, sorted by tag, with an edition number and a time, signed with Ed25519. Members refuse older editions, lists older than 48 hours, and lists with a report that its member did not sign.
