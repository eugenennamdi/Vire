# Vire — 30-Second Judge & Auditor Verification Guide

Everything on Vire is live on **Celo Mainnet (`42220`)** and verifiable without API keys, wallets, or trust assumptions.

---

## 1. One-Command Zero-Key Mainnet Audit

```bash
git clone https://github.com/eugenennamdi/Vire.git
cd Vire
pnpm install
pnpm verify:mainnet
```

`pnpm verify:mainnet` independently verifies **29 live checks** directly against Celo Mainnet RPC (`https://forno.celo.org`) and `https://usevire.xyz`:

- `VireVault v2` bytecode deployed at `0x8969060F1605A6C351210323169Efb226667b26f`
- Strict role separation (`owner != settlementAgent`, `paused == false`)
- **Live vault solvency invariant:** `USDT.balanceOf(VireVault) == sum(campaign.remainingBudget)`
- **ERC-8004 Agent `#10116`** ownership + live Reputation Registry (`3` wallets, `96/100` avg, `tag: settlement`)
- **Self Agent ID `#239`** verified human-backed credential (`isProofFresh=true`, `provider=selfProofProvider`, `olderThan=18+`, expires Nov 2027) on `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944`
- Live `GET /api/self/status` freshness check + `POST /api/x402/verify?requireSelf=true` (`HTTP 401 MISSING_SELF_HEADERS` bot block before `x402`)
- Public agent discovery (`GET /api/agent-card.json`, `/.well-known/agent-card.json`, `/.well-known/agent-registration.json`)
- Live `HTTP 402 Payment Required` challenge (`POST /api/x402/verify`, v2 `PAYMENT-REQUIRED` header)
- Every completed mainnet settlement (`16 / 16`) verified onchain for recipient payout, Textile FX fill, and **`ERC-8021` attribution (`celo_55a64f75ba4a`)**

To inspect everything as a single JSON payload without cloning:

```bash
curl -sS https://usevire.xyz/api/proof | jq .
curl -sS https://usevire.xyz/api/self/status | jq .
```

---

## 2. Offline Automated Test Suites (Zero Secrets)

```bash
pnpm build
pnpm typecheck
pnpm test              # 64/64 Vitest tests (tokens, Textile FX retries/fallbacks, Self signing & DB Sybil gate, 9-rule Policy Gate, distributed EOA lock & replay guard, x402)
pnpm test:contracts    # Foundry unit + 256-run fuzz + 2,048-call stateful vault solvency invariant suite
```

---

## 3. Fast Visual Walkthrough (2 Minutes in Browser)

