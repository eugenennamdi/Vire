import {
  createCeloPublicClient,
  decodeAttributionSuffix,
  getAgentIdentity,
  getReputationSummary,
  getSelfAgentIdentity,
  verifyAttributionTx,
} from "@vire/celo-infra";
import {
  CELO_CONTRACTS,
  CELO_MAINNET_CHAIN_ID,
  CELO_TOKENS,
  DEFAULT_ATTRIBUTION_CODE,
  DEFAULT_CELO_RPC_URL,
  formatTokenAmount,
  isAllowedTextileTarget,
  VIRE_VAULT_ABI,
} from "@vire/shared";
import { erc20Abi, getAddress, type Address, type Hash, type Hex } from "viem";

/**
 * Zero-key, zero-secret Celo Mainnet verification script for judges and auditors.
 * Re-verifies VireVault v2 solvency, ERC-8004 #10116, Self Agent ID #239, live public
 * endpoints, and every settled mainnet payout + ERC-8021 attribution tag directly from Celo RPC.
 *
 * Usage: pnpm verify:mainnet
 */
const DEFAULT_VAULT: Address = getAddress("0x8969060F1605A6C351210323169Efb226667b26f");
const DEFAULT_AGENT: Address = getAddress("0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089");
const DEFAULT_ERC8004_ID = 10116n;
const DEFAULT_SELF_ID = 239n;
const DEFAULT_APP_URL = "https://usevire.xyz";

let failures = 0;

function pass(label: string, detail: string) {
  console.log(`PASS  ${label.padEnd(28)} ${detail}`);
}

function fail(label: string, detail: string) {
  failures += 1;
  console.error(`FAIL  ${label.padEnd(28)} ${detail}`);
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i + 1 < attempts) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  throw lastErr;
}

interface VerifiedTxRecord {
  ok: boolean;
  to: string | null;
  codes: string[];
}

/**
 * Verify a Celo Mainnet tx's mined status, target, and ERC-8021 calldata suffix.
 * Uses Forno RPC first; falls back to Celo Blockscout archive API when Forno prunes
 * historical receipts older than ~24-36 hours.
 */
