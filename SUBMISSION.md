# Vire — Loops House Submission Manifest (`Agents Open for Business`)

1-to-1 reference mapping every required and optional Loops House submission field to verified Celo Mainnet (`42220`) addresses, links, and live receipts.

---

## Core Submission Fields

| Field | Value |
|---|---|
| **Project Name** | **Vire** |
| **Tagline** | Non-custodial local-currency payout & multi-corridor Textile FX settlement infrastructure on Celo Mainnet, with opt-in Self Proof-of-Human Sybil & x402 gating. |
| **Repository URL** | https://github.com/eugenennamdi/Vire |
| **Live App / Demo URL** | https://usevire.xyz |
| **Demo Video (`--videoUrl`, 2:24 HD)** | https://youtu.be/y5ZQ_RquZLs |
| **Public X Post** | https://x.com/paywithvire/status/2128874332222890168 |
| **Project Handle on X** | `@paywithvire` |
| **Primary Track** | **Track 1 — Stablecoin Corridors \| Textile FX** |
| **Secondary / Supporting Integration** | **Self Agent ID (`#239`, `@selfxyz/agent-sdk` `SelfAgentVerifier`)** — server-enforced Self + `18+` + `sybilLimit=3` on `POST /api/x402/verify/human` & `/api/x402/campaigns` + opt-in campaign Proof-of-Human Sybil gate |

---

## Onchain Identity, Attribution & Payment Addresses (Celo Mainnet `42220`)

