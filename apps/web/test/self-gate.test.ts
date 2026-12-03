import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { computeSelfAgentKey, computeSelfHumanNullifierHash, type SelfAgentStatus } from "@vire/celo-infra";
import { CELO_TOKENS, PublishCampaignRequestSchema, X402CreateCampaignRequestSchema } from "@vire/shared";
import type { Address, Hex } from "viem";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const tempDir = mkdtempSync(join(tmpdir(), "vire-self-gate-test-"));
process.env.DATABASE_URL = `file:${join(tempDir, "self-gate.db")}`;

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const WALLET_A = "0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089" as Address;
const WALLET_B_SAME_HUMAN = "0x1111111111111111111111111111111111111111" as Address;
const WALLET_C_OTHER_HUMAN = "0x2222222222222222222222222222222222222222" as Address;
const WALLET_UNVERIFIED = "0x3333333333333333333333333333333333333333" as Address;

const HUMAN_1_NULLIFIER = computeSelfHumanNullifierHash(0x210623877b54aa11n)!;
const HUMAN_2_NULLIFIER = computeSelfHumanNullifierHash(0x9988776655443322n)!;

const CAMPAIGN_SELF_ID = ("0x" + "aa".repeat(32)) as Hex;
const CAMPAIGN_OPEN_ID = ("0x" + "bb".repeat(32)) as Hex;

function makeStatus(wallet: Address, overrides: Partial<SelfAgentStatus> = {}): SelfAgentStatus {
  return {
    agentAddress: wallet,
    agentKey: computeSelfAgentKey(wallet),
    nonce: 1n,
    isVerified: true,
    isRegistered: true,
    hasHumanProof: true,
    isProofFresh: true,
    proofExpiresAt: Math.floor(Date.now() / 1000) + 86400 * 180,
    proofExpiresAtIso: new Date(Date.now() + 86400_000 * 180).toISOString(),
    providerAddress: "0x4444444444444444444444444444444444444444",
    providerMatchesSelf: true,
    humanNullifierHash: HUMAN_1_NULLIFIER,
    agentCountForHuman: 1,
    olderThan: 18,
    reauthUrl: null,
    agentId: 239n,
    ...overrides,
  };
}

