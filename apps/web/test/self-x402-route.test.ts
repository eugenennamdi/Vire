import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  computeSelfAgentKey,
  computeSelfHumanNullifierHash,
  DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
  SelfAgent,
  type SelfAgentStatus,
} from "@vire/celo-infra";
import { NextRequest } from "next/server";
import type { Address } from "viem";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const tempDir = mkdtempSync(join(tmpdir(), "vire-self-x402-route-test-"));
process.env.DATABASE_URL = `file:${join(tempDir, "self-x402-route.db")}`;
process.env.VIRE_X402_PAY_TO = "0xA7A58893e8e57ac028B497A7ecAf59e0c089D216";

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const TEST_AGENT_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const SAMPLE_BODY = JSON.stringify({
  deliverableUrl: "https://github.com/eugenennamdi/Vire",
  deliverableType: "qa_bug",
  criteria: "Valid technical submission with reproducible steps.",
  corridor: "cNGN",
  rewardLocalHuman: "3000",
});

function makeIdentity(addr: Address, overrides: Partial<SelfAgentStatus> = {}): SelfAgentStatus {
  return {
    agentAddress: addr,
    agentKey: computeSelfAgentKey(addr),
    nonce: 1n,
    isVerified: true,
    isRegistered: true,
    hasHumanProof: true,
    isProofFresh: true,
    proofExpiresAt: Math.floor(Date.now() / 1000) + 86400 * 365,
    proofExpiresAtIso: new Date(Date.now() + 86400_000 * 365).toISOString(),
    providerAddress: "0x1111111111111111111111111111111111111111",
    providerMatchesSelf: true,
    humanNullifierHash: computeSelfHumanNullifierHash(0x210623877b54aa11n),
    agentCountForHuman: 1,
    olderThan: 18,
    reauthUrl: null,
    agentId: 239n,
    ...overrides,
  };
}