1. **[usevire.xyz](https://usevire.xyz)** — Live Textile FX v2 liquidity & cumulative settled volume, interactive payout simulator (test `Valid payout` vs `Blocked claim`), live 6-corridor RFQ rates table, and source code proof tabs.
2. **[usevire.xyz/campaigns](https://usevire.xyz/campaigns)** & **[usevire.xyz/create](https://usevire.xyz/create)** — Filter campaigns synced to `VireVault v2`, or inspect the opt-in **Self Proof-of-Human (`18+` / `21+`)** Sybil gate toggle in `/create`.
3. **[usevire.xyz/ledger](https://usevire.xyz/ledger)** — Inspect all 4 public tabs with Celoscan links on every row:
   - **`Payouts` (`16`):** `$72.57 USDT` across `12` unique external wallets, `4` returning wallets, and `5 / 5` (100%) of all active non-USD local corridors on Textile FX v2 (`cNGN`, `IDRX`, `wARS`, `wBRL`, `wCOP`).
   - **`Blocked` (`2`):** Real invalid-voucher and duplicate-voucher attempts stopped cleanly before touching vault funds.
   - **`Agent spend` (`13`):** Autonomous `@celo/buy` payments (`12 × chainstack.celo`, `1 × tikhub`).
   - **`API` (`7`):** Settled `$0.05 USDT` `x402` inflows across `4` distinct payer wallets, including a live **Self Agent `#239`-signed** verification call ([`0xddf48597…`](https://celoscan.io/tx/0xddf485973c525dcb85ea3c348ffe4c6a34b3f9aca95b8b7904910fa3ea8e0697)).
4. **[usevire.xyz/console](https://usevire.xyz/console)** — Click **Probe 402** (standard `HTTP 402`), toggle **Self Gate ON** and click **Probe Gate** (live `HTTP 401 MISSING_SELF_HEADERS` block before `x402`), or **Pay $0.05 & Verify** with a Celo wallet.
5. **[usevire.xyz/docs](https://usevire.xyz/docs)** — Full protocol, Self Proof-of-Human Sybil gate, settlement lifecycle, corridor, x402 API, and verified mainnet contract reference.

---

## 4. Key Mainnet Proof Highlights

| Criterion | Verified Proof |
|---|---|
| **Textile FX Multi-Corridor Breadth** | `5 / 5` (100%) of all non-USD local currencies with live makers on Textile FX v2 cleared on Celo Mainnet: `cNGN` ([`0xc6bf…`](https://celoscan.io/tx/0xc6bfef6d5a96da60a4da6dde8009d1cf06661eb4fdd7113b7812cef64121f133)), `IDRX` ([`0xfbd0…`](https://celoscan.io/tx/0xfbd0c2846b1e45d2cc0bd0e67955b3b3fb909b96aae64d5f61a986426081b9f1)), `wARS` ([`0x5fb7…`](https://celoscan.io/tx/0x5fb763c131e56a771bfa30862353ebad30277e5c2f591f5ed16c29b26b4e677f)), `wBRL` ([`0xfd3d…`](https://celoscan.io/tx/0xfd3da53aa50966def342b71369a4eddcd28b74eb7774d4a4d40305d2899f5bf8)), `wCOP` ([`0xa82d…`](https://celoscan.io/tx/0xa82dc51ed7ecb8fb1d145b3490df22180f9c2cb54a901fbca5de5af7d34fac17)) — plus bidirectional `cNGN → USDT` conversion live-used by real shoppers. |
| **Real-World Emerging-Market Adoption** | Nigerian retail partner **[SWOT Gadgets](https://swotgadgets.com/)**: `9 / 10` instant cashback vouchers claimed (`90,000 cNGN` instant shopper cashback), `2 / 2` repeat shopper review bonuses, `99.34%–99.96%` net fiat landing in Nigerian bank accounts (OPay via MiniPay × Partna; bank transfer via MiniPay × Fonbnk), 4 public X shopper posts, and organic inbound merchant demand. |
| **Self Agent ID Gate & Verified `x402`** | Opt-in per-campaign **Self Proof-of-Human** Sybil gate (`isProofFresh`, `selfProofProvider`, `18+`/`21+`, cross-wallet 1-payout-per-human via zero-PII nullifier hash across voucher, manual & auto modes) + **`POST /api/x402/verify?requireSelf=true`** enforcing `@selfxyz/agent-sdk` signatures & distributed Turso replay protection before `x402` settlement — proven live on Celo Mainnet by Self Agent `#239` ([`0xddf48597…`](https://celoscan.io/tx/0xddf485973c525dcb85ea3c348ffe4c6a34b3f9aca95b8b7904910fa3ea8e0697)). |
| **Atomic Vault Safety & Rollback** | Live `VireVault.refundUnusedUsdt()` rollback on Celo Mainnet ([`0x371cd707…`](https://celoscan.io/tx/0x371cd707c45a0f49d7adebfda18ceb30ea8d55a1ec9a4f39a61a084fd3e3c065)) restored 100% of released `USDT` and cleared replay state for clean retry ([`0x6f546347…`](https://celoscan.io/tx/0x6f546347d5b760eac5e327c62725c41fc2a36a44236e2c92ea7368db29da9552)). |
| **Autonomous Agent Economy (`x402` + `buy`)** | `13` autonomous `@celo/buy` purchases on Celo Mainnet + `7` settled `x402` verification oracle inflows across `4` independent payer wallets (`0x8ba4…`, `0x727e…`, `0x6534…`, `0x5c53…`). |
| **Identity, Reputation & Attribution** | ERC-8004 `#10116` (`3` distinct wallets, `96/100` avg) + Self Agent ID `#239` (`isProofFresh=true`, `18+`) + ERC-8021 `celo_55a64f75ba4a` verified on `16 / 16` settlements. |