describe("Self Proof-of-Human Campaign Sybil Gate (DB-backed end-to-end)", () => {
  beforeAll(async () => {
    const { ensureDatabaseReady, getDb, schema } = await import("../src/db/index.js");
    await ensureDatabaseReady();
    const db = getDb();
    const now = Date.now();

    // 1. Seed a Self-gated campaign (requireSelfHuman=true, selfMinAge=18)
    await db.insert(schema.campaigns).values({
      id: CAMPAIGN_SELF_ID,
      slug: "self-gated-demo",
      partnerName: "Self Demo Partner",
      partnerLocation: "Global",
      isLaunchPartner: false,
      title: "Self Proof-of-Human Demo Campaign",
      description: "1 payout per unique verified human across wallets.",
      criteria: "Submit valid deliverable with fresh Self Agent ID.",
      deliverableType: "promo_post",
      corridor: "cNGN",
      localTokenAddress: CELO_TOKENS.cNGN.address,
      localTokenDecimals: 6,
      rewardLocalAtomic: "2500000000",
      stagesJson: JSON.stringify([
        { stageIndex: 1, title: "Stage 1", instructions: "Submit proof", rewardLocalAtomic: "2500000000", cooldownHours: 0 },
      ]),
      budgetUsdtAtomic: "20000000",
      remainingUsdtAtomic: "20000000",
      maxPerPayoutUsdtAtomic: "5000000",
      dailyLimitUsdtAtomic: "10000000",
      maxPayoutsPerRecipient: 1,
      cooldownHours: 0,
      maxSpreadBps: 250,
      minPassScore: 75,
      active: true,
      requireSelfHuman: true,
      selfMinAge: 18,
      createdAt: now,
    });

    // 2. Seed a standard campaign omitting Self columns to confirm DB defaults stay false / 0
    await db.insert(schema.campaigns).values({
      id: CAMPAIGN_OPEN_ID,
      slug: "standard-open-demo",
      partnerName: "Standard Partner",
      partnerLocation: "Abeokuta",
      isLaunchPartner: false,
      title: "Standard Cashback Campaign",
      description: "Standard cashback campaign without Self gate.",
      criteria: "Redeem valid single-use cashback voucher.",
      deliverableType: "cashback_voucher",
      corridor: "cNGN",
      localTokenAddress: CELO_TOKENS.cNGN.address,
      localTokenDecimals: 6,
      rewardLocalAtomic: "10000000000",
      stagesJson: JSON.stringify([
        { stageIndex: 1, title: "Stage 1", instructions: "Redeem voucher", rewardLocalAtomic: "10000000000", cooldownHours: 0 },
      ]),
      budgetUsdtAtomic: "100000000",
      remainingUsdtAtomic: "100000000",
      maxPerPayoutUsdtAtomic: "10000000",
      dailyLimitUsdtAtomic: "50000000",
      maxPayoutsPerRecipient: 1,
      cooldownHours: 0,
      maxSpreadBps: 250,
      minPassScore: 75,
      active: true,
      createdAt: now,
    });
  });

  it("defaults requireSelfHuman=false & selfMinAge=0 in DB and schemas, and rejects invalid ages", async () => {
    const { getDb, schema } = await import("../src/db/index.js");
    const { eq } = await import("drizzle-orm");
    const db = getDb();

    const [openRow] = await db
      .select()
      .from(schema.campaigns)
      .where(eq(schema.campaigns.id, CAMPAIGN_OPEN_ID))
      .limit(1);
    expect(openRow?.requireSelfHuman).toBe(false);
    expect(openRow?.selfMinAge).toBe(0);

    const parsedDefault = PublishCampaignRequestSchema.parse({
      campaignId: CAMPAIGN_OPEN_ID,
      slug: "my-campaign",
      partnerName: "SWOT Gadgets",
      title: "Ember Cashback",
      description: "Instant local cashback on confirmed orders.",
      criteria: "Redeem your single-use cashback voucher code.",
      deliverableType: "cashback_voucher",
      corridor: "cNGN",
      rewardLocalHuman: "10000",
    });
    expect(parsedDefault.requireSelfHuman).toBe(false);
    expect(parsedDefault.selfMinAge).toBe(0);

    const parsedSelf = PublishCampaignRequestSchema.parse({
      campaignId: CAMPAIGN_SELF_ID,
      slug: "human-only-sprint",
      partnerName: "Vire",
      title: "Verified Human Sprint",
      description: "Self Proof-of-Human gated campaign on Celo.",
      criteria: "Submit proof with fresh Self Agent ID.",
      deliverableType: "promo_post",
      corridor: "cNGN",
      rewardLocalHuman: "3000",
      requireSelfHuman: true,
      selfMinAge: 21,
    });
    expect(parsedSelf.requireSelfHuman).toBe(true);
    expect(parsedSelf.selfMinAge).toBe(21);

    // Invalid age thresholds MUST be rejected by both campaign schemas
    expect(
      PublishCampaignRequestSchema.safeParse({
        ...parsedSelf,
        selfMinAge: 15,
      }).success
    ).toBe(false);
    expect(
      X402CreateCampaignRequestSchema.safeParse({
        partnerName: "Agent Org",
        title: "Invalid Age Campaign",
        description: "Attempting an invalid minimum age value.",
        deliverableType: "qa_bug",
        corridor: "cNGN",
        rewardLocalHuman: "3000",
        budgetUsdtHuman: "10",
        maxPerPayoutUsdtHuman: "3",
        dailyLimitUsdtHuman: "10",
        requireSelfHuman: true,
        selfMinAge: 99,
      }).success
    ).toBe(false);
  });

  it("completely bypasses Self RPC checks when requireSelfHuman=false", async () => {
    const { evaluateCampaignSelfHumanGate } = await import("../src/lib/self-gate.js");
    const spy = vi.fn(async () => makeStatus(WALLET_A));

    const res = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_OPEN_ID,
      contributorWallet: WALLET_UNVERIFIED,
      requireSelfHuman: false,
      selfMinAge: 0,
      maxPayoutsPerRecipient: 1,
      getIdentity: spy,
    });

    expect(res.enforced).toBe(false);
    expect(res.passed).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it("blocks unverified, expired, wrong-provider, underage, and RPC-error claims fail-closed", async () => {
    const { evaluateCampaignSelfHumanGate } = await import("../src/lib/self-gate.js");

    // 1. Unverified wallet -> 422 SELF_HUMAN_VERIFICATION
    const unverified = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_UNVERIFIED,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () =>
        makeStatus(WALLET_UNVERIFIED, {
          isVerified: false,
          isRegistered: false,
          hasHumanProof: false,
          isProofFresh: false,
          providerMatchesSelf: false,
          humanNullifierHash: null,
          olderThan: null,
          agentId: 0n,
        }),
    });
    expect(unverified.passed).toBe(false);
    if (!unverified.passed) {
      expect(unverified.httpStatus).toBe(422);
      expect(unverified.failedRule).toBe("SELF_HUMAN_VERIFICATION");
    }

    // 2. Registered agent with EXPIRED proof -> 422 SELF_HUMAN_VERIFICATION + reauthUrl
    const expired = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () =>
        makeStatus(WALLET_A, {
          isVerified: false,
          isRegistered: true,
          isProofFresh: false,
          reauthUrl: "https://agent-api.self.xyz/api/agent/refresh?agentId=239",
        }),
    });
    expect(expired.passed).toBe(false);
    if (!expired.passed) {
      expect(expired.httpStatus).toBe(422);
      expect(expired.failedRule).toBe("SELF_HUMAN_VERIFICATION");
      expect(expired.reauthUrl).toContain("agentId=239");
    }

    // 3. Wrong proof provider -> 422 SELF_HUMAN_VERIFICATION
    const wrongProvider = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () => makeStatus(WALLET_A, { isVerified: false, providerMatchesSelf: false }),
    });
    expect(wrongProvider.passed).toBe(false);
    if (!wrongProvider.passed) {
      expect(wrongProvider.failedRule).toBe("SELF_HUMAN_VERIFICATION");
    }

    // 4. Age 21+ required when human proved 18+ -> 422 SELF_HUMAN_VERIFICATION
    const underage = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 21,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () => makeStatus(WALLET_A, { olderThan: 18 }),
    });
    expect(underage.passed).toBe(false);
    if (!underage.passed) {
      expect(underage.httpStatus).toBe(422);
      expect(underage.failedRule).toBe("SELF_HUMAN_VERIFICATION");
    }

    // 5. RPC error fails CLOSED (503) — never silently passes
    const rpcDown = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () => {
        throw new Error("RPC timeout");
      },
    });
    expect(rpcDown.passed).toBe(false);
    if (!rpcDown.passed) {
      expect(rpcDown.httpStatus).toBe(503);
      expect(rpcDown.failedRule).toBe("SELF_HUMAN_VERIFICATION");
    }
  });

  it("enforces 1 payout per unique human across different wallets (both in-flight & post-settlement) while allowing independent humans", async () => {
    const { evaluateCampaignSelfHumanGate } = await import("../src/lib/self-gate.js");
    const { getDb, schema } = await import("../src/db/index.js");
    const { eq } = await import("drizzle-orm");
    const db = getDb();
    const now = Date.now();

    // 1. Wallet A (Human #1, Agent #239) passes initially
    const firstPass = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () => makeStatus(WALLET_A, { agentId: 239n, humanNullifierHash: HUMAN_1_NULLIFIER }),
    });
    expect(firstPass.passed).toBe(true);
    if (firstPass.passed && firstPass.enforced) {
      expect(firstPass.selfAgentId).toBe("239");
      expect(firstPass.selfHumanNullifierHash).toBe(HUMAN_1_NULLIFIER);
    }

    // 2. Wallet A enters PENDING_REVIEW in DB
    await db.insert(schema.submissions).values({
      id: "sub_human1_walletA",
      campaignId: CAMPAIGN_SELF_ID,
      stageIndex: 1,
      contributorWallet: WALLET_A.toLowerCase(),
      deliverableUrl: "https://x.com/human1/status/1",
      deliverableNotes: "",
      deliverableHash: ("0x" + "11".repeat(32)) as Hex,
      status: "PENDING_REVIEW",
      selfAgentId: "239",
      selfHumanNullifier: HUMAN_1_NULLIFIER.toLowerCase(),
      createdAt: now,
      updatedAt: now,
    });

    // 3. Wallet B (DIFFERENT wallet, Agent #500, SAME Human #1 nullifier) tries to submit -> BLOCKED 409 UNIQUE_SELF_HUMAN!
    const sybilPending = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_B_SAME_HUMAN,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () =>
        makeStatus(WALLET_B_SAME_HUMAN, { agentId: 500n, humanNullifierHash: HUMAN_1_NULLIFIER }),
    });
    expect(sybilPending.passed).toBe(false);
    if (!sybilPending.passed) {
      expect(sybilPending.httpStatus).toBe(409);
      expect(sybilPending.failedRule).toBe("UNIQUE_SELF_HUMAN");
    }

    // 4. Owner approving Wallet A's own submission (excludeSubmissionId) MUST NOT self-block
    const approveSelfCheck = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_A,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      excludeSubmissionId: "sub_human1_walletA",
      getIdentity: async () => makeStatus(WALLET_A, { agentId: 239n, humanNullifierHash: HUMAN_1_NULLIFIER }),
    });
    expect(approveSelfCheck.passed).toBe(true);

    // 5. Wallet A completes settlement
    await db
      .update(schema.submissions)
      .set({ status: "COMPLETED", updatedAt: Date.now() })
      .where(eq(schema.submissions.id, "sub_human1_walletA"));
    await db.insert(schema.settlements).values({
      id: "set_human1_walletA",
      submissionId: "sub_human1_walletA",
      campaignId: CAMPAIGN_SELF_ID,
      recipientWallet: WALLET_A.toLowerCase(),
      corridor: "cNGN",
      localTokenAddress: CELO_TOKENS.cNGN.address,
      localAmountAtomic: "2500000000",
      usdtSpentAtomic: "1730000",
      usdtRefundedAtomic: "10000",
      vaultReleaseTxHash: ("0x" + "21".repeat(32)) as Hex,
      textileSwapTxHash: ("0x" + "22".repeat(32)) as Hex,
      payoutTxHash: ("0x" + "23".repeat(32)) as Hex,
      receiptTxHash: ("0x" + "24".repeat(32)) as Hex,
      offrampUrl: "https://usevire.xyz",
      selfAgentId: "239",
      selfHumanNullifier: HUMAN_1_NULLIFIER.toLowerCase(),
      settledAt: Date.now(),
    });

    // 6. Wallet B (DIFFERENT wallet, SAME Human #1) tries to claim after settlement -> BLOCKED 422 UNIQUE_SELF_HUMAN!
    const sybilPostSettlement = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_B_SAME_HUMAN,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () =>
        makeStatus(WALLET_B_SAME_HUMAN, { agentId: 500n, humanNullifierHash: HUMAN_1_NULLIFIER }),
    });
    expect(sybilPostSettlement.passed).toBe(false);
    if (!sybilPostSettlement.passed) {
      expect(sybilPostSettlement.httpStatus).toBe(422);
      expect(sybilPostSettlement.failedRule).toBe("UNIQUE_SELF_HUMAN");
    }

    // 7. Wallet B on a multi-payout campaign (maxPayoutsPerRecipient=2) passes while completed=1 < 2
    const repeatCapAllowed = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_B_SAME_HUMAN,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 2,
      getIdentity: async () =>
        makeStatus(WALLET_B_SAME_HUMAN, { agentId: 500n, humanNullifierHash: HUMAN_1_NULLIFIER }),
    });
    expect(repeatCapAllowed.passed).toBe(true);
    if (repeatCapAllowed.passed && repeatCapAllowed.enforced) {
      expect(repeatCapAllowed.completedByHumanCount).toBe(1);
    }

    // 8. Independent Human #2 (Wallet C, Agent #601, DIFFERENT nullifier) MUST PASS!
    const human2Pass = await evaluateCampaignSelfHumanGate({
      campaignId: CAMPAIGN_SELF_ID,
      contributorWallet: WALLET_C_OTHER_HUMAN,
      requireSelfHuman: true,
      selfMinAge: 18,
      maxPayoutsPerRecipient: 1,
      getIdentity: async () =>
        makeStatus(WALLET_C_OTHER_HUMAN, { agentId: 601n, humanNullifierHash: HUMAN_2_NULLIFIER }),
    });
    expect(human2Pass.passed).toBe(true);
    if (human2Pass.passed && human2Pass.enforced) {
      expect(human2Pass.selfAgentId).toBe("601");
      expect(human2Pass.completedByHumanCount).toBe(0);
    }
  });
});
