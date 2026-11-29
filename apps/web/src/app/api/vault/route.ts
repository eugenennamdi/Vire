import { formatTokenAmount } from "@vire/shared";
import { NextResponse } from "next/server";
import { getAgentIdBigInt, getAttributionCode, getSelfAgentIdBigInt, getVaultSnapshot } from "@/lib/runtime";
import { getX402PayToAddress } from "@/lib/x402";

export const dynamic = "force-dynamic";

export async function GET() {
  const snap = await getVaultSnapshot();
  return NextResponse.json({
    ...snap,
    attributionCode: getAttributionCode(),
    agentId: getAgentIdBigInt()?.toString() ?? null,
    selfAgentId: getSelfAgentIdBigInt()?.toString() ?? null,
    x402PayTo: getX402PayToAddress(),
    usdtBalanceFormatted: snap.usdtBalanceAtomic
      ? formatTokenAmount(snap.usdtBalanceAtomic, "USDT", 2)
      : null,
    totalCommittedBudgetFormatted: snap.totalCommittedBudgetAtomic
      ? formatTokenAmount(snap.totalCommittedBudgetAtomic, "USDT", 2)
      : null,
  });
}