describe("HTTP Route-Level Self Agent ID + x402 Enforcement", () => {
  beforeAll(async () => {
    const { ensureDatabaseReady } = await import("../src/db/index.js");
    await ensureDatabaseReady();
  });

  it("unconditionally rejects unsigned requests on server-enforced POST /api/x402/verify/human and /api/x402/campaigns with HTTP 401", async () => {
    const { POST: postVerifyHuman } = await import("../src/app/api/x402/verify/human/route.js");
    const { POST: postCampaigns } = await import("../src/app/api/x402/campaigns/route.js");

    // No ?requireSelf query param — server MUST enforce Self unconditionally
    const verifyRes = await postVerifyHuman(
      new NextRequest("https://usevire.xyz/api/x402/verify/human", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: SAMPLE_BODY,
      })
    );
    expect(verifyRes.status).toBe(401);
    const verifyJson = (await verifyRes.json()) as {
      code: string;
      requireSelf: boolean;
      minAge: number;
      sybilLimit: number;
    };
    expect(verifyJson.code).toBe("MISSING_SELF_HEADERS");
    expect(verifyJson.requireSelf).toBe(true);
    expect(verifyJson.minAge).toBe(18);
    expect(verifyJson.sybilLimit).toBe(DEFAULT_SELF_MAX_AGENTS_PER_HUMAN);

    const campRes = await postCampaigns(
      new NextRequest("https://usevire.xyz/api/x402/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Bot Spam Campaign" }),
      })
    );
    expect(campRes.status).toBe(401);
    const campJson = (await campRes.json()) as { code: string; minAge: number; sybilLimit: number };
    expect(campJson.code).toBe("MISSING_SELF_HEADERS");
    expect(campJson.minAge).toBe(18);
    expect(campJson.sybilLimit).toBe(DEFAULT_SELF_MAX_AGENTS_PER_HUMAN);
  });

  it("verifies @selfxyz/agent-sdk signed requests, enforces sybilLimit/minAge/replay, and lets verified humans reach x402", async () => {
    const { handleX402VerifyRequest } = await import("../src/lib/x402-verify.js");
    const sdkAgent = new SelfAgent({ privateKey: TEST_AGENT_KEY, network: "mainnet" });
    const url = "https://usevire.xyz/api/x402/verify/human";

    const signedHeaders = await sdkAgent.signRequest("POST", url, SAMPLE_BODY);

    // 1. Sybil-limit exceeded (agentCountForHuman = 4 > 3) -> HTTP 403 before x402
    const sybilRes = await handleX402VerifyRequest({
      req: new NextRequest(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...signedHeaders },
        body: SAMPLE_BODY,
      }),
      routePath: "/api/x402/verify/human",
      description: "Test route",
      selfAuth: {
        required: true,
        minAge: 18,
        maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
        getIdentity: async (addr) => makeIdentity(addr, { agentCountForHuman: 4 }),
      },
    });
    expect(sybilRes.status).toBe(403);
    expect(((await sybilRes.json()) as { code: string }).code).toBe("SYBIL_LIMIT_EXCEEDED");

    // 2. Underage human (olderThan = 0 < 18) -> HTTP 403 before x402
    const ageRes = await handleX402VerifyRequest({
      req: new NextRequest(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...signedHeaders },
        body: SAMPLE_BODY,
      }),
      routePath: "/api/x402/verify/human",
      description: "Test route",
      selfAuth: {
        required: true,
        minAge: 18,
        maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
        getIdentity: async (addr) => makeIdentity(addr, { olderThan: 0 }),
      },
    });
    expect(ageRes.status).toBe(403);
    expect(((await ageRes.json()) as { code: string }).code).toBe("AGE_REQUIREMENT_NOT_MET");

    // 3. Verified fresh 18+ human with agentCount=1 passes Self gate & reaches HTTP 402 payment challenge
    const challengeRes = await handleX402VerifyRequest({
      req: new NextRequest(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...signedHeaders },
        body: SAMPLE_BODY,
      }),
      routePath: "/api/x402/verify/human",
      description: "Test route",
      selfAuth: {
        required: true,
        minAge: 18,
        maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
        getIdentity: async (addr) => makeIdentity(addr),
      },
    });
    expect(challengeRes.status).toBe(402);
    expect(
      challengeRes.headers.get("payment-required") || challengeRes.headers.get("x-payment-required")
    ).toBeTruthy();

    // 4. Paid request with PAYMENT-SIGNATURE consumes distributed DB replay guard; second identical call MUST return 401 REPLAYED_SIGNATURE
    const paidHeaders = {
      "Content-Type": "application/json",
      ...signedHeaders,
      "PAYMENT-SIGNATURE": "eyJkdW1teSI6dHJ1ZX0=",
    };
    // First paid call passes Self + consumes replay nonce (then fails x402 decode with 402, not 401)
    const firstPaid = await handleX402VerifyRequest({
      req: new NextRequest(url, { method: "POST", headers: paidHeaders, body: SAMPLE_BODY }),
      routePath: "/api/x402/verify/human",
      description: "Test route",
      selfAuth: {
        required: true,
        minAge: 18,
        maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
        getIdentity: async (addr) => makeIdentity(addr),
      },
    });
    expect(firstPaid.status).toBe(402);

    // Exact replay of that signed paid request MUST be rejected 401 REPLAYED_SIGNATURE before x402
    const replayedPaid = await handleX402VerifyRequest({
      req: new NextRequest(url, { method: "POST", headers: paidHeaders, body: SAMPLE_BODY }),
      routePath: "/api/x402/verify/human",
      description: "Test route",
      selfAuth: {
        required: true,
        minAge: 18,
        maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
        getIdentity: async (addr) => makeIdentity(addr),
      },
    });
    expect(replayedPaid.status).toBe(401);
    expect(((await replayedPaid.json()) as { code: string }).code).toBe("REPLAYED_SIGNATURE");
  });

  it("never exposes a linkable humanTag in public Self summaries", async () => {
    const { formatSelfPublicSummary } = await import("../src/lib/self-gate.js");
    const summary = formatSelfPublicSummary(
      makeIdentity("0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089")
    );
    expect("humanTag" in summary).toBe(false);
    expect("humanNullifierHash" in summary).toBe(false);
    expect(summary.verified).toBe(true);
    expect(summary.agentId).toBe("239");
  });
});
