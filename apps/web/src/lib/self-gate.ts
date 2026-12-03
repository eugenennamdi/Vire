import {
  getSelfAgentIdentity,
  SELF_AGENT_CONFIG,
  type SelfAgentStatus,
} from "@vire/celo-infra";
import { type PolicyRuleCode } from "@vire/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Address, Hex } from "viem";
import { ensureDatabaseReady, getDb, schema } from "../db";
import { getPublicClient } from "./runtime";

export interface SelfPublicSummary {
  wallet: Address;
  registryAddress: Address;
  chainId: number;
  verified: boolean;
  registered: boolean;
  hasHumanProof: boolean;
  isProofFresh: boolean;
  providerMatchesSelf: boolean;
  agentId: string | null;
  proofExpiresAt: number | null;
  proofExpiresAtIso: string | null;
  olderThan: number | null;
  agentCountForHuman: number;
  /** Truncated privacy-preserving app-scoped tag derived from human nullifier (never raw nullifier). */
  humanTag: string | null;
  reauthUrl: string | null;
}

export function formatSelfPublicSummary(status: SelfAgentStatus): SelfPublicSummary {
  return {
    wallet: status.agentAddress,
    registryAddress: SELF_AGENT_CONFIG.registry,
    chainId: SELF_AGENT_CONFIG.chainId,
    verified: status.isVerified,
    registered: status.isRegistered,
    hasHumanProof: status.hasHumanProof,
    isProofFresh: status.isProofFresh,
    providerMatchesSelf: status.providerMatchesSelf,
    agentId: status.agentId > 0n ? status.agentId.toString() : null,
    proofExpiresAt: status.proofExpiresAt,
    proofExpiresAtIso: status.proofExpiresAtIso,
    olderThan: status.olderThan,
    agentCountForHuman: status.agentCountForHuman,
    humanTag: status.humanNullifierHash ? status.humanNullifierHash.slice(0, 14) : null,
    reauthUrl: status.reauthUrl,
  };
}

export type CampaignSelfGateResult =
  | {
      enforced: false;
      passed: true;
      identity: null;
      completedByHumanCount: 0;
    }
  | {
      enforced: true;
      passed: true;
      identity: SelfAgentStatus;
      selfAgentId: string;
      selfHumanNullifierHash: Hex;
      completedByHumanCount: number;
    }
  | {
      enforced: true;
      passed: false;
      httpStatus: 409 | 422 | 503;
      failedRule: Extract<PolicyRuleCode, "SELF_HUMAN_VERIFICATION" | "UNIQUE_SELF_HUMAN">;
      reason: string;
      identity: SelfAgentStatus | null;
      reauthUrl?: string | null;
    };

/**
 * Shared server-side Self Agent ID Proof-of-Human + cross-wallet unique human Sybil gate.
 * Enforced consistently across ALL campaign verification modes (voucher, manual, auto)
 * and re-checked at manual approval settlement time to eliminate TOCTOU expiry/Sybil races.
 */
export async function evaluateCampaignSelfHumanGate(params: {
  campaignId: string;
  contributorWallet: Address;
  requireSelfHuman: boolean;
  selfMinAge: number;
  maxPayoutsPerRecipient: number;
  excludeSubmissionId?: string;
  /** Optional identity resolver override for deterministic unit/integration tests. */
  getIdentity?: (wallet: Address) => Promise<SelfAgentStatus>;
}): Promise<CampaignSelfGateResult> {
  if (!params.requireSelfHuman) {
    return {
      enforced: false,
      passed: true,
      identity: null,
      completedByHumanCount: 0,
    };
  }

  let identity: SelfAgentStatus;
  try {
    identity = params.getIdentity
      ? await params.getIdentity(params.contributorWallet)
      : await getSelfAgentIdentity({
          publicClient: getPublicClient(),
          agentAddress: params.contributorWallet,
        });
  } catch {
    return {
      enforced: true,
      passed: false,
      httpStatus: 503,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason:
        "Could not verify Self Agent ID against Celo Mainnet right now. Please try again in a moment.",
      identity: null,
    };
  }

  if (!identity.isRegistered || identity.agentId === 0n || !identity.hasHumanProof) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason:
        "This campaign requires a Self Protocol verified human wallet on Celo Mainnet. Verify this wallet with Self first to claim.",
      identity,
    };
  }

  if (!identity.isProofFresh) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason: `Self Agent #${identity.agentId.toString()} human proof has expired. Refresh your Self proof to claim.`,
      identity,
      reauthUrl: identity.reauthUrl,
    };
  }

  if (!identity.providerMatchesSelf) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason: `Self Agent #${identity.agentId.toString()} was not attested by the official Self proof provider.`,
      identity,
    };
  }

  if (!identity.humanNullifierHash) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason: `Self Agent #${identity.agentId.toString()} is missing an on-chain human nullifier.`,
      identity,
    };
  }

  if (params.selfMinAge > 0 && (identity.olderThan === null || identity.olderThan < params.selfMinAge)) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "SELF_HUMAN_VERIFICATION",
      reason: `This campaign requires a Self-verified human aged ${params.selfMinAge}+ (your on-chain attestation does not satisfy ${params.selfMinAge}+).`,
      identity,
    };
  }

  const nullifierLower = identity.humanNullifierHash.toLowerCase();
  await ensureDatabaseReady();
  const db = getDb();

  const [settledByHuman, activeSubsByHuman] = await Promise.all([
    db
      .select({ id: schema.settlements.id })
      .from(schema.settlements)
      .where(
        and(
          eq(schema.settlements.campaignId, params.campaignId),
          eq(schema.settlements.selfHumanNullifier, nullifierLower)
        )
      ),
    db
      .select({
        id: schema.submissions.id,
        status: schema.submissions.status,
        updatedAt: schema.submissions.updatedAt,
      })
      .from(schema.submissions)
      .where(
        and(
          eq(schema.submissions.campaignId, params.campaignId),
          eq(schema.submissions.selfHumanNullifier, nullifierLower),
          inArray(schema.submissions.status, [
            "PENDING_REVIEW",
            "SUBMITTED",
            "VERIFYING",
            "AUTHORIZED",
            "SWAPPING",
            "PAYING",
          ]),
          ...(params.excludeSubmissionId ? [ne(schema.submissions.id, params.excludeSubmissionId)] : [])
        )
      ),
  ]);

  const now = Date.now();
  const activeInFlight = activeSubsByHuman.filter(
    (s) => s.status === "PENDING_REVIEW" || s.updatedAt > now - 120_000
  );

  if (settledByHuman.length >= params.maxPayoutsPerRecipient) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 422,
      failedRule: "UNIQUE_SELF_HUMAN",
      reason: `This Self-verified human has already claimed the maximum payouts (${settledByHuman.length}/${params.maxPayoutsPerRecipient}) for this campaign across wallets or agents.`,
      identity,
    };
  }

  if (activeInFlight.length > 0) {
    return {
      enforced: true,
      passed: false,
      httpStatus: 409,
      failedRule: "UNIQUE_SELF_HUMAN",
      reason:
        "This Self-verified human already has an active or pending claim in this campaign from another wallet or tab.",
      identity,
    };
  }

  return {
    enforced: true,
    passed: true,
    identity,
    selfAgentId: identity.agentId.toString(),
    selfHumanNullifierHash: identity.humanNullifierHash,
    completedByHumanCount: settledByHuman.length,
  };
}
