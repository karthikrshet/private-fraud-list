# Protocol

`G` is the ristretto255 base point. `t` is the threshold and `n` the number of key holders.

## Key setup

1. Holder `i` picks a random polynomial `f_i` of degree `t - 1` and publishes a commitment `a * G` for each coefficient `a`.
2. It sends `f_i(j)` privately to holder `j`, who checks it against the commitments.
3. Holder `j` adds all received values. The sum `k_j` is its key share, and `k_j * G` is its public key.

The network key `k` is the sum of all `f_i(0)`. It never exists in one place. The last holder to publish commitments can influence some bits of `k`, which is a known property of this setup and does not reveal the key.
