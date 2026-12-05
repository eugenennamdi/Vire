# Vire — 30-Second Judge & Auditor Verification Guide

Everything on Vire is live on **Celo Mainnet (`42220`)** and verifiable without API keys, wallets, or trust assumptions.

[**Live App**](https://usevire.xyz) · [**Demo Video (2:24)**](https://youtu.be/y5ZQ_RquZLs) · [**Public X Launch Post**](https://x.com/paywithvire/status/2128874332222890168) · [**Submission Manifest**](./SUBMISSION.md) · [**Proof JSON**](https://usevire.xyz/api/proof)

---

## 1. One-Command Zero-Key Mainnet Audit

```bash
git clone https://github.com/eugenennamdi/Vire.git
cd Vire
pnpm install
pnpm verify:mainnet
```

`pnpm verify:mainnet` independently verifies **31 live checks** directly against Celo Mainnet RPC (`https://forno.celo.org`) and `https://usevire.xyz`:

- `VireVault v2` bytecode deployed & fully verified on Blockscout at `0x8969060F1605A6C351210323169Efb226667b26f`
- Strict role separation (`owner != settlementAgent`, `paused == false`)
- **Live vault solvency invariant:** `USDT.balanceOf(VireVault) == sum(campaign.remainingBudget)` (`$2.35 === $2.35 USDT` exact to 6 decimals)
- **ERC-8004 Agent `#10116`** ownership + live Reputation Registry (`4` wallets, `97/100` avg, `tag: settlement`)
- **Self Agent ID `#239`** verified human-backed credential (`isProofFresh=true`, `provider=selfProofProvider`, `olderThan=18+`, expires Nov 2027) on `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944`
- Live `GET /api/self/status` freshness check (confirms no linkable public `humanTag`) + server-enforced `POST /api/x402/verify/human` and `POST /api/x402/campaigns` (`HTTP 401 MISSING_SELF_HEADERS`, `minAge=18+`, `sybilLimit=3` before `x402`)
- Public agent discovery (`GET /api/agent-card.json`, `/.well-known/agent-card.json`, `/.well-known/agent-registration.json`)
- Live `HTTP 402 Payment Required` challenge (`POST /api/x402/verify`, v2 `PAYMENT-REQUIRED` header)
- Every completed mainnet settlement (`17` total, all inside `Nov 24 – Dec 4, 2026`) verified onchain for recipient payout, Textile FX fill, and **`ERC-8021` attribution (`celo_55a64f75ba4a`)** across `17 / 17` vault releases, `17 / 17` Textile swaps (Partner key `includeAttribution`), `17 / 17` receipts, and `16 / 17` payout transfers (`wBRL` omits trailing calldata on `transfer()` by design because Ripio's `wBRL` proxy rejects extra bytes)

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
pnpm test              # 68/68 Vitest tests (tokens, Textile FX retries/fallbacks, @selfxyz/agent-sdk parity, HTTP route Self+x402 & DB Sybil gate, 9-rule Policy Gate, distributed EOA lock, x402)
pnpm verify:self-x402  # Zero-key check of server-enforced Self x402 routes (pass SELF_AGENT_PRIVATE_KEY=0x... to run live signed 200 + replay 401)
pnpm test:contracts    # Foundry unit + 256-run fuzz + 2,048-call stateful vault solvency invariant suite
```

---

## 3. Fast Visual Walkthrough (2 Minutes in Browser)

1. **[Demo Video (2:24 on YouTube)](https://youtu.be/y5ZQ_RquZLs)** — Full walkthrough from SWOT Gadgets' physical store in Abeokuta to `VireVault v2`, live claim & bank cash-out, `5` live Textile FX corridors (`4/4` published Celo book + `wCOP`), Self Proof-of-Human Sybil gate, and `pnpm verify:mainnet`.
2. **[usevire.xyz](https://usevire.xyz)** — Live Textile FX v2 liquidity & cumulative settled volume, interactive payout simulator (test `Valid payout` vs `Blocked claim`), live 6-corridor RFQ rates table, and source code proof tabs.
3. **[usevire.xyz/campaigns](https://usevire.xyz/campaigns)** & **[usevire.xyz/create](https://usevire.xyz/create)** — Filter campaigns synced to `VireVault v2`, or toggle **Self Proof-of-Human (`18+` / `21+`)** in `/create` to inspect the Sybil & ZK age gate controls.
4. **[usevire.xyz/ledger](https://usevire.xyz/ledger)** — Inspect all 4 public tabs with Celoscan links on every row:
   - **`Payouts` (`17`):** `$79.46 USDT` across `13` unique wallets — `10 / 10` real SWOT Gadgets shoppers (`100,000 cNGN`), `2 / 2` repeat shopper review bonuses (`5,000 cNGN` to returning wallets `0x5a50…` & `0xb4fa…`), `1` earlier `2,500 cNGN` payout, plus `4` clearly labelled multi-corridor verification proofs (`IDRX`, `wARS`, `wBRL`, `wCOP`) across `2` verification wallets (`0xed34…`, `0xf27f…`).
   - **`Blocked` (`2`):** Real invalid-voucher and duplicate-voucher attempts stopped cleanly before touching vault funds.
   - **`Agent spend` (`14`):** Autonomous `@celo/buy` payments (`13 × chainstack.celo`, `1 × tikhub`).
   - **`API` (`8`):** Settled `$0.05 USDT` `x402` calls (`2` external-funded `0x6534…`, `4` founder/integration wallets `0x5c53…`/`0x727e…`, and `2` Self Agent `#239`-signed protocol verifications — latest on server-enforced `/api/x402/verify/human` via `@selfxyz/agent-sdk` [`0xee31f9f8…`](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2) + prior [`0xddf48597…`](https://celoscan.io/tx/0xddf485973c525dcb85ea3c348ffe4c6a34b3f9aca95b8b7904910fa3ea8e0697)).
5. **[usevire.xyz/console](https://usevire.xyz/console)** — Click **Probe 402** (standard `HTTP 402`), toggle **Self Agent ID Gate ON** to target server-enforced `POST /api/x402/verify/human` and click **Probe Gate** (live `HTTP 401 MISSING_SELF_HEADERS`, `minAge=18`, `sybilLimit=3`), or **Pay $0.05 & Verify** with a Celo wallet.
6. **[usevire.xyz/docs](https://usevire.xyz/docs)** — Full protocol, Self Proof-of-Human Sybil gate, settlement lifecycle, corridor, x402 API, and verified mainnet contract reference.

---

## 4. Key Mainnet Proof Highlights (Mapped to 4 × 25% Rubric)

| Criterion (25% each) | Verified Proof (Live vs. Protocol Verification Clearly Separated) |
|---|---|
| **1. Quality of Execution** | Fully verified non-custodial `VireVault v2` (`$2.35 === $2.35 USDT` solvent, fixed UTC daily caps via `block.timestamp / 1 days`), exact-output (`buyAmount`) Textile FX v2 across **`4 / 4` corridors in Textile's static Celo address book (`cNGN`, `IDRX`, `wARS`, `wBRL`) + live `wCOP`** on Textile's `LimitOrderReactor` (Block `84052086`, [`0xa82d…`](https://celoscan.io/tx/0xa82dc51ed7ecb8fb1d145b3490df22180f9c2cb54a901fbca5de5af7d34fac17)) — `5` corridors cleared live, live `refundUnusedUsdt()` rollback ([`0x371c…`](https://celoscan.io/tx/0x371cd707c45a0f49d7adebfda18ceb30ea8d55a1ec9a4f39a61a084fd3e3c065)), `68` Vitest + `10` Foundry (256 fuzz / 2,048 invariant calls) + `31 / 31` zero-key `verify:mainnet`. |
| **2. Clear Value Proposition** | Vire lets global businesses, retail merchants, DAOs, and AI agents pay people in exact local currency (`cNGN`, `IDRX`, `wARS`, `wBRL`, `wCOP`, `wMXN`) from a non-custodial Celo `USDT` vault using exact-output Textile FX v2 swaps — zero FX slippage, zero seed phrases, and **99.34%–99.96%** net bank cash-out (vs `4%–8%` wire loss & `1–3 day` delays). |
| **3. Initial Traction & Tagged Onchain Activity** | All activity strictly inside `Nov 24 – Dec 4, 2026`: `17` settlements (`$79.46 USDT` — `11` independent external `cNGN` wallets with `2` independent repeat shoppers `Fathia` & `Precious` + `2` protocol corridor-proof wallets), `ERC-8021` `celo_55a64f75ba4a` verified on `17/17` releases, `17/17` Textile swaps (Partner key), `17/17` receipts & `16/17` payouts (`wBRL` proxy-exempt), `14` autonomous `@celo/buy` purchases, `8` settled `x402` calls (`2` external-funded, `4` founder/integration, `2` Self `#239` via `@selfxyz/agent-sdk` [`0xee31f9f8…`](https://celoscan.io/tx/0xee31f9f8e08445106e1198e3614ab3e028544c2a43f5f10bc846e3b9a2bb3ee2)), `4` onchain ERC-8004 ratings (`97/100`), and server-enforced Self + `x402` endpoints (`POST /api/x402/verify/human` & `/api/x402/campaigns`). |
| **4. Named User & Real Job Done** | **[SWOT Gadgets](https://swotgadgets.com/)** ([`@swotgadgets`](https://x.com/swotgadgets), physical electronics retailer in Abeokuta, Ogun State, Nigeria): **`10 / 10` instant cashback vouchers claimed (`100,000 cNGN`)** + `2 / 2` repeat shopper review bonuses, `99.34%–99.96%` net Naira landing in OPay/Nigerian bank accounts in `< 3 minutes`, `4` public X shopper posts, and organic inbound merchant demand. |
