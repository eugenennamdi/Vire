# Vire

**Vire lets global businesses, retail merchants, DAOs, and autonomous agents pay people in exact local currency (`cNGN`, `IDRX`, `wARS`, `wBRL`, `wCOP`, `wMXN`) from a non-custodial Celo `USDT` vault using exact-output Textile FX v2 swaps — with zero FX slippage, zero seed phrases, and 99.3%–99.96% net bank cash-out.**

[**Live App**](https://usevire.xyz) · [**Demo Video (2:24)**](https://youtu.be/y5ZQ_RquZLs) · [**Public X Post**](https://x.com/paywithvire/status/2128874332222890168) · [**For Judges**](./JUDGES.md) · [**Submission Manifest**](./SUBMISSION.md) · [Public Ledger](https://usevire.xyz/ledger) · [Proof JSON](https://usevire.xyz/api/proof) · [Developer Console](https://usevire.xyz/console) · [VireVault v2](https://celoscan.io/address/0x8969060F1605A6C351210323169Efb226667b26f)

> **Judge Quickstart (30 seconds, zero API keys):** Run `pnpm verify:mainnet` to independently audit `VireVault v2` solvency (`$2.35 === $2.35 USDT`), `ERC-8004 #10116`, `Self Agent ID #239`, `ERC-8021` calldata tags (`17/17` vault releases, `17/17` Textile swaps, `17/17` receipts, `16/17` payout transfers — `wBRL` proxy-exempt), server-enforced Self + `x402` gates (`POST /api/x402/verify/human` & `POST /api/x402/campaigns`), and all `17` mainnet Textile FX settlements (`Nov 24 – Dec 5, 2026`) directly against Celo Mainnet RPC (**31 / 31 PASS**).
>
> **Running swaps locally:** Read-only verification (`pnpm verify:mainnet`, `pnpm test`, `pnpm test:contracts`) requires **zero keys**. Live Textile FX swap execution with `includeAttribution` requires a Textile Partner API key (`TEXTILE_API_KEY`, wired in [`apps/web/src/lib/runtime.ts#L140-L145`](./apps/web/src/lib/runtime.ts#L140-L145)); set `BUY_DRY_RUN=true` in `.env` to run local verification flows without paid `@celo/buy` calls. See [JUDGES.md](./JUDGES.md) & [SUBMISSION.md](./SUBMISSION.md).

[![Watch the Vire Demo (2:24 on YouTube)](docs/media/demo-thumbnail.jpg)](https://youtu.be/y5ZQ_RquZLs)

*▶ **[Watch the 2:24 Demo Video on YouTube](https://youtu.be/y5ZQ_RquZLs)** · **[View Public X Launch Post (`@paywithvire`)](https://x.com/paywithvire/status/2128874332222890168)***

| 5 Live Textile FX Corridors Cleared (4/4 Static Book + `wCOP`) | Opt-In Self Proof-of-Human Sybil Gate & Verified `x402` |
|---|---|
| ![5 Live Textile FX Corridors Cleared on Celo Mainnet](docs/media/corridors-cleared.jpg) | ![Opt-In Self Proof-of-Human Sybil Gate and Verified x402 API](docs/media/self-proof-of-human.jpg) |

---

## Why Vire Exists

Global businesses, DAOs, and autonomous agents hold USD stablecoins (`USDT` / `USDC`). Meanwhile, customers, merchants, and remote contributors across Africa, Latin America, and Southeast Asia need **exact local currency** (`cNGN`, `IDRX`, `wARS`, `wBRL`, `wCOP`, `wMXN`) landed in their own wallets and bank accounts — without 4–8% wire/FX spreads, multi-day bank settlement, AMM slippage, OTC counterparty risk, or handing treasury custody to an automated bot.

**Vire** is production payout and local-FX settlement infrastructure on **Celo Mainnet (`42220`)** that closes the entire loop end to end:

1. **Non-Custodial Treasury (`VireVault v2`):** Any wallet or Safe multisig funds a campaign on [usevire.xyz/create](https://usevire.xyz/create) using **USD or local stablecoins on Celo — or `CELO` itself** (`USDT`, `USDC`, `cNGN`, `IDRX`, `wARS`, `wBRL`, `wCOP`, `wMXN`, `CELO`). Non-`USDT` deposits auto-convert into `USDT` via Textile FX and lock inside isolated per-campaign budgets with hard onchain limits (`maxPerPayoutUsdt`, fixed UTC daily bucket `dailyLimitUsdt` via `block.timestamp / 1 days`, `maxPayoutsPerRecipient`, and `bytes32 deliverableHash` replay protection). Creators keep exclusive rights to pause, edit limits, transfer custody, or withdraw unspent `USDT` at any time.
2. **Flexible Verification + Opt-In Self Proof-of-Human (`Voucher` · `Manual` · `Auto-AI`):** Creators pick the exact payout trigger for their workflow — cryptographically hashed single-use retail vouchers, owner 1-click approval for freelancers/reviews, or autonomous AI verification backed by paid `@celo/buy` calls and a deterministic Policy Gate. Any campaign can optionally enable **Self Proof-of-Human** (with optional `18+` / `21+` ZK age gating), verifying live freshness on Celo's `SelfAgentRegistry` (`isProofFresh` + `selfProofProvider`) and enforcing **1 payout per unique human across wallets & agents** via an app-scoped salted `keccak256` nullifier hash stored internally only (no name/DOB/passport PII stored).
3. **Single-Transaction Atomic FX Clearing (`Textile FX v2`):** Once approved, `VireVault` releases bounded `USDT` to Vire's settlement agent, which runs an **exact-output (`buyAmount`)** competitive market-maker RFQ swap on **Textile FX v2**, delivers the exact promised local stablecoin amount with zero recipient FX slippage, records an immutable onchain receipt, and atomically refunds unused `USDT` (or 100% on quote expiry via `refundUnusedUsdt()`).
4. **Zero-Friction Onboarding & Last-Mile Bank Cash-Out:** Recipients sign in via **Opera MiniPay** or **Privy** (Google/email embedded Celo wallet — zero seed phrases), receive **`0.25 CELO` launch gas sponsorship** on first payout, convert local payouts back to `USDT` in 1 tap via bidirectional Textile FX swaps, and withdraw straight to local bank accounts (OPay, Moniepoint, Fonbnk, Ripio, IDRX) — achieving **99.3%–99.96% net fiat retention**.
5. **Self-Verified Agent-to-Agent Commerce (`@selfxyz/agent-sdk` + `x402` + `@celo/buy`):** Vire is both a buyer and seller in the Celo agent economy — autonomously spending `USDT` on `@celo/buy` (`chainstack.celo`, `tikhub`) while selling signed deliverable verification + live Textile FX quotes via `HTTP 402` (`api.x402.celo.org`). Both **`POST /api/x402/verify/human`** (`$0.05 USDT`) and **`POST /api/x402/campaigns`** (`$0.25 USDT`) **unconditionally enforce** `@selfxyz/agent-sdk`'s `SelfAgentVerifier` (`18+`, `sybilLimit <= 3` agents/human) plus distributed Turso replay protection **before** `x402` settlement so unsigned or unverified bots are rejected `401/403` upfront.

---

## Live Mainnet Traction & Verified Receipts (Celo `42220`)

Every metric below occurred inside the hackathon window (**`Nov 24 – Dec 5, 2026`**) on Celo Mainnet and is independently machine-verifiable via [`GET /api/proof`](https://usevire.xyz/api/proof), [`usevire.xyz/ledger`](https://usevire.xyz/ledger), and `pnpm verify:mainnet` (**31 / 31 PASS, 0 failures**). We explicitly separate **independent external users** from **protocol corridor-verification and founder test wallets** below.

| Metric | Live Mainnet Proof (`Nov 24 – Dec 5, 2026`) | Verification Source |
|---|---|---|
| **Completed Mainnet Settlements** | **`17` payouts (`$79.46 USDT`)** across **`13` unique wallets** — **`11` independent external `cNGN` wallets** (`13` payouts, `2` independent repeat shoppers) + **`2` protocol corridor-proof wallets** (`4` multi-corridor proofs) | [`/ledger`](https://usevire.xyz/ledger) · [`/api/proof`](https://usevire.xyz/api/proof) |
| **Real Retail Merchant Pilot ([SWOT Gadgets](https://swotgadgets.com/))** | **`10 / 10` vouchers claimed (`100,000 cNGN` instant shopper cashback)** + **`2 / 2` Verified Shopper Review Bonus (`5,000 cNGN`)** to **`2` returning external shoppers** (`Fathia` & `Precious`) | [`/c/swot-gadgets-ember-sales-instant-cashback-0b596`](https://usevire.xyz/c/swot-gadgets-ember-sales-instant-cashback-0b596) |
| **Textile FX v2 Local Corridors Cleared** | **`4 / 4` corridors in Textile's published Celo address book (`cNGN`, `IDRX`, `wARS`, `wBRL`) + `wCOP`** (live on Textile's `LimitOrderReactor` `0xa9AA…35b3` during Colombia interbank hours, Block `84052086`) — **`5` local corridors total** across 3 continents | Celoscan table below |
| **Last-Mile Bank Cash-Out Efficiency** | **`9,934.15 NGN` (99.34%)** landed in OPay via MiniPay × Partna & **`9,996 NGN` (99.96%)** via MiniPay × Fonbnk from `10,000 cNGN` cashback (< 3 min) | Public shopper receipts below |
| **Onchain Vault Solvency & Safety** | **`VireVault v2` verified & 100% solvent** (`$2.35 === $2.35 USDT`), **`2` blocked claims** (invalid + duplicate voucher), **live atomic rollback proven** | [`refundUnusedUsdt()` Tx](https://celoscan.io/tx/0x371cd707c45a0f49d7adebfda18ceb30ea8d55a1ec9a4f39a61a084fd3e3c065) · [`/api/vault`](https://usevire.xyz/api/vault) |
| **ERC-8004 Identity & Reputation** | **Agent `#10116`** · **`4` distinct wallets rated onchain (`97 / 100` avg)** (`tag: settlement`) | [Registration Tx](https://celoscan.io/tx/0x27bbf093c2ce4348e2322088b73ecc9fcd8bcae69ddfeecb3f7c7ccfbc7da704) · [`/api/reputation`](https://usevire.xyz/api/reputation) |
| **Self Agent ID (Proof-of-Human Gate)** | **Self Agent `#239`** (`isProofFresh=true`, `18+`, expires Nov 2027) + **`@selfxyz/agent-sdk` `SelfAgentVerifier`** on server-enforced `POST /api/x402/verify/human` & `/api/x402/campaigns` (`18+`, `sybilLimit=3`) + opt-in campaign Sybil gate | [`/api/self/status`](https://usevire.xyz/api/self/status) · [Live `/verify/human` Tx](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2) |
| **Autonomous Agent Spend (`@celo/buy`)** | **`14` paid onchain `buy` receipts** (`13 × chainstack.celo` `$0.01`, `1 × tikhub` `$0.005`) | [`/ledger` → Agent spend](https://usevire.xyz/ledger) |
| **Live `x402` API Revenue** | **`8` settled `$0.05 USDT` calls (`$0.40 USDT`)** across `4` wallets (`2` external-funded `0x6534…`, `4` founder/integration wallets `0x5c53…`/`0x727e…`, `2` Self `#239` protocol verifications) | [`/ledger` → API](https://usevire.xyz/ledger) · [`/console`](https://usevire.xyz/console) |
| **ERC-8021 Attribution (`celo_55a64f75ba4a`)** | **Verified via `pnpm verify:mainnet`:** `17 / 17` vault releases, `17 / 17` Textile swaps (via Partner `TEXTILE_API_KEY` + `includeAttribution`), `17 / 17` receipts, and `16 / 17` payout transfers (`wBRL` omits trailing calldata on `transfer()` by design because Ripio's `wBRL` proxy rejects extra bytes) | [`scripts/verify-mainnet.ts`](./scripts/verify-mainnet.ts) |

---

### Real-World Case Study: [SWOT Gadgets](https://swotgadgets.com/) (Abeokuta, Ogun State, Nigeria)

To prove Vire works for real non-crypto consumers — not just test wallets — we partnered with **[SWOT Gadgets](https://swotgadgets.com/)** ([`@swotgadgets` on X](https://x.com/swotgadgets)), one of the leading physical tech & gadget stores in Abeokuta, Ogun State (`Shop 40/42, Iya Alasho Shopping Complex, Lalubu Street, Oke-Ilewo Road`), for their Ember Sales instant cashback pilot (**`10 / 10` vouchers claimed, `100,000 cNGN` instant cashback delivered**):

- **Zero crypto setup for shoppers:** Real shoppers redeemed single-use cashback vouchers (`10,000 cNGN` per confirmed order) using Google login, X, or Opera MiniPay, converted `cNGN → USDT` in-app via bidirectional Textile FX swaps, and withdrew Naira directly to Nigerian bank accounts (`9,934.15 NGN` to OPay via MiniPay × Partna; `9,996 NGN` via MiniPay × Fonbnk — under 3 minutes, gas covered by Vire).
- **Organic retention across multiple payout modes:** Shoppers **Fathia Hamzat** (`0x5a50…2858`) and **Precious Lee** (`0xb4fa…c10c`) returned on their exact same wallets to claim a second `2,500 cNGN` **Manual Review** bonus after sharing public X receipts — proving genuine repeat external user retention across both `voucher` and `manual` modes.
- **Organic merchant pull:** A cashback recipient reached out independently to ask how to use Vire to run giveaways and client payouts for their own business next year.

**Quantified Time & Money Saved vs. Status Quo (SWOT Gadgets Pilot):**

| Dimension | Legacy Cross-Border / Manual Promo Payouts | Vire on Celo Mainnet (Verified Live) |
|---|---|---|
| **FX & Payout Loss** | `4%–8%` wire/FX spread + manual bank transfer/dispute fees | **`0.04%–0.66%` net end-to-end** (`9,934.15–9,996 NGN` landed in OPay/bank from `10,000 cNGN`) |
| **Settlement Speed** | `1–3 business days` (or hours of manual merchant bank reconciliation per customer) | **`< 3 minutes` end-to-end** (`~2s` Celo block finality + instant MiniPay withdrawal) |
| **Treasury & Staff Overhead** | Staff manually verify orders, collect bank numbers, and wire payouts — or hand hot-wallet keys to a bot | **Zero manual transfers + zero custody risk:** bounded `VireVault v2` caps, single-use HMAC vouchers, automatic unused-`USDT` dust refunds |

**Public Shopper Testimonials & Onchain Receipts:**

| Shopper | Public X Post | Onchain Proof (Celo Mainnet) |
|---|---|---|
| **Fathia Hamzat** (`@Fathia__Hamzat`) | [Public X receipt & MiniPay withdrawal](https://x.com/Fathia__Hamzat/status/2126970280505385095) | [10,000 cNGN Cashback](https://celoscan.io/tx/0x851ef8d3e597c5754551e647ecf9ba498300a09b759899c1d13c2fcd11066c97) · [2,500 cNGN Repeat Bonus](https://celoscan.io/tx/0xf74806089a3b65906b49caba0f893d74824618828e538a4342330081244a03e6) · [ERC-8004 Rating](https://celoscan.io/tx/0x508e39e2ae39b14e3c85dd6cfd8354831461a02407f108c9195b697d3a4f5520) |
| **Precious Lee** (`@realpreciouslee`) | [Public X MiniPay instant alert](https://x.com/realpreciouslee/status/2126997013996662996) | [10,000 cNGN Cashback](https://celoscan.io/tx/0xc408efd8a0b219a3845c4ebd97a53e9ea3eae11f694e270be086f390d28ccd50) · [2,500 cNGN Repeat Bonus](https://celoscan.io/tx/0x6f546347d5b760eac5e327c62725c41fc2a36a44236e2c92ea7368db29da9552) |
| **Lateef Afolabi** (`@iamlaftag`) | [*"Seamless. Got alert in less than 3mins. Gas fee was also covered."*](https://x.com/iamlaftag/status/2127016552557928950) | Settled onchain in `cNGN`, cashed out `9,934.15 NGN` net to OPay via MiniPay |
| **Mathew Oguntayo** (`@ogagunmathew_`) | [Public X review praising interoperability & localized UX](https://x.com/ogagunmathew_/status/2126993774471487828) | Settled onchain in `cNGN` via SWOT Gadgets Ember Sales campaign |

---

### Multi-Corridor Textile FX v2 Mainnet Settlement Proofs

Vire has settled live Celo Mainnet transactions across **`4 / 4` non-USD local corridors listed in Textile's published Celo address book (`cNGN`, `IDRX`, `wARS`, `wBRL`)** plus **`wCOP` (`0x8a1D…2D76`)**, which is live on Textile's v2 `LimitOrderReactor` (`0xa9AA…35b3`) during Colombia interbank hours (verified onchain in Celo Block `84052086`, [`0xa82dc51e…`](https://celoscan.io/tx/0xa82dc51ed7ecb8fb1d145b3490df22180f9c2cb54a901fbca5de5af7d34fac17)) — **`5` local corridors cleared live** (`wMXN` is wired and activates automatically when Textile makers come online):

| Corridor | Region | Decimals | Volume Cleared | Latest Textile FX Swap | Latest Local Payout | Last-Mile Cash-Out Rail |
|---|---|:---:|---|---|---|---|
| **`cNGN`** (Nigeria — Live Retail) | Africa | `6` | **`107,500 cNGN`** (`$74.47`, `13` tx) | [`0x8e30d36e…`](https://celoscan.io/tx/0x8e30d36ee7ea18b951789245ebd5e190d875a8a208dfbf23c4c2e8964292ada3) | [`0x777a1b8d…`](https://celoscan.io/tx/0x777a1b8d15a70a9698e2a89d03e33736393efe7fcd5091e45e6238aa6a979e45) | In-app `cNGN → USDT` Textile swap → Opera MiniPay (OPay / Moniepoint / Fonbnk) |
| **`IDRX`** (Indonesia — Corridor Proof) | SE Asia | **`2`** | **`22,000 IDRX`** (`$1.19`) | [`0xfbd0c284…`](https://celoscan.io/tx/0xfbd0c2846b1e45d2cc0bd0e67955b3b3fb909b96aae64d5f61a986426081b9f1) | [`0x499a4846…`](https://celoscan.io/tx/0x499a4846a0f78560af495f6befdae56549ad6415ba4851094ba2f05d04eb93b8) | 1:1 IDRX bank redemption (IDR) |
| **`wARS`** (Argentina — Corridor Proof) | LatAm | `18` | **`2,200 wARS`** (`$1.26`) | [`0x5fb763c1…`](https://celoscan.io/tx/0x5fb763c131e56a771bfa30862353ebad30277e5c2f591f5ed16c29b26b4e677f) | [`0x42636684…`](https://celoscan.io/tx/0x4263668439b6d7f901b730bf2456d5cf9af3a1064ed9fb6a9d3f78f0b54826d6) | Prefilled Ripio off-ramp (ARS CBU/CVU) |
| **`wBRL`** (Brazil — Corridor Proof) | LatAm | `18` | **`7 wBRL`** (`$1.24`) | [`0xfd3da53a…`](https://celoscan.io/tx/0xfd3da53aa50966def342b71369a4eddcd28b74eb7774d4a4d40305d2899f5bf8) | [`0x7da1ccbb…`](https://celoscan.io/tx/0x7da1ccbb8e243a15e19d637296fc53fa3e862eb08b6f895109b29ac6d1e36548) | Prefilled Ripio off-ramp (BRL PIX) |
| **`wCOP`** (Colombia — Corridor Proof) | LatAm | `18` | **`4,500 wCOP`** (`$1.30`) | [`0xa82dc51e…`](https://celoscan.io/tx/0xa82dc51ed7ecb8fb1d145b3490df22180f9c2cb54a901fbca5de5af7d34fac17) | [`0xa0334897…`](https://celoscan.io/tx/0xa0334897aad65403e274500b2d8ab2ba57ee32abf8ae692a6e1cbea998fbb071) | Prefilled Ripio off-ramp (COP PSE, interbank hours) |
| **`wMXN`** (Mexico) | LatAm | `18` | Ready (`no_makers_online`) | Wired in `@vire/shared` & `/create` | Auto-activates when Textile makers are live | Prefilled Ripio off-ramp (MXN CLABE) |

### Additional Protocol Proof Transactions (Celo Mainnet)

- **Atomic Vault Rollback (`VireVault.refundUnusedUsdt()`):** [`0x371cd707…`](https://celoscan.io/tx/0x371cd707c45a0f49d7adebfda18ceb30ea8d55a1ec9a4f39a61a084fd3e3c065) — returned 100% of released `USDT` to the campaign vault and unlocked `usedDeliverableHashes` cleanly for 1-click retry (`0x6f546347…`).
- **ERC-8004 Onchain Recipient Ratings (`4` unique wallets, `97/100` avg — verified live via `/api/reputation`):**
  - Shopper `0x8981…a411` (`10,000 cNGN`): [`0xa2766d44…`](https://celoscan.io/tx/0xa2766d4495822fddc3d1808a8a3b7ec866d3f2fda8d5ab91dacb2d839df27d8d)
  - Shopper `0x5a50…2858` (Fathia, `10,000 cNGN`): [`0x508e39e2…`](https://celoscan.io/tx/0x508e39e2ae39b14e3c85dd6cfd8354831461a02407f108c9195b697d3a4f5520)
  - Corridor verification wallet `0xed34…d6c6` (`4,500 wCOP`): [`0x6a68f86d…`](https://celoscan.io/tx/0x6a68f86dd76aebaf2e618ec9d545f89d73f21dc70ec20cfd96cfeaf948cf15de)
- **Autonomous `@celo/buy` Paid Calls (`14` total):**
  - Latest `chainstack.celo` (`$0.01 USDT`, 10th SWOT payout): [`0x1bc9d87a…`](https://celoscan.io/tx/0x1bc9d87a917262c4011e1dd36f9b8d8909b67232bce1420cb9bfa30949d81d71) · prior [`0xb9052b96…`](https://celoscan.io/tx/0xb9052b965d8152d8690567e446d7dab1448674fe6a0eea84aae9bf681bad67ec)
  - `monid.x.tikhub` tweet fetch (`$0.005 USDT`): [`0x763a9110…`](https://celoscan.io/tx/0x763a9110f4da60d1f4522f405078c2e40e4762d5c4fa28bd81b57aceea2eeb2e)
- **Live & Self-Verified `x402` Calls (`8` calls to PayTo `0xA7A5…D216`, transparently labelled):**
  - **Self Agent `#239` (`0x8ba4…8089`, server-enforced `POST /api/x402/verify/human` via `@selfxyz/agent-sdk` `SelfAgentVerifier`, `18+`, `sybilLimit=3`, Block `84537819`):** [`0xee31f9f8…`](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2) (signed by `new SelfAgent().signRequest("POST", "https://usevire.xyz/api/x402/verify/human", body)` with `deliverableUrl: "https://github.com/eugenennamdi/Vire", corridor: "cNGN", rewardLocalHuman: "3000"`; immediate replay rejected `HTTP 401 REPLAYED_SIGNATURE`)
  - **Self Agent `#239` (earlier `?requireSelf=true&minAge=18` verification, Block `84437121`):** [`0xddf48597…`](https://celoscan.io/tx/0xddf485973c525dcb85ea3c348ffe4c6a34b3f9aca95b8b7904910fa3ea8e0697)
  - External-funded wallet `0x6534…9305`: [`0x8c9a645c…`](https://celoscan.io/tx/0x8c9a645cfc0330a3609bef3ecab7481dfb7d04239ccdc71a1dfbd1d51acfc557) · [`0x3c149d31…`](https://celoscan.io/tx/0x3c149d314c8c5a5627364fe2ceebb4747f0c46f87a3fe6e0b736877830f9148d)
  - Founder/integration test wallets `0x5c53…f5f6` & `0x727e…f3b8`: [`0x67918b4d…`](https://celoscan.io/tx/0x67918b4d835e884f61c319e7ce2a07480689394b36ef8b62f056c8a1df349520) · [`0x10377a76…`](https://celoscan.io/tx/0x10377a7628bde2a0b575170042332413d3e836638c2e7886071f349b1398bd1d) · [`0x70766c11…`](https://celoscan.io/tx/0x70766c11754811ff5887bff3bc37b2d27e9dc3d657998f91f42634311d479625) · [`0x98571dc2…`](https://celoscan.io/tx/0x98571dc2a83e621fde8db9bd6b3364f8291e577d3cb0e44787bb7a79f0285cd8)

---

## Self Agent ID: Proof-of-Human Sybil Gate & Verified `x402` API

Public payout pools and autonomous APIs are prime targets for multi-wallet Sybil farming and bot abuse. Vire installs and runs the official **`@selfxyz/agent-sdk` (`v0.3.1`)** (`SelfAgentVerifier` & `SelfAgent` in [`packages/celo-infra/src/self-agent.ts`](./packages/celo-infra/src/self-agent.ts)) against Celo Mainnet `SelfAgentRegistry` ([`0xaC3DF9ABf80d0F5c020C06B04Cced27763355944`](https://celoscan.io/address/0xaC3DF9ABf80d0F5c020C06B04Cced27763355944)) to decide **both** who gets paid from campaign pools and who gets served on Vire's server-enforced `x402` APIs:

### 1. Opt-In Campaign Proof-of-Human Sybil Gate (`/create` · `/c/[slug]` · `/manage`)
- **One toggle when launching a campaign:** In [usevire.xyz/create](https://usevire.xyz/create), campaign owners can switch on **Self Proof-of-Human** (optional; defaults `OFF` so zero-friction retail pilots like SWOT Gadgets remain unobstructed) with an optional ZK minimum-age check (**Any age**, **18+**, or **21+**).
- **Enforced across all 3 payout modes (`voucher`, `manual`, `auto`):** Before locking a voucher, queuing manual review, or spending `$0.01` on `@celo/buy`, and **re-checked inside `withSettlementAgentLock`** right before vault release (`submissions/route.ts` & `submissions/[id]/review/route.ts`), Vire verifies the claimer's live status on Celo Mainnet `SelfAgentRegistry`:
  1. `isVerifiedAgent(agentKey)` **and** `hasHumanProof(agentId)`
  2. `isProofFresh(agentId)` (expired proofs are rejected fail-closed with a direct Self refresh link — never relying on bare `isVerifiedAgent`)
  3. `getProofProvider(agentId) === selfProofProvider()` (official Self Protocol attestation provenance)
  4. `getAgentCredentials(agentId).olderThan >= selfMinAge` (when `18+` or `21+` is set; no name, DOB, nationality, or passport PII is stored)
  5. **1 payout per unique human across wallets & agents:** Computes a deterministic app-scoped salted hash `keccak256("vire:self-human-v1:" + getHumanNullifier(agentId))` stored strictly internally in Turso (never exposed on public endpoints like `/api/self/status`) and enforces campaign payout caps across all wallets/sibling agents of the same human inside `withSettlementAgentLock` + Policy Gate Rules 8 & 9 (`SELF_HUMAN_VERIFICATION`, `UNIQUE_SELF_HUMAN`).
- **Full transparency:** Blocked unverified or duplicate-human attempts are recorded before vault release and displayed in [usevire.xyz/ledger](https://usevire.xyz/ledger) → **Blocked**; verified payouts display a `Self #ID` badge.

### 2. Server-Enforced Self `x402` APIs (`@selfxyz/agent-sdk` `SelfAgentVerifier`)
- **Unconditionally enforced on the server (zero query-param bypass):**
  - **`POST /api/x402/verify/human` (`$0.05 USDT`):** Server-enforced Self-verified deliverable verification + Textile FX quote oracle (`required: true, minAge: 18, maxAgentsPerHuman: 3`).
  - **`POST /api/x402/campaigns` (`$0.25 USDT`):** Server-enforced permissionless campaign creation (`required: true, minAge: 18, maxAgentsPerHuman: 3`).
  - **`POST /api/x402/verify` (`$0.05 USDT`):** Remains open for standard non-Self `x402` callers (and enforces `maxAgentsPerHuman: 3` whenever Self headers or `?requireSelf=true` are passed).
- **Official SDK verification + distributed replay protection:** On live requests, [`verifySelfAgentRequest()`](./packages/celo-infra/src/self-agent.ts) delegates signature recovery (secp256k1 & Ed25519), registry checks, proof freshness, `selfProofProvider`, `sybilLimit(3)`, and `requireAge(18)` directly to **`@selfxyz/agent-sdk`'s `SelfAgentVerifier`**, adds fail-closed age enforcement, and consumes the signature digest atomically in Turso (`self_replay_guards`) **before** `withX402` settles payment — rejecting unsigned/unverified bots (`401`/`403`) and replays (`401 REPLAYED_SIGNATURE`) upfront.
- **Verified with SDK parity & HTTP route tests:** [`packages/celo-infra/test/celo-infra.test.ts`](./packages/celo-infra/test/celo-infra.test.ts) tests signing with the official `SelfAgent` class against our verifier; [`apps/web/test/self-x402-route.test.ts`](./apps/web/test/self-x402-route.test.ts) exercises the real Next.js `POST` route handlers with unsigned (`401`), Sybil-exceeded (`403`), underage (`403`), verified human (`402`), and replayed (`401`) requests.
- **Live Celo Mainnet proof:**
  - **Live Self Agent `#239` status:** [`GET /api/self/status`](https://usevire.xyz/api/self/status) (`verified: true`, `isProofFresh: true`, `olderThan: 18`, `providerMatchesSelf: true`, expires `2027-11-29`; no linkable public `humanTag` exposed)
  - **Live server-enforced `/api/x402/verify/human` (`$0.05 USDT`) tx:** [`0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2`](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2) (Block `84537819`, verified by `@selfxyz/agent-sdk` `SelfAgentVerifier`, logged with `Self #239` in [`/ledger` → API](https://usevire.xyz/ledger))
  - **Interactive playground:** Toggle **Self Agent ID Gate** ON in [usevire.xyz/console](https://usevire.xyz/console) to target `POST /api/x402/verify/human`, probe live `HTTP 401`, or execute a Self-signed + `x402`-paid call from a Celo wallet.

---

## Protocol Architecture

```mermaid
flowchart LR
    ORG["Campaign Creator<br/>(/create · /manage)"] -->|"Fund with Stablecoins or CELO<br/>+ Optional Self Human Gate"| VAULT["VireVault v2<br/>(Non-Custodial USDT Treasury)"]
    USER["Recipient / Shopper<br/>(MiniPay · Privy · Self ID)"] -->|"Redeem Single-Use Voucher<br/>or Submit Proof URL"| WEB["Next.js 15 App<br/>(apps/web)"]
    WEB -->|"Opt-In Self Gate:<br/>isProofFresh + Internal Nullifier + 18+/21+"| SELF["SelfAgentRegistry<br/>(Celo Mainnet · @selfxyz/agent-sdk)"]
    WEB -->|"AI Mode: Paid x402 Call"| BUY["Celo buy Gateway<br/>(TikHub + Chainstack RPC)"]
    BUY -->|"Verdict + Receipt"| GATE["Deterministic Policy Gate<br/>(7 Core + 2 Self Rules)"]
    SELF -->|"Human Proof + Cap Check"| GATE
    WEB -->|"Voucher HMAC Check<br/>or Creator Approval"| GATE
    GATE -->|"Reject -> Blocked Ledger"| DB[("Drizzle + Turso/LibSQL<br/>Public Audit Ledger")]
    GATE -->|"Pass -> Distributed Lease<br/>+ releaseForSettlement()"| VAULT
    VAULT -->|"Bounded USDT"| AGENT["settlementAgent EOA<br/>(ERC-8004 #10116 · Self #239)"]
    AGENT -->|"POST /v2/rfq/request (buyAmount)<br/>includeAttribution + builderCodes"| TEXTILE["Textile FX v2<br/>(LimitOrderReactor / VaultOrderExecutor)"]
    TEXTILE -->|"Atomic Exact Local Payout"| AGENT
    AGENT -->|"Local Payout + 0.25 CELO Gas<br/>(cNGN · IDRX · wARS · wBRL · wCOP)"| USER
    AGENT -->|"recordSettlementReceipt() + Dust/Rollback Refund"| VAULT
    USER -->|"1-Click Local->USDT Textile Swap<br/>MiniPay / Ripio / IDRX Cash-Out + giveFeedback()"| ERC8004["ERC-8004 Reputation<br/>(4 Wallets · 97/100 Avg)"]
    EXT["External AI Agents & Apps"] -->|"SelfAgent Signed + HTTP 402<br/>($0.05 / $0.25 USDT)"| X402["POST /api/x402/verify/human (18+, <=3)<br/>POST /api/x402/campaigns (18+, <=3)"]
```

---

## Production Hardening (Built for Real Traffic, Not a Demo)

Running real retail shoppers and multi-corridor payouts on mainnet surfaced real infrastructure edge cases that we engineered permanent fixes for:

- **Cross-Instance EOA Nonce Serialization (`withSettlementAgentLock`):** An atomic SQLite/Turso lease table (`settlement_locks`, 45s TTL) serializes all settlement agent writes (voucher claims, auto-AI payouts, manual approvals, and gas drips) across serverless instances so concurrent approvals can never collide on EOA nonces — backed by live concurrency unit tests in [`apps/web/test/settlement-lock.test.ts`](./apps/web/test/settlement-lock.test.ts).
- **Resilient Textile FX Quoting & Rounding Recovery:** Automatic 1-retry guard on transient `/rfq/preview` and firm-RFQ blips, automatic fallback to live `/rfq/levels` orderbook pricing when `/rfq/preview` times out, and a two-tier exact-output `USDT` fallback (`99.5% → 98.5%`, clamped at Textile's `$1.00` floor) whenever exact-input `local → USDT` conversion hits a maker `availableComplete: false` rounding edge case.
- **Mainnet Token Proxy Safeguards:** Enforces verified per-token decimals (`IDRX = 2`, `cNGN / USDT / USDC = 6`, Ripio `wFIAT = 18`) and guards `wBRL` transfers via `isTransferSuffixUnsupportedToken()` because Ripio's `wBRL` ERC-20 proxy reverts on trailing ERC-8021 calldata bytes — keeping ERC-8021 attribution on the Textile swap leg while ensuring `wBRL` payouts never revert.
- **Strict Non-Custodial Vault Invariants (`VireVault v2`):** OpenZeppelin `Ownable2Step`, `ReentrancyGuard`, `Pausable`, and `SafeERC20` with balance-delta accounting (`_pullExactUsdt`), role separation (`recipient != settlementAgent && recipient != owner() && recipient != c.creator`), unilateral creator withdrawals even while paused, and Foundry unit + 256-run fuzz + 2,048-call stateful solvency invariant tests (`usdt.balanceOf(vault) >= totalCampaignRemainingBudget`).

---

## Verification & Payout Modes

| Mode | Ideal For | How It Works |
|---|---|---|
| **Single-Use Cashback Vouchers (`voucher`)** | Retail e-commerce cashback, POS promotions, partner loyalty | Merchants mint HMAC-hashed single-use codes from `/manage` with order value (GMV) tracking. Buyers sign in with Google or MiniPay on `/c/[slug]`, redeem their code, and receive exact local currency in one block. |
| **Manual Creator Review (`manual`)** | Freelancer milestones, curated reviews, vendor invoices, grants | Contributors submit any proof link (X, GitHub, Figma, Doc, YouTube). Campaign owners review in `/manage` and click **Approve & Pay** (or **Retry payout** after a vault refund) for instant Textile FX settlement. |
| **Autonomous Proof-of-Work (`auto_ai`)** | Open-source QA bounties, localization sprints, creator deliverables | Contributors link GitHub/X via EIP-191 and submit deliverable URLs. Vire fetches artifacts through an SSRF-guarded pipeline, runs paid `@celo/buy` verification, evaluates the deterministic 7-rule Policy Gate, and settles autonomously. |

---

## Verified Celo Mainnet (`42220`) Contracts & Registries

All addresses and token decimals are defined once in [`packages/shared/src/tokens.ts`](./packages/shared/src/tokens.ts) and verified live against Celo Mainnet RPC by `pnpm doctor` and `pnpm verify:mainnet`.

| Component / Asset | Celo Mainnet Address (`42220`) | Decimals | Role |
|---|---|:---:|---|
| **VireVault v2 (Treasury)** | `0x8969060F1605A6C351210323169Efb226667b26f` | — | Non-custodial multi-tenant USDT vault ([Celoscan](https://celoscan.io/address/0x8969060F1605A6C351210323169Efb226667b26f) · [Deploy Tx](https://celoscan.io/tx/0x4e6e4837f1210a76db42c553f050b882c232a8adb692f475b04bdc4343507050)) |
| **Settlement Agent EOA** | `0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089` | — | Bounded Textile FX taker & payout executor (strictly separated from owner & creators) |
| **x402 PayTo Treasury** | `0xA7A58893e8e57ac028B497A7ecAf59e0c089D216` | — | Receives `$0.05 USDT` / `cNGN` x402 API revenue on Celo Mainnet |
| **USDT** | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | `6` | Treasury accounting & Textile FX sell leg (CIP-64 adapter: `0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72`) |
| **USDC** | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | `6` | Multi-token funding & reference asset (CIP-64 adapter: `0x2F25deB3848C207fc8E0c34035B3Ba7fC157602B`) |
| **cNGN** (Nigeria) | `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f` | `6` | Compliant Naira settlement corridor |
| **IDRX** (Indonesia) | `0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22` | **`2`** | Indonesian Rupiah settlement corridor (**2 decimals only**) |
| **wARS** (Argentina) | `0x0DC4F92879B7670e5f4e4e6e3c801D229129D90D` | `18` | Argentine Peso settlement corridor (Ripio off-ramp) |
| **wBRL** (Brazil) | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | `18` | Brazilian Real settlement corridor (Ripio off-ramp) |
| **wCOP** (Colombia) | `0x8a1D45e102e886510e891d2Ec656a708991e2D76` | `18` | Colombian Peso settlement corridor (Ripio off-ramp) |
| **wMXN** (Mexico) | `0x337E7456B420bD3481e7FA61fA9850343d610d34` | `18` | Mexican Peso settlement corridor (Ripio off-ramp) |
| **Textile LimitOrderReactor** | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | — | Allowlisted Textile FX v2 exact-output RFQ reactor |
| **Textile VaultOrderExecutor** | `0x01b006d5c687bde182aa36F542f1f014144742e2` | — | Allowlisted Textile FX v2 vault executor |
| **ERC-8004 Identity Registry** | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | — | Onchain agent identity NFT (**Agent `#10116`**) |
| **ERC-8004 Reputation Registry** | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | — | Recipient-signed `giveFeedback()` ratings (`4` wallets · `97/100` avg) |
| **Self Agent ID Registry** | `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944` | — | Passport-verified human-backed agent (**Self Agent `#239`**) |

---

## Application Surface & Machine-Readable Endpoints

| Route | Purpose |
|---|---|
| [`/`](https://usevire.xyz) | Protocol overview, live Textile FX liquidity & settled volume, interactive payout simulator, live corridor rates, and verifiable source viewer |
| [`/campaigns`](https://usevire.xyz/campaigns) | Filterable directory (`All` · `Ongoing` · `Ended` + currency tabs) synced directly to onchain `VireVault v2` balances |
| [`/create`](https://usevire.xyz/create) | Self-serve campaign studio: configure corridor, verification mode (`voucher`, `manual`, `auto_ai`), caps, and fund with USD/local stablecoins on Celo or `CELO` |
| [`/manage`](https://usevire.xyz/manage) | Creator workspace: mint single-use vouchers, track retail GMV, approve/retry manual payouts, top up, pause, transfer custody, or withdraw `USDT` |
| [`/c/[slug]`](https://usevire.xyz/c/swot-gadgets-ember-sales-instant-cashback-0b596) | Branded shareable claim page with MiniPay / Privy sign-in, 1-click `local → USDT` Textile swap, bank off-ramps, and returning-user 1-tap ERC-8004 rating |
| [`/ledger`](https://usevire.xyz/ledger) | Public real-time audit ledger (`Payouts` · `Blocked` · `Agent spend` · `API`) with Celoscan links on every row |
| [`/console`](https://usevire.xyz/console) | Live `VireVault v2` inspector and interactive `POST /api/x402/verify` HTTP `402` playground (`USDT` & `cNGN`) |
| [`/docs`](https://usevire.xyz/docs) | Full protocol, API, settlement lifecycle, corridor, and contract technical documentation |
| [`/api/proof`](https://usevire.xyz/api/proof) · [`/api/self/status`](https://usevire.xyz/api/self/status) · [`/llms.txt`](https://usevire.xyz/llms.txt) · [`/api/agent-card.json`](https://usevire.xyz/api/agent-card.json) | Public, unauthenticated (`CORS: *`) machine-readable proof manifest, live Self Agent ID freshness check, agent discovery card, and LLM index |
| `POST /api/x402/verify/human`, `POST /api/x402/campaigns` & `POST /api/x402/verify` | Server-enforced Self Agent ID (`@selfxyz/agent-sdk`, `18+`, `sybilLimit=3`) `HTTP 402` routes (`$0.05` / `$0.25` USDT) + standard `x402` verification oracle |

---

## Quickstart & Independent Verification

### 1. Offline Build & Full Test Suites (Zero Secrets Required)

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test               # 68/68 Vitest tests (tokens, Textile FX, @selfxyz/agent-sdk parity, HTTP route Self+x402 & DB Sybil gate, distributed lock)
forge install --root contracts --no-git foundry-rs/forge-std OpenZeppelin/openzeppelin-contracts
pnpm test:contracts     # Foundry unit + 256-run fuzz + 2,048-call stateful invariant suite
```

### 2. Zero-Key Live Celo Mainnet Verification (`31 / 31` Checks)

```bash
pnpm verify:mainnet     # Verifies VireVault solvency, ERC-8004 #10116, Self #239 freshness, /api/self/status (no public humanTag), server-enforced Self x402 rejection, & all 17 mainnet settlements + ERC-8021 tags
pnpm doctor             # Verifies live token decimals, Textile FX quotes, Celo buy catalog, & x402 facilitator
```

### 3. Reproducing the Self Agent ID + `x402` Gate (`401` Unsigned → `200` Signed → `401` Replay)

```bash
# 1. Zero-key check: proves server-enforced POST /api/x402/verify/human & /api/x402/campaigns reject unsigned bots (HTTP 401, minAge=18, sybilLimit=3)
pnpm verify:self-x402

# 2. Signed + Paid end-to-end check (with any Self-verified Celo key holding >= $0.05 USDT):
#    Signs via official @selfxyz/agent-sdk SelfAgent, settles $0.05 USDT -> HTTP 200 with selfAgent attestation,
#    then immediately replays the same signature -> HTTP 401 REPLAYED_SIGNATURE
SELF_AGENT_PRIVATE_KEY=0x... pnpm verify:self-x402

# 3. Inspect live Self Agent #239 freshness without cloning (no linkable humanTag exposed)
curl -sS https://usevire.xyz/api/self/status | jq .
```

### 4. Local Development & Dry-Run Mode

```bash
cp .env.example .env
# Optional: set BUY_DRY_RUN=true to test verification flows locally without paid @celo/buy calls.
# Live Textile FX swap execution with ERC-8021 includeAttribution requires a Partner TEXTILE_API_KEY
# (wired into TextileClient in apps/web/src/lib/runtime.ts#L140-L145).
pnpm seed
pnpm dev
```

---

## Monorepo Layout

```text
Vire/
├── contracts/          # Foundry: VireVault.sol (v2), unit/fuzz/stateful invariant tests, Celo Mainnet deploy script
├── packages/
│   ├── shared/         # Canonical 8-token / 9-funding-token registry, 6 corridor configs, ERC-8021 helper, ABIs
│   ├── celo-infra/     # sendTaggedTx() (ERC-8021), CIP-64 fee abstraction, ERC-8004 client, Self Agent ID verifier & signer, Celo buy client
│   ├── textile/        # Textile FX v2 RFQ client (exact-output buyAmount, 75s+ timeout, /rfq/levels fallback, max-4 semaphore)
│   └── agent/          # SSRF-guarded fetcher, paid buy verifier, 9-rule Policy Gate (7 core + 2 Self), SettlementOrchestrator
├── apps/web/           # Next.js 15 App Router, Drizzle + Turso/SQLite, Privy + MiniPay, @x402/next, /docs, /ledger, /console
├── scripts/            # verify-mainnet.ts (zero-key judge audit), doctor.ts, register-agent.ts, seed-campaigns.ts
├── JUDGES.md           # 30-second judge verification & scorecard guide
├── SUBMISSION.md       # 1-to-1 Loops House submission field manifest
└── SECURITY.md         # Threat model, vault invariants, and responsible disclosure
```

---

## Post-Hackathon Ecosystem Roadmap

Vire is being built as durable local-currency payout infrastructure for the Celo ecosystem:

1. **Merchant & SMB Expansion (Africa & LatAm):** Onboard additional retail merchants and service businesses — starting with inbound demand generated directly by the SWOT Gadgets pilot — for instant cashback, loyalty, and supplier disbursements in local stablecoins.
2. **Freelancer, Contributor & DAO Local Payroll:** Expand recurring milestone campaigns and Safe multisig custody handoff (`transferCampaignCreator`) so global teams and DAOs can pay contractors in exact `cNGN`, `IDRX`, `wARS`, `wBRL`, and `wCOP` from a single `USDT` treasury.
3. **Automatic Corridor Growth on Textile FX:** Activate `wMXN` and additional Celo local stablecoins (`COPM`, `VGBP`, `VCHF`, and emerging regional issuers) seamlessly as market-maker liquidity comes online on Textile FX v2.
4. **Headless Agent Clearing SDK & Multi-Provider Self Policies:** Package `@vire/sdk` for external AI agents consuming Vire's Self-verified `x402` clearing APIs, and expand opt-in Self Proof-of-Human policies (e.g. regional corridor eligibility and configurable human Sybil caps).
