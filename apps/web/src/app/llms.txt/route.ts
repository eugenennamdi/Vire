import { CELO_CONTRACTS, CELO_MAINNET_CHAIN_ID, DEFAULT_ATTRIBUTION_CODE } from "@vire/shared";
import { NextResponse } from "next/server";
import { getAgentIdBigInt, getAppUrl, getSelfAgentIdBigInt, getVaultAddress } from "@/lib/runtime";

export const revalidate = 300;

export async function GET() {
  const base = getAppUrl();
  const vault = getVaultAddress() ?? "0x8969060F1605A6C351210323169Efb226667b26f";
  const erc8004Id = getAgentIdBigInt()?.toString() ?? "10116";
  const selfAgentId = getSelfAgentIdBigInt()?.toString() ?? "239";

  const body = `# Vire

> Programmable local-currency settlement & multi-corridor Textile FX v2 protocol on Celo Mainnet (${CELO_MAINNET_CHAIN_ID}).
> Merchants and teams fund non-custodial USDt treasuries (VireVault v2) and pay verified recipients exact local currency (cNGN, IDRX, wARS, wBRL, wMXN, wCOP) with zero crypto friction and built-in last-mile cash-out.

## Identities & Onchain Contracts (Celo Mainnet 42220)
- Live App: ${base}
- Technical Docs: ${base}/docs
- VireVault v2 (non-custodial verified Solidity vault): ${vault}
- Settlement Agent EOA: 0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089
- ERC-8004 Identity Registry: ${CELO_CONTRACTS.ERC8004_IDENTITY_REGISTRY} (Agent #${erc8004Id})
- ERC-8004 Reputation Registry: ${CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY} (tag: settlement)
- Self Agent ID Registry: ${CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY} (Self Agent ID #${selfAgentId}, passport verified)
- ERC-8021 Attribution Code: ${DEFAULT_ATTRIBUTION_CODE}
- Textile FX v2 LimitOrderReactor: ${CELO_CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR}

## Public Machine-Readable Endpoints (No Auth Required)
- GET ${base}/api/agent-card.json — ERC-8004 & Self Agent ID registration manifest
- GET ${base}/.well-known/agent-card.json — Well-known agent discovery card
- GET ${base}/.well-known/agent-registration.json — Standard agent registration alias
- GET ${base}/api/campaigns — Live active campaigns synced with onchain VireVault v2 balances
- GET ${base}/api/ledger — Public audit ledger (completed settlements, Textile FX fills, Celo buy receipts, x402 inflows)
- GET ${base}/api/corridors/live — Live Textile FX v2 exact-output rates across cNGN, IDRX, wARS, wBRL, wMXN, wCOP
- GET ${base}/api/vault — Live VireVault v2 onchain state & solvency snapshot
- GET ${base}/api/self/status — Live Celo Mainnet Self Agent ID freshness, provider, and age-threshold check (?wallet=0x...)
- GET ${base}/api/proof — Single machine-readable proof manifest (vault solvency, ERC-8004, Self ID, corridors, buy & x402 receipts)

## Paid Agent Endpoints (HTTP 402 via Celo x402 Facilitator)
- POST ${base}/api/x402/verify — Paid deliverable verification + live Textile FX corridor quote with signed agent attestation (supports ?requireSelf=true&minAge=18|21 for Self Agent ID proof-of-human gating before x402 settlement)
- POST ${base}/api/x402/campaigns — Paid programmatic campaign specification creation (supports requireSelfHuman & selfMinAge campaign flags)

## Zero-Key Local & Mainnet Verification
- git clone https://github.com/eugenennamdi/Vire.git
- pnpm install && pnpm build && pnpm test
- pnpm verify:mainnet
`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
