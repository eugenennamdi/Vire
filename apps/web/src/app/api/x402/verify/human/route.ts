import { DEFAULT_SELF_MAX_AGENTS_PER_HUMAN } from "@vire/celo-infra";
import { NextRequest } from "next/server";
import { handleX402VerifyRequest } from "@/lib/x402-verify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Server-enforced Self Agent ID + x402 paid verification & Textile FX quote oracle.
 * Unconditionally enforces `@selfxyz/agent-sdk` signature verification, live Celo Mainnet
 * proof freshness, Self provider match, 18+ ZK age check, per-human Sybil limit (<= 3 agents),
 * and distributed Turso replay protection BEFORE x402 settles $0.05 USDT.
 */
export async function POST(req: NextRequest) {
  return handleX402VerifyRequest({
    req,
    routePath: "/api/x402/verify/human",
    description:
      "Server-enforced Self-verified (18+, sybil-capped) deliverable verification + live Textile FX Celo corridor quote oracle.",
    selfAuth: {
      required: true,
      minAge: 18,
      maxAgentsPerHuman: DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
    },
  });
}
