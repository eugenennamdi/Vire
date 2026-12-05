import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseX402PaymentResponseHeader, SelfAgent } from "@vire/celo-infra";
import { CELO_TOKENS } from "@vire/shared";
import { x402Client } from "@x402/core/client";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

/**
 * Reproducible Self Agent ID + x402 verification script for judges & auditors.
 *
 * 1. Zero-key check (always runs): proves server-enforced `POST /api/x402/verify/human` and
 *    `POST /api/x402/campaigns` reject unsigned callers with HTTP 401 (`MISSING_SELF_HEADERS`).
 * 2. Signed + Paid check (runs when `SELF_AGENT_PRIVATE_KEY` or `VIRE_AGENT_PRIVATE_KEY` is set):
 *    signs the exact request with official `@selfxyz/agent-sdk` (`SelfAgent.signRequest`),
 *    pays $0.05 USDT via Celo x402, asserts HTTP 200 with verified `attestation.selfAgent`,
 *    and immediately replays the same signature to prove HTTP 401 `REPLAYED_SIGNATURE`.
 *
 * Usage:
 *   pnpm verify:self-x402
 *   SELF_AGENT_PRIVATE_KEY=0x... pnpm verify:self-x402
 */
function loadEnvFallback() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const k = m[1]!;
      let v = m[2]!.trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  } catch {
    // .env optional for zero-key checks
  }
}

