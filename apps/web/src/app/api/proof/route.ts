import { getSelfAgentIdentity } from "@vire/celo-infra";
import {
  CELO_CONTRACTS,
  CELO_MAINNET_CHAIN_ID,
  CELO_TOKENS,
  celoscanAddressUrl,
  celoscanTxUrl,
  formatTokenAmount,
  type CorridorSymbol,
  type TokenSymbol,
} from "@vire/shared";
import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseReady, getDb, schema } from "@/db";
import { ensureDefaultCampaignsSeeded } from "@/db/seed";
import {
  getAgentAddress,
  getAgentIdBigInt,
  getAppUrl,
  getAttributionCode,
  getLiveReputationSnapshot,
  getPublicClient,
  getSelfAgentIdBigInt,
  getVaultSnapshot,
} from "@/lib/runtime";
import { formatSelfPublicSummary } from "@/lib/self-gate";
import { getX402PayToAddress } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureDatabaseReady();
  await ensureDefaultCampaignsSeeded();

  const db = getDb();
  const agentAddr = getAgentAddress();
  const [vault, reputation, selfIdentity, allSettlements, allSubmissions, allBuyPayments, allX402Inflows, allCampaigns] =
    await Promise.all([
      getVaultSnapshot(),
      getLiveReputationSnapshot(),
      agentAddr
        ? getSelfAgentIdentity({ publicClient: getPublicClient(), agentAddress: agentAddr }).catch(() => null)
        : Promise.resolve(null),
      db.select().from(schema.settlements).orderBy(desc(schema.settlements.settledAt)),
      db.select().from(schema.submissions).orderBy(desc(schema.submissions.createdAt)),
      db.select().from(schema.buyPayments).orderBy(desc(schema.buyPayments.createdAt)),
      db.select().from(schema.x402Inflows).orderBy(desc(schema.x402Inflows.createdAt)),
      db.select().from(schema.campaigns),
    ]);

  const base = getAppUrl();
  const erc8004AgentId = getAgentIdBigInt()?.toString() ?? null;
  const selfAgentId = getSelfAgentIdBigInt()?.toString() ?? null;
  const attributionCode = getAttributionCode();
  const x402PayTo = getX402PayToAddress();

  const campaignById = new Map(allCampaigns.map((c) => [c.id, c]));
  const recipientCounts = new Map<string, number>();
  const corridorStats = new Map<
    CorridorSymbol,
    {
      corridor: CorridorSymbol;
      settlementCount: number;
      totalLocalAtomic: bigint;
      totalUsdtAtomic: bigint;
      latestSwapUrl: string;
      latestPayoutUrl: string;
    }
  >();

  let totalUsdtSettledAtomic = 0n;
  for (const s of allSettlements) {
    const w = s.recipientWallet.toLowerCase();
    recipientCounts.set(w, (recipientCounts.get(w) ?? 0) + 1);
    const corridor = s.corridor as CorridorSymbol;
    const localAtomic = BigInt(s.localAmountAtomic);
    const usdtAtomic = BigInt(s.usdtSpentAtomic);
    totalUsdtSettledAtomic += usdtAtomic;

    const existing = corridorStats.get(corridor);
    if (!existing) {
      corridorStats.set(corridor, {
        corridor,
        settlementCount: 1,
        totalLocalAtomic: localAtomic,
        totalUsdtAtomic: usdtAtomic,
        latestSwapUrl: celoscanTxUrl(s.textileSwapTxHash),
        latestPayoutUrl: celoscanTxUrl(s.payoutTxHash),
      });
    } else {
      existing.settlementCount += 1;
      existing.totalLocalAtomic += localAtomic;
      existing.totalUsdtAtomic += usdtAtomic;
    }
  }

  const repeatRecipients = Array.from(recipientCounts.values()).filter((n) => n >= 2).length;
  const paidBuyReceipts = allBuyPayments.filter((b) => !b.dryRun && b.paymentTxHash);
  const rejectedClaimsCount = allSubmissions.filter((s) => s.status === "REJECTED").length;

  const vaultBalance = vault.usdtBalanceAtomic ? BigInt(vault.usdtBalanceAtomic) : null;
  const vaultCommitted = vault.totalCommittedBudgetAtomic
    ? BigInt(vault.totalCommittedBudgetAtomic)
    : null;

  return NextResponse.json(
    {
      protocol: "Vire",
      chainId: CELO_MAINNET_CHAIN_ID,
      network: "celo-mainnet",
      generatedAt: new Date().toISOString(),
      appUrl: base,
      identities: {
        vaultAddress: vault.address,
        vaultExplorerUrl: vault.address ? celoscanAddressUrl(vault.address) : null,
        settlementAgent: vault.settlementAgent,
        settlementAgentExplorerUrl: vault.settlementAgent
          ? celoscanAddressUrl(vault.settlementAgent)
          : null,
        erc8004AgentId,
        erc8004Registry: CELO_CONTRACTS.ERC8004_IDENTITY_REGISTRY,
        erc8004ReputationRegistry: CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY,
        selfAgentId,
        selfAgentRegistry: CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY,
        selfAgentApiUrl: selfAgentId
          ? `https://agent-api.self.xyz/api/agent/info/${CELO_MAINNET_CHAIN_ID}/${selfAgentId}`
          : null,
        selfAgentStatus: selfIdentity ? formatSelfPublicSummary(selfIdentity) : null,
        attributionCode,
        x402PayTo,
      },
      vaultSolvency: {
        deployed: vault.deployed,
        paused: vault.paused,
        usdtBalanceAtomic: vault.usdtBalanceAtomic,
        usdtBalanceFormatted: vault.usdtBalanceAtomic
          ? formatTokenAmount(vault.usdtBalanceAtomic, "USDT", 2)
          : null,
        totalCommittedBudgetAtomic: vault.totalCommittedBudgetAtomic,
        totalCommittedBudgetFormatted: vault.totalCommittedBudgetAtomic
          ? formatTokenAmount(vault.totalCommittedBudgetAtomic, "USDT", 2)
          : null,
        solvent:
          vaultBalance !== null && vaultCommitted !== null ? vaultBalance >= vaultCommitted : null,
      },
      reputation: reputation.summary,
      metrics: {
        totalSettlements: allSettlements.length,
        uniqueRecipients: recipientCounts.size,
        repeatRecipients,
        corridorsClearedCount: corridorStats.size,
        corridorsCleared: Array.from(corridorStats.keys()),
        totalUsdtSettledFormatted: formatTokenAmount(totalUsdtSettledAtomic, "USDT", 2),
        totalRejectedClaims: rejectedClaimsCount,
        totalPaidBuyCalls: paidBuyReceipts.length,
        totalX402Inflows: allX402Inflows.length,
      },
      corridorBreakdown: Array.from(corridorStats.values()).map((c) => ({
        corridor: c.corridor,
        settlementCount: c.settlementCount,
        totalLocalFormatted: formatTokenAmount(c.totalLocalAtomic, c.corridor, 2),
        totalUsdtFormatted: formatTokenAmount(c.totalUsdtAtomic, "USDT", 4),
        latestSwapUrl: c.latestSwapUrl,
        latestPayoutUrl: c.latestPayoutUrl,
      })),
      proofs: {
        settlements: allSettlements.map((s) => {
          const camp = campaignById.get(s.campaignId);
          const isPrivate = camp?.visibility === "unlisted";
          const corridor = s.corridor as CorridorSymbol;
          return {
            id: s.id,
            corridor,
            partnerName: isPrivate ? "Private Host" : (camp?.partnerName ?? "Vire"),
            campaignTitle: isPrivate ? "Private Campaign" : (camp?.title ?? s.campaignId),
            recipientWallet: s.recipientWallet,
            localAmountFormatted: formatTokenAmount(s.localAmountAtomic, corridor, 2),
            usdtSpentFormatted: formatTokenAmount(s.usdtSpentAtomic, "USDT", 4),
            vaultReleaseUrl: celoscanTxUrl(s.vaultReleaseTxHash),
            textileSwapUrl: celoscanTxUrl(s.textileSwapTxHash),
            payoutUrl: celoscanTxUrl(s.payoutTxHash),
            receiptUrl: celoscanTxUrl(s.receiptTxHash),
            erc8004Rated: s.erc8004Rated,
            selfAgentId: s.selfAgentId ?? null,
            settledAt: s.settledAt,
          };
        }),
        paidBuyReceipts: paidBuyReceipts.map((b) => ({
          id: b.id,
          capabilityId: b.capabilityId,
          paymentToken: b.paymentToken,
          paymentAmountFormatted: formatTokenAmount(
            b.paymentAmountAtomic,
            (b.paymentToken === "USDC" ? "USDC" : "USDT") as TokenSymbol,
            4
          ),
          txUrl: b.paymentTxHash ? celoscanTxUrl(b.paymentTxHash) : null,
          createdAt: b.createdAt,
        })),
        x402Inflows: allX402Inflows.map((x) => {
          const sym = (x.assetSymbol in CELO_TOKENS ? x.assetSymbol : "USDT") as TokenSymbol;
          return {
            id: x.id,
            endpoint: x.endpoint,
            payerWallet: x.payerWallet,
            payToWallet: x.payToWallet,
            assetSymbol: x.assetSymbol,
            amountFormatted: formatTokenAmount(x.amountAtomic, sym, 4),
            txUrl: celoscanTxUrl(x.settlementTxHash),
            blockNumber: x.blockNumber,
            selfAgentId: x.selfAgentId ?? null,
            createdAt: x.createdAt,
          };
        }),
      },
      endpoints: {
        agentCard: `${base}/api/agent-card.json`,
        ledger: `${base}/api/ledger`,
        vault: `${base}/api/vault`,
        selfStatus: `${base}/api/self/status`,
        x402VerifySelf: `${base}/api/x402/verify/human`,
        x402CampaignsSelf: `${base}/api/x402/campaigns`,
        liveCorridors: `${base}/api/corridors/live`,
        llmsTxt: `${base}/llms.txt`,
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=15",
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}
