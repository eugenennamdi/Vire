import { getSelfAgentIdentity } from "@vire/celo-infra";
import { formatTokenAmount } from "@vire/shared";
import { NextResponse } from "next/server";
import {
  getAgentAddress,
  getAgentIdBigInt,
  getAttributionCode,
  getPublicClient,
  getSelfAgentIdBigInt,
  getVaultSnapshot,
} from "@/lib/runtime";
import { formatSelfPublicSummary } from "@/lib/self-gate";
import { getX402PayToAddress } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET() {
  const agentAddress = getAgentAddress();
  const [snap, selfIdentity] = await Promise.all([
    getVaultSnapshot(),
    agentAddress
      ? getSelfAgentIdentity({ publicClient: getPublicClient(), agentAddress }).catch(() => null)
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    ...snap,
    attributionCode: getAttributionCode(),
    agentId: getAgentIdBigInt()?.toString() ?? null,
    selfAgentId:
      selfIdentity && selfIdentity.agentId > 0n
        ? selfIdentity.agentId.toString()
        : getSelfAgentIdBigInt()?.toString() ?? null,
    selfStatus: selfIdentity ? formatSelfPublicSummary(selfIdentity) : null,
    x402PayTo: getX402PayToAddress(),
    usdtBalanceFormatted: snap.usdtBalanceAtomic
      ? formatTokenAmount(snap.usdtBalanceAtomic, "USDT", 2)
      : null,
    totalCommittedBudgetFormatted: snap.totalCommittedBudgetAtomic
      ? formatTokenAmount(snap.totalCommittedBudgetAtomic, "USDT", 2)
      : null,
  });
}