async function main() {
  loadEnvFallback();
  const appUrl = (process.env.VIRE_PUBLIC_URL?.trim() || "https://usevire.xyz").replace(/\/+$/, "");
  const endpoint = `${appUrl}/api/x402/verify/human`;
  const campaignsEndpoint = `${appUrl}/api/x402/campaigns`;

  const payload = JSON.stringify({
    deliverableUrl: "https://github.com/eugenennamdi/Vire",
    deliverableType: "qa_bug",
    criteria: "Valid technical submission with reproducible steps.",
    corridor: "cNGN",
    rewardLocalHuman: "3000",
  });

  console.log("========================================================================");
  console.log("  VIRE SELF AGENT ID + x402 VERIFIER (@selfxyz/agent-sdk)");
  console.log("========================================================================\n");

  // 1. Unsigned requests MUST be rejected with HTTP 401 BEFORE x402 settlement
  const unsignedVerify = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  });
  const unsignedVerifyBody = (await unsignedVerify.json().catch(() => ({}))) as Record<string, unknown>;
  if (unsignedVerify.status !== 401 || unsignedVerifyBody.code !== "MISSING_SELF_HEADERS") {
    throw new Error(
      `Expected HTTP 401 MISSING_SELF_HEADERS on unsigned ${endpoint}, got ${unsignedVerify.status}: ${JSON.stringify(unsignedVerifyBody)}`
    );
  }
  console.log(
    `PASS  Unsigned POST /api/x402/verify/human -> HTTP 401 (${unsignedVerifyBody.code}, minAge=${unsignedVerifyBody.minAge}, sybilLimit=${unsignedVerifyBody.sybilLimit})`
  );

  const unsignedCamp = await fetch(campaignsEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Unsigned test" }),
  });
  const unsignedCampBody = (await unsignedCamp.json().catch(() => ({}))) as Record<string, unknown>;
  if (unsignedCamp.status !== 401 || unsignedCampBody.code !== "MISSING_SELF_HEADERS") {
    throw new Error(
      `Expected HTTP 401 MISSING_SELF_HEADERS on unsigned ${campaignsEndpoint}, got ${unsignedCamp.status}: ${JSON.stringify(unsignedCampBody)}`
    );
  }
  console.log(
    `PASS  Unsigned POST /api/x402/campaigns    -> HTTP 401 (${unsignedCampBody.code}, minAge=${unsignedCampBody.minAge}, sybilLimit=${unsignedCampBody.sybilLimit})`
  );

  const pk = (process.env.SELF_AGENT_PRIVATE_KEY?.trim() || process.env.VIRE_AGENT_PRIVATE_KEY?.trim()) as
    | Hex
    | undefined;
  const runPaid = process.argv.includes("--paid") || Boolean(process.env.SELF_AGENT_PRIVATE_KEY?.trim());

  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk) || !runPaid) {
    console.log(
      "\nINFO  Skipping live $0.05 USDT signed call (pass --paid or set SELF_AGENT_PRIVATE_KEY=0x... with a Self-verified Celo key holding >= $0.05 USDT)."
    );
    return;
  }

  // 2. Sign request with official @selfxyz/agent-sdk SelfAgent
  const selfAgent = new SelfAgent({ privateKey: pk, network: "mainnet" });
  const selfHeaders = await selfAgent.signRequest("POST", endpoint, payload);
  console.log(`\nINFO  Signed request via @selfxyz/agent-sdk SelfAgent (${selfAgent.address})`);

  // Step 2a: Challenge request passes Self gate and receives HTTP 402 PAYMENT-REQUIRED
  const challengeRes = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...selfHeaders },
    body: payload,
  });
  const reqHeader =
    challengeRes.headers.get("payment-required") ?? challengeRes.headers.get("x-payment-required");
  if (challengeRes.status !== 402 || !reqHeader) {
    throw new Error(
      `Expected HTTP 402 after passing Self gate, got HTTP ${challengeRes.status}: ${await challengeRes.text()}`
    );
  }
  console.log("PASS  Signed SelfAgent passed gate        -> HTTP 402 PAYMENT-REQUIRED");

  // Step 2b: Sign EIP-3009 $0.05 USDT payment and submit with Self headers
  const paymentRequired = decodePaymentRequiredHeader(reqHeader);
  const account = privateKeyToAccount(pk);
  const client = new x402Client();
  client.setSpendControls({ maxAmountPerPayment: "$0.10" });
  registerExactEvmScheme(client, {
    signer: account,
    policies: [
      (_v, reqs) => {
        const usdt = reqs.filter((r) => r.asset.toLowerCase() === CELO_TOKENS.USDT.address.toLowerCase());
        return usdt.length > 0 ? usdt : reqs;
      },
    ],
  });
  const paymentPayload = await client.createPaymentPayload(paymentRequired);
  const sigHeader = encodePaymentSignatureHeader(paymentPayload);

  const paidRes = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "PAYMENT-SIGNATURE": sigHeader,
      ...selfHeaders,
    },
    body: payload,
  });
  const paidJson = (await paidRes.json().catch(() => ({}))) as {
    attestation?: { selfAgent?: Record<string, unknown>; verdict?: Record<string, unknown> };
    error?: string;
  };
  if (paidRes.status !== 200 || !paidJson.attestation?.selfAgent) {
    throw new Error(`Expected HTTP 200 with selfAgent attestation, got ${paidRes.status}: ${JSON.stringify(paidJson)}`);
  }
  const respHeader =
    paidRes.headers.get("payment-response") ?? paidRes.headers.get("x-payment-response");
  const settled = parseX402PaymentResponseHeader(respHeader);

  console.log(`PASS  Signed + Paid x402 settlement       -> HTTP 200 (tx=${settled.txHash ?? "n/a"})`);
  console.log(`      selfAgent = ${JSON.stringify(paidJson.attestation.selfAgent)}`);

  // Step 2c: Replaying the exact signed paid headers MUST fail with HTTP 401 REPLAYED_SIGNATURE
  const replayRes = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "PAYMENT-SIGNATURE": sigHeader,
      ...selfHeaders,
    },
    body: payload,
  });
  const replayJson = (await replayRes.json().catch(() => ({}))) as { code?: string };
  if (replayRes.status !== 401 || replayJson.code !== "REPLAYED_SIGNATURE") {
    throw new Error(
      `Expected HTTP 401 REPLAYED_SIGNATURE on replay, got ${replayRes.status}: ${JSON.stringify(replayJson)}`
    );
  }
  console.log("PASS  Replayed signed paid request        -> HTTP 401 (REPLAYED_SIGNATURE)");
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
