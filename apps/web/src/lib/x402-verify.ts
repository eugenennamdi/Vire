import { randomUUID } from "node:crypto";
import { verifyDeliverableWithBuy } from "@vire/agent";
import { DEFAULT_SELF_MAX_AGENTS_PER_HUMAN, type SelfAgentStatus } from "@vire/celo-infra";
import {
  computeImpliedRateLocalPerUsdt,
  CORRIDORS,
  formatTokenAmount,
  parseTokenAmount,
  X402VerifyRequestSchema,
} from "@vire/shared";
import { NextRequest, NextResponse } from "next/server";
import { privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";
import { ensureDatabaseReady, getDb, schema } from "@/db";
import { getBuyClient, getTextileClient } from "@/lib/runtime";
import { executeX402ProtectedRoute } from "@/lib/x402";

const VERIFY_PRICE_USDT_ATOMIC = process.env.X402_VERIFY_PRICE_USDT_ATOMIC?.trim() || "50000"; // $0.05 USD₮

export interface X402VerifySelfAuthOptions {
  required?: boolean;
  minAge?: number;
  maxAgentsPerHuman?: number;
  getIdentity?: (agentAddress: Address) => Promise<SelfAgentStatus>;
  checkReplay?: (replayHash: `0x${string}`, expiresAtMs: number) => Promise<boolean>;
}

/**
 * Shared handler for `POST /api/x402/verify` (standard x402) and `POST /api/x402/verify/human`
 * (server-enforced Self Agent ID 18+ & Sybil-capped x402 oracle).
 */
export async function handleX402VerifyRequest(params: {
  req: NextRequest;
  routePath: string;
  description: string;
  selfAuth?: X402VerifySelfAuthOptions;
}): Promise<NextResponse> {
  const sybilCap = params.selfAuth?.maxAgentsPerHuman ?? DEFAULT_SELF_MAX_AGENTS_PER_HUMAN;

  return executeX402ProtectedRoute({
    req: params.req,
    routePath: params.routePath,
    usdtAtomicAmount: VERIFY_PRICE_USDT_ATOMIC,
    description: params.description,
    selfAuth: params.selfAuth,
    handler: async (paidReq: NextRequest, selfIdentity) => {
      const body = await paidReq.json().catch(() => null);
      const parsed = X402VerifyRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid x402 verification request", details: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const { deliverableUrl, deliverableType, criteria, corridor, rewardLocalHuman } = parsed.data;
      const corridorMeta = CORRIDORS[corridor];
      const rewardAtomic = parseTokenAmount(rewardLocalHuman, corridor);

      const [verification, preview] = await Promise.all([
        verifyDeliverableWithBuy(getBuyClient(), {
          deliverableUrl,
          deliverableType,
          campaignTitle: "External x402 Verification Oracle Request",
          criteria,
          githubApiToken: process.env.GITHUB_API_TOKEN?.trim() || undefined,
          useChainstackRpc: process.env.BUY_USE_CHAINSTACK_RPC === "true",
        }),
        getTextileClient()
          .previewExactOutput({
            buyToken: corridorMeta.tokenAddress,
            buyAmountAtomic: rewardAtomic.toString(),
          })
          .catch(() => null),
      ]);

      if (verification.buyReceipts.length > 0) {
        try {
          await ensureDatabaseReady();
          const db = getDb();
          for (const receipt of verification.buyReceipts) {
            await db.insert(schema.buyPayments).values({
              id: `buy_${randomUUID()}`,
              submissionId: null,
              capabilityId: receipt.capabilityId,
              endpointUrl: receipt.endpointUrl,
              paymentToken: receipt.paymentToken,
              paymentAmountAtomic: receipt.paymentAmountAtomic,
              paymentTxHash: receipt.paymentTxHash,
              dryRun: receipt.dryRun,
              createdAt: Date.now(),
            });
          }
        } catch (err) {
          console.warn("[x402/verify] Failed to persist buy receipt:", err);
        }
      }

      const impliedRate =
        preview?.status === "preview" && preview.takerPays
          ? computeImpliedRateLocalPerUsdt(rewardAtomic, preview.takerPays, corridor)
          : null;

      const attestationPayload = {
        service: "vire-x402-verify-oracle",
        endpoint: params.routePath,
        chainId: 42220,
        issuedAt: new Date().toISOString(),
        deliverableUrl: verification.artifact.normalizedUrl,
        deliverableType,
        verdict: verification.verdict,
        corridorQuote: {
          corridor,
          tokenAddress: corridorMeta.tokenAddress,
          tokenDecimals: corridorMeta.decimals,
          requestedLocalAtomic: rewardAtomic.toString(),
          requestedLocalFormatted: formatTokenAmount(rewardAtomic, corridor, 2),
          previewStatus: preview?.status ?? "unavailable",
          estimatedUsdtAtomic: preview?.takerPays ?? null,
          estimatedUsdtFormatted: preview?.takerPays
            ? formatTokenAmount(preview.takerPays, "USDT", 4)
            : null,
          impliedRateLocalPerUsdt: impliedRate,
        },
        ...(selfIdentity
          ? {
              selfAgent: {
                agentId: selfIdentity.agentId.toString(),
                agentAddress: selfIdentity.agentAddress,
                isProofFresh: selfIdentity.isProofFresh,
                providerMatchesSelf: selfIdentity.providerMatchesSelf,
                olderThan: selfIdentity.olderThan,
                agentCountForHuman: selfIdentity.agentCountForHuman,
                maxAgentsPerHuman: sybilCap,
                sybilBound: Boolean(selfIdentity.humanNullifierHash),
                verifier: "@selfxyz/agent-sdk",
              },
            }
          : {}),
        buyReceipts: verification.buyReceipts,
      };

      // Cryptographically sign attestation using Vire's agent key when configured
      let signature: string | null = null;
      let signerAddress: string | null = null;
      const pk = process.env.VIRE_AGENT_PRIVATE_KEY?.trim();
      if (pk && /^0x[0-9a-fA-F]{64}$/.test(pk)) {
        const account = privateKeyToAccount(pk as Hex);
        signerAddress = account.address;
        signature = await account.signMessage({
          message: `Vire-Attestation-v1:\n${JSON.stringify(attestationPayload)}`,
        });
      }

      return NextResponse.json({
        attestation: attestationPayload,
        signerAddress,
        signature,
      });
    },
  });
}