async function inspectMainnetTx(
  publicClient: ReturnType<typeof createCeloPublicClient>,
  hash: Hash
): Promise<VerifiedTxRecord> {
  try {
    const [tx, rcpt, attr] = await Promise.all([
      withRetry(() => publicClient.getTransaction({ hash })),
      withRetry(() => publicClient.getTransactionReceipt({ hash })),
      withRetry(() => verifyAttributionTx({ publicClient, hash })),
    ]);
    return {
      ok: rcpt.status === "success",
      to: tx.to ?? null,
      codes: attr.codes,
    };
  } catch {
    const res = await fetch(`https://celo.blockscout.com/api/v2/transactions/${hash}`, {
      headers: { Accept: "application/json", "User-Agent": "vire-verify-mainnet/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new Error(`Archive lookup failed for ${hash} (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      status?: string;
      to?: { hash?: string } | null;
      raw_input?: string;
    };
    const rawInput = (data.raw_input ?? "0x") as Hex;
    const decoded = rawInput.length > 2 ? decodeAttributionSuffix(rawInput) : null;
    return {
      ok: data.status === "ok",
      to: data.to?.hash ?? null,
      codes: decoded ? [...decoded.codes] : [],
    };
  }
}

interface LedgerSettlement {
  id: string;
  corridor: string;
  localAmountAtomic: string;
  usdtSpentAtomic: string;
  recipientWallet: string;
  vaultReleaseTxHash: Hash;
  textileSwapTxHash: Hash;
  payoutTxHash: Hash;
  receiptTxHash: Hash;
}

async function main() {
  const rpcUrl = process.env.CELO_RPC_URL?.trim() || DEFAULT_CELO_RPC_URL;
  const appUrl = (process.env.VIRE_PUBLIC_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, "");
  const vault = getAddress((process.env.VIRE_VAULT_ADDRESS?.trim() || DEFAULT_VAULT) as Address);
  const expectedAgent = getAddress(DEFAULT_AGENT);
  const tag = process.env.VIRE_ATTRIBUTION_CODE?.trim() || DEFAULT_ATTRIBUTION_CODE;
  const publicClient = createCeloPublicClient({ rpcUrl, chainId: CELO_MAINNET_CHAIN_ID });

  console.log("========================================================================");
  console.log("  VIRE MAINNET VERIFIER — Zero-Key Celo Mainnet (42220) Audit");
  console.log("========================================================================\n");

  // 1. VireVault v2 onchain custody, role separation, and solvency invariant
  const [bytecode, owner, agent, paused, usdtBal, committed] = await Promise.all([
    publicClient.getBytecode({ address: vault }),
    publicClient.readContract({ address: vault, abi: VIRE_VAULT_ABI, functionName: "owner" }),
    publicClient.readContract({ address: vault, abi: VIRE_VAULT_ABI, functionName: "settlementAgent" }),
    publicClient.readContract({ address: vault, abi: VIRE_VAULT_ABI, functionName: "paused" }),
    publicClient.readContract({ address: CELO_TOKENS.USDT.address, abi: erc20Abi, functionName: "balanceOf", args: [vault] }),
    publicClient.readContract({ address: vault, abi: VIRE_VAULT_ABI, functionName: "totalCampaignRemainingBudget" }),
  ]);

  if (bytecode && bytecode.length > 2) {
    pass("VireVault v2 bytecode", `${vault} deployed on Celo Mainnet`);
  } else {
    fail("VireVault v2 bytecode", `No bytecode at ${vault}`);
  }
  if (owner.toLowerCase() !== agent.toLowerCase() && agent.toLowerCase() === expectedAgent.toLowerCase()) {
    pass("Role separation", `owner=${owner.slice(0, 10)}… != agent=${agent.slice(0, 10)}… (paused=${paused})`);
  } else {
    fail("Role separation", `Unexpected roles: owner=${owner}, agent=${agent}`);
  }
  if (usdtBal >= committed) {
    pass(
      "Vault solvency invariant",
      `usdt.balanceOf=${formatTokenAmount(usdtBal, "USDT", 2)} >= committed=${formatTokenAmount(committed, "USDT", 2)} USD₮`
    );
  } else {
    fail("Vault solvency invariant", `Insolvent: balance=${usdtBal} < committed=${committed}`);
  }

  // 2. ERC-8004 Identity & Reputation + Self Agent ID
  const [erc8004, rep, selfStatus] = await Promise.all([
    getAgentIdentity({ publicClient, agentId: DEFAULT_ERC8004_ID }),
    getReputationSummary({ publicClient, agentId: DEFAULT_ERC8004_ID }),
    getSelfAgentIdentity({ publicClient, agentAddress: expectedAgent }),
  ]);

  if (erc8004.owner.toLowerCase() === expectedAgent.toLowerCase()) {
    pass("ERC-8004 Agent #10116", `owner=${erc8004.owner}, uri=${erc8004.agentUri}`);
  } else {
    fail("ERC-8004 Agent #10116", `Expected owner ${expectedAgent}, got ${erc8004.owner}`);
  }
  pass("ERC-8004 Reputation", `tag=${rep.tag}, feedbackCount=${rep.feedbackCount}, avg=${rep.averageScore ?? "n/a"}`);

  if (
    selfStatus.isVerified &&
    selfStatus.isProofFresh &&
    selfStatus.providerMatchesSelf &&
    selfStatus.agentId === DEFAULT_SELF_ID
  ) {
    pass(
      `Self Agent ID #${selfStatus.agentId.toString()}`,
      `fresh=true, provider=self, olderThan=${selfStatus.olderThan ?? 0}+, expires=${selfStatus.proofExpiresAtIso ?? "n/a"} (${selfStatus.agentAddress})`
    );
  } else {
    fail(
      "Self Agent ID",
      `Expected fresh Self-attested #${DEFAULT_SELF_ID}, got verified=${selfStatus.isVerified} fresh=${selfStatus.isProofFresh} providerMatch=${selfStatus.providerMatchesSelf} id=${selfStatus.agentId}`
    );
  }

  // 3. Public Agent Discovery, Live Self Gate & x402 HTTP 402 Checks
  for (const path of ["/api/agent-card.json", "/.well-known/agent-card.json", "/.well-known/agent-registration.json"]) {
    const res = await fetch(`${appUrl}${path}`, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const json = (await res.json()) as { registrations?: Array<{ agentId: number }> };
      const ids = (json.registrations ?? []).map((r) => r.agentId);
      pass(`GET ${path}`, `HTTP ${res.status}, registrations=[${ids.join(", ")}]`);
    } else {
      fail(`GET ${path}`, `HTTP ${res.status}`);
    }
  }

  const selfApiRes = await fetch(`${appUrl}/api/self/status`, { headers: { Accept: "application/json" } });
  if (selfApiRes.ok) {
    const selfApi = (await selfApiRes.json()) as {
      verified?: boolean;
      isProofFresh?: boolean;
      agentId?: string | null;
      olderThan?: number | null;
      humanTag?: unknown;
    };
    const noLinkableTag = !("humanTag" in selfApi);
    if (selfApi.verified && selfApi.isProofFresh && selfApi.agentId === DEFAULT_SELF_ID.toString() && noLinkableTag) {
      pass("GET /api/self/status", `HTTP 200, verified=true, fresh=true, agentId=#${selfApi.agentId}, olderThan=${selfApi.olderThan ?? 0}+ (no public humanTag)`);
    } else {
      fail("GET /api/self/status", `Unexpected Self status payload (noLinkableTag=${noLinkableTag}): ${JSON.stringify(selfApi)}`);
    }
  } else {
    fail("GET /api/self/status", `HTTP ${selfApiRes.status}`);
  }

  const x402Res = await fetch(`${appUrl}/api/x402/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deliverableUrl: "https://github.com/eugenennamdi/Vire" }),
  });
  if (x402Res.status === 402 && (x402Res.headers.get("payment-required") || x402Res.headers.get("x-payment-required"))) {
    pass("POST /api/x402/verify", "HTTP 402 Payment Required with v2 PAYMENT-REQUIRED header");
  } else {
    fail("POST /api/x402/verify", `Expected HTTP 402, got HTTP ${x402Res.status}`);
  }

  const x402HumanRes = await fetch(`${appUrl}/api/x402/verify/human`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deliverableUrl: "https://github.com/eugenennamdi/Vire" }),
  });
  if (x402HumanRes.status === 401) {
    const body = (await x402HumanRes.json().catch(() => ({}))) as {
      code?: string;
      minAge?: number;
      sybilLimit?: number;
    };
    pass(
      "POST /api/x402/verify/human",
      `HTTP 401 (${body.code ?? "blocked"}, minAge=${body.minAge ?? 0}+, sybilLimit=${body.sybilLimit ?? 0}) — server-enforced before x402`
    );
  } else {
    fail("POST /api/x402/verify/human", `Expected HTTP 401 for unsigned server-enforced call, got HTTP ${x402HumanRes.status}`);
  }

  const x402CampaignsRes = await fetch(`${appUrl}/api/x402/campaigns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Unsigned probe" }),
  });
  if (x402CampaignsRes.status === 401) {
    const body = (await x402CampaignsRes.json().catch(() => ({}))) as {
      code?: string;
      minAge?: number;
      sybilLimit?: number;
    };
    pass(
      "POST /api/x402/campaigns",
      `HTTP 401 (${body.code ?? "blocked"}, minAge=${body.minAge ?? 0}+, sybilLimit=${body.sybilLimit ?? 0}) — server-enforced before x402`
    );
  } else {
    fail("POST /api/x402/campaigns", `Expected HTTP 401 for unsigned campaign creation, got HTTP ${x402CampaignsRes.status}`);
  }

  // 4. Verify live completed settlements from /api/ledger directly against Celo Mainnet RPC
  const ledgerRes = await fetch(`${appUrl}/api/ledger`, { headers: { Accept: "application/json" } });
  if (!ledgerRes.ok) {
    fail("GET /api/ledger", `HTTP ${ledgerRes.status}`);
  } else {
    const ledger = (await ledgerRes.json()) as {
      metrics?: Record<string, unknown>;
      completedSettlements?: LedgerSettlement[];
    };
    const settlements = ledger.completedSettlements ?? [];
    pass("Live public ledger", `${settlements.length} completed settlements reported on ${appUrl}/ledger`);

    for (const [idx, s] of settlements.entries()) {
      const label = `Settlement #${idx + 1} (${s.corridor})`;
      const [swapInfo, payoutInfo, releaseInfo, receiptInfo] = await Promise.all([
        inspectMainnetTx(publicClient, s.textileSwapTxHash),
        inspectMainnetTx(publicClient, s.payoutTxHash),
        inspectMainnetTx(publicClient, s.vaultReleaseTxHash),
        inspectMainnetTx(publicClient, s.receiptTxHash),
      ]);

      const swapOk = swapInfo.ok && Boolean(swapInfo.to && isAllowedTextileTarget(swapInfo.to));
      const payoutOk = payoutInfo.ok;
      // Ripio's wBRL ERC-20 proxy reverts on trailing ERC-8021 calldata on transfer(); its release, Textile swap, and receipt are all tagged.
      const payoutTagOk = s.corridor === "wBRL" || payoutInfo.codes.includes(tag);
      const taggedOk =
        swapInfo.codes.includes(tag) &&
        releaseInfo.codes.includes(tag) &&
        receiptInfo.codes.includes(tag) &&
        payoutTagOk;

      if (swapOk && payoutOk && taggedOk) {
        const payoutTagNote = s.corridor === "wBRL" ? "payout=wBRL-proxy-exempt" : "payout=tagged";
        pass(
          label,
          `recipient=${s.recipientWallet.slice(0, 10)}… | Textile=${s.textileSwapTxHash.slice(0, 10)}… | payout=${s.payoutTxHash.slice(0, 10)}… | ERC-8021=${tag} (${payoutTagNote})`
        );
      } else {
        fail(
          label,
          `swapOk=${swapOk}, payoutOk=${payoutOk}, taggedOk=${taggedOk} (swapCodes=${swapInfo.codes.join(",")}, payoutCodes=${payoutInfo.codes.join(",")})`
        );
      }
    }
  }

  console.log("\n========================================================================");
  if (failures === 0) {
    console.log("  ALL MAINNET CHECKS PASSED (0 failures)");
  } else {
    console.error(`  VERIFICATION FAILED (${failures} failure${failures === 1 ? "" : "s"})`);
    process.exitCode = 1;
  }
  console.log("========================================================================");
}

main().catch((err) => {
  console.error("Mainnet verification crashed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