| Field | Verified Mainnet Value |
|---|---|
| **Agent Wallet (`settlementAgent` EOA)** | `0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089` ([Celoscan](https://celoscan.io/address/0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089)) |
| **Vault Contract (`VireVault v2`, Verified)** | `0x8969060F1605A6C351210323169Efb226667b26f` ([Celoscan](https://celoscan.io/address/0x8969060F1605A6C351210323169Efb226667b26f) · [Deploy Tx](https://celoscan.io/tx/0x4e6e4837f1210a76db42c553f050b882c232a8adb692f475b04bdc4343507050)) |
| **x402 `PayTo` Treasury Address** | `0xA7A58893e8e57ac028B497A7ecAf59e0c089D216` ([Celoscan](https://celoscan.io/address/0xA7A58893e8e57ac028B497A7ecAf59e0c089D216)) |
| **ERC-8004 Agent ID** | **`10116`** ([Registration Tx](https://celoscan.io/tx/0x27bbf093c2ce4348e2322088b73ecc9fcd8bcae69ddfeecb3f7c7ccfbc7da704) · [Agent Card](https://usevire.xyz/api/agent-card.json) · `4` onchain ratings, `97/100` avg) |
| **Self Agent ID (Mainnet `agentId`)** | **`239`** ([Self Info API](https://agent-api.self.xyz/api/agent/info/42220/239) · [Live Freshness API](https://usevire.xyz/api/self/status) · `isProofFresh=true`, `18+`, expires Nov 2027) |
| **ERC-8021 Attribution Tag** | **`celo_55a64f75ba4a`** (verified via `pnpm verify:mainnet` on `17 / 17` vault releases, `17 / 17` Textile swaps via Partner `TEXTILE_API_KEY` + `includeAttribution`, `17 / 17` receipts, and `16 / 17` payout transfers — `wBRL` omits trailing calldata on `transfer()` by design because Ripio's `wBRL` proxy rejects extra bytes) |

---

## Named User & Real Job Done

- **Named Business:** **[SWOT Gadgets](https://swotgadgets.com/)** — physical tech & gadget retail store in Abeokuta, Ogun State, Nigeria (`Shop 40/42, Iya Alasho Shopping Complex, Lalubu Street, Oke-Ilewo Road`).
- **Public Verification Contact:** Website [`https://swotgadgets.com`](https://swotgadgets.com/) · X [`@swotgadgets`](https://x.com/swotgadgets)
- **Job Done End-to-End:** Ran SWOT Gadgets' live **Ember Sales Instant Cashback** campaign ([`/c/swot-gadgets-ember-sales-instant-cashback-0b596`](https://usevire.xyz/c/swot-gadgets-ember-sales-instant-cashback-0b596)) from a non-custodial `VireVault v2` USDT pool — automatically verifying single-use HMAC vouchers, converting exact-output `USDT → cNGN` on Textile FX v2, covering first-claim `0.25 CELO` gas, and letting shoppers withdraw Naira directly to Nigerian bank accounts via in-app `cNGN → USDT` Textile swap + Opera MiniPay.
- **Verified Outcomes:**
  - **`10 / 10` vouchers claimed (`100,000 cNGN` instant shopper cashback)** + **`2 / 2` repeat Verified Shopper Review Bonuses (`5,000 cNGN`)** to returning external wallets `0x5a50…2858` (Fathia Hamzat) and `0xb4fa…c10c` (Precious Lee).
  - **Savings in Money & Time:** `9,934.15 NGN` (**99.34%**) landed in OPay via MiniPay × Partna and `9,996 NGN` (**99.96%**) via MiniPay × Fonbnk from `10,000 cNGN` in **`< 3 minutes`** (vs `4%–8%` FX/wire spread and `1–3 business days` / manual merchant transfers).
  - **Public Shopper Proof on X:** [`@Fathia__Hamzat`](https://x.com/Fathia__Hamzat/status/2126970280505385095) · [`@realpreciouslee`](https://x.com/realpreciouslee/status/2126997013996662996) · [`@iamlaftag`](https://x.com/iamlaftag/status/2127016552557928950) · [`@ogagunmathew_`](https://x.com/ogagunmathew_/status/2126993774471487828).

---

## Stablecoin Corridors (Textile FX) Track Proof

- **`4 / 4` corridors in Textile's published Celo address book (`cNGN`, `IDRX`, `wARS`, `wBRL`) + live `wCOP` (`5` local corridors total, all cleared inside `Nov 24 – Dec 4, 2026`; `17` settlements, `$79.46 USDT`):**
  - **`cNGN` (Live Retail — `107,500 cNGN`, `13` txs across `11` independent external wallets, `2` independent repeat shoppers):** Latest 10th SWOT payout swap [`0x8e30d36e…`](https://celoscan.io/tx/0x8e30d36ee7ea18b951789245ebd5e190d875a8a208dfbf23c4c2e8964292ada3) → payout [`0x777a1b8d…`](https://celoscan.io/tx/0x777a1b8d15a70a9698e2a89d03e33736393efe7fcd5091e45e6238aa6a979e45)
  - **`IDRX` (Corridor Proof — `22,000 IDRX`, 2 decimals exact):** Swap [`0xfbd0c284…`](https://celoscan.io/tx/0xfbd0c2846b1e45d2cc0bd0e67955b3b3fb909b96aae64d5f61a986426081b9f1) → payout [`0x499a4846…`](https://celoscan.io/tx/0x499a4846a0f78560af495f6befdae56549ad6415ba4851094ba2f05d04eb93b8)
  - **`wARS` (Corridor Proof — `2,200 wARS`):** Swap [`0x5fb763c1…`](https://celoscan.io/tx/0x5fb763c131e56a771bfa30862353ebad30277e5c2f591f5ed16c29b26b4e677f) → payout [`0x42636684…`](https://celoscan.io/tx/0x4263668439b6d7f901b730bf2456d5cf9af3a1064ed9fb6a9d3f78f0b54826d6)
  - **`wBRL` (Corridor Proof — `7 wBRL`; `transfer()` untagged by design due to Ripio `wBRL` proxy; swap/release/receipt all ERC-8021 tagged):** Swap [`0xfd3da53a…`](https://celoscan.io/tx/0xfd3da53aa50966def342b71369a4eddcd28b74eb7774d4a4d40305d2899f5bf8) → payout [`0x7da1ccbb…`](https://celoscan.io/tx/0x7da1ccbb8e243a15e19d637296fc53fa3e862eb08b6f895109b29ac6d1e36548)
  - **`wCOP` (Corridor Proof — `4,500 wCOP`; live on Textile's v2 `LimitOrderReactor` `0xa9AA…35b3` during Colombia interbank hours, Celo Block `84052086`, even though unlisted in Textile's static docs table):** Swap [`0xa82dc51e…`](https://celoscan.io/tx/0xa82dc51ed7ecb8fb1d145b3490df22180f9c2cb54a901fbca5de5af7d34fac17) → payout [`0xa0334897…`](https://celoscan.io/tx/0xa0334897aad65403e274500b2d8ab2ba57ee32abf8ae692a6e1cbea998fbb071)
- **Live Atomic Vault Rollback:** [`0x371cd707…`](https://celoscan.io/tx/0x371cd707c45a0f49d7adebfda18ceb30ea8d55a1ec9a4f39a61a084fd3e3c065) (`VireVault.refundUnusedUsdt()` returned 100% of released `USDT` on expired quote for clean 1-click retry).

---

## Self Agent ID Integration Details

- **Official `@selfxyz/agent-sdk` (`v0.3.1`) Integration:** Installed in [`packages/celo-infra/package.json`](./packages/celo-infra/package.json). Live requests verify through `@selfxyz/agent-sdk`'s `SelfAgentVerifier` (`packages/celo-infra/src/self-agent.ts`) supporting secp256k1 & Ed25519 signatures, live proof freshness (`isProofFresh`), `selfProofProvider`, `requireAge(18)`, and `sybilLimit(3)`, plus fail-closed age checks and distributed Turso replay guards (`self_replay_guards`). Backed by official `SelfAgent` SDK parity tests ([`packages/celo-infra/test/celo-infra.test.ts`](./packages/celo-infra/test/celo-infra.test.ts)) and HTTP route integration tests ([`apps/web/test/self-x402-route.test.ts`](./apps/web/test/self-x402-route.test.ts)).
- **Server-Enforced Self `x402` APIs (Zero Query-Param Bypass):**
  - **`POST /api/x402/verify/human` (`$0.05 USDT`):** Unconditionally enforces Self Agent ID + `18+` + `sybilLimit=3` before `x402` settlement.
  - **`POST /api/x402/campaigns` (`$0.25 USDT`):** Unconditionally enforces Self Agent ID + `18+` + `sybilLimit=3` before permissionless campaign creation.
- **Opt-In Campaign Proof-of-Human Sybil Gate (`/create`, `/c/[slug]`, `/manage`):** Enforces live `SelfAgentRegistry` checks, optional ZK minimum age (`18+` / `21+`), and cross-wallet 1-payout-per-human caps via an internally stored app-scoped salted hash `keccak256("vire:self-human-v1:" + nullifier)` (never exposed on public endpoints like `/api/self/status`; no name/DOB/passport PII stored) — re-checked inside `withSettlementAgentLock` right before vault release and covered by DB Sybil tests in [`apps/web/test/self-gate.test.ts`](./apps/web/test/self-gate.test.ts).
- **Live Mainnet Proof & Reproducible Judge Script (`pnpm verify:self-x402`):**
  - Live Self Agent `#239` freshness (no public `humanTag`): [`GET /api/self/status`](https://usevire.xyz/api/self/status)
  - Live server-enforced `POST /api/x402/verify/human` (`$0.05 USDT`) tx via `@selfxyz/agent-sdk`: [`0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2`](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2) (Block `84537819`; immediate replay rejected `HTTP 401 REPLAYED_SIGNATURE`) + prior [`0xddf48597…`](https://celoscan.io/tx/0xddf485973c525dcb85ea3c348ffe4c6a34b3f9aca95b8b7904910fa3ea8e0697)
  - Interactive live probe: Toggle **Self Agent ID Gate** ON at [`https://usevire.xyz/console`](https://usevire.xyz/console)

---

## `@celo/buy` Transaction Hashes (`14` Paid Mainnet Calls)

```text
0x1bc9d87a917262c4011e1dd36f9b8d8909b67232bce1420cb9bfa30949d81d71
0xb9052b965d8152d8690567e446d7dab1448674fe6a0eea84aae9bf681bad67ec
0xaa48a4c8df1b6b95cc85b5f39927cc57fd1e2994c930cda92239030a07076873
0x9275ac45eeff4c1b98ec480d14b33a512428f6b0db8a7b1b3b1b2dd028b84348
0x594d3d763bdf251032d42a0ccb4b6c45afe706d7ab6f9e43739f223def784364
0xaf6b9738ebf4b832da4c6a0ef1006f2736e9a1a07512498279bf6ba16601ec71
0x07b7b96986eae05718a0b7e0401e23f58d4fea589ff89bd2c6ace4d6c38e1af2
0x8210b28ab47529a60fa58177d5c36dde12d3133ef36eea5b3166ecbbcc1a0974
0x1e4b56d682bcb1c87568bea76668682ea871ca40472f68694153536a20ce4065
0x84b86dac0fbc397658efd14ef1c7c0e4f4573e7d8568043a79ffb1a54ce3fcfc
0x4e5085442124f20ea4dbbfecef39dc12934edee93aa88a4ecfe059f18c84abc7
0xa2c801999e237799131a054a04a2938c3e61eb5b384e3a409a95699cc7ff1452
0x3a98b92650de9eacbf408f6e0a0d50e8041b35b7af0cdd187a23c4c38121a51f
0x763a9110f4da60d1f4522f405078c2e40e4762d5c4fa28bd81b57aceea2eeb2e
```

---

## Independent Verification Commands (Zero Secrets)

```bash
pnpm verify:mainnet    # 31/31 live Celo Mainnet RPC & endpoint checks
pnpm verify:self-x402  # Zero-key + signed @selfxyz/agent-sdk Self x402 verification
pnpm test              # 68/68 Vitest unit, SDK parity, HTTP route Self+x402, lock & DB Sybil tests
pnpm test:contracts    # 10/10 Foundry unit, 256-run fuzz & 2,048-call solvency invariants
```
