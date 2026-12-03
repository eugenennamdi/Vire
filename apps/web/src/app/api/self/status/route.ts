import { getSelfAgentIdentity } from "@vire/celo-infra";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { getAgentAddress, getPublicClient } from "@/lib/runtime";
import { formatSelfPublicSummary } from "@/lib/self-gate";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const walletParam = req.nextUrl.searchParams.get("wallet")?.trim();
  const targetAddress = walletParam
    ? isAddress(walletParam)
      ? getAddress(walletParam)
      : null
    : getAgentAddress();

  if (!targetAddress) {
    return NextResponse.json(
      { error: "Provide a valid Celo EVM ?wallet=0x... address." },
      { status: 400 }
    );
  }

  try {
    const status = await getSelfAgentIdentity({
      publicClient: getPublicClient(),
      agentAddress: targetAddress,
    });
    return NextResponse.json(formatSelfPublicSummary(status), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/self/status] Failed to query SelfAgentRegistry:", err);
    return NextResponse.json(
      { error: "Failed to read Self Agent ID Registry on Celo Mainnet." },
      { status: 503 }
    );
  }
}
