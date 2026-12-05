import { NextRequest } from "next/server";
import { handleX402VerifyRequest } from "@/lib/x402-verify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  return handleX402VerifyRequest({
    req,
    routePath: "/api/x402/verify",
    description:
      "Vire deliverable verification + live Textile FX Celo corridor quote oracle returning a signed attestation.",
  });
}
