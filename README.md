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
