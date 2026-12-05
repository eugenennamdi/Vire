import { randomUUID } from "node:crypto";
import {
  DEFAULT_SELF_MAX_AGENTS_PER_HUMAN,
  parseX402PaymentResponseHeader,
  SELF_AGENT_HEADERS,
  verifySelfAgentRequest,
  type SelfAgentStatus,
} from "@vire/celo-infra";
import { CELO_TOKENS, DEFAULT_X402_FACILITATOR_URL } from "@vire/shared";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress, type Address } from "viem";
import { claimSelfReplaySignature, ensureDatabaseReady, getDb, schema } from "@/db";
import { getAgentAddress, getCeloRpcUrl, getPublicClient } from "./runtime";
import { buildCeloX402RouteConfig, CELO_MAINNET_CAIP2 } from "./x402-config";

export { buildCeloX402RouteConfig, CELO_MAINNET_CAIP2 };

export function getX402PayToAddress(): Address | null {
  const configured = process.env.VIRE_X402_PAY_TO?.trim();
  if (configured && isAddress(configured)) {
    return getAddress(configured);
  }
  return getAgentAddress();
}

export function getX402FacilitatorUrl(): string {
  return (process.env.X402_FACILITATOR_URL?.trim() || DEFAULT_X402_FACILITATOR_URL).replace(/\/+$/, "");
}

let _resourceServer: x402ResourceServer | null = null;
let _resourceServerInit: Promise<void> | null = null;

export function getX402ResourceServer(): x402ResourceServer {
  if (!_resourceServer) {
    const apiKey = process.env.X402_API_KEY?.trim();
    const facilitator = new HTTPFacilitatorClient({
      url: getX402FacilitatorUrl(),
      createAuthHeaders: async () => {
        if (!apiKey) {
          return { verify: {}, settle: {}, supported: {} };
        }
        const h = { "X-API-Key": apiKey };
        return { verify: h, settle: h, supported: h };
      },
    });
    _resourceServer = new x402ResourceServer(facilitator).register(
      "eip155:*",
      new ExactEvmScheme()
    );
  }
  return _resourceServer;
}

async function getInitializedX402ResourceServer(): Promise<x402ResourceServer> {
  const server = getX402ResourceServer();
  if (!_resourceServerInit) {
    _resourceServerInit = server.initialize().catch((err) => {
      _resourceServerInit = null;
      throw err;
    });
  }
  await _resourceServerInit;
  return server;
}

/**
 * Execute a Next.js route handler wrapped with official `@x402/next` `withX402` protection,
 * optional Self Agent ID cryptographic verification (`?requireSelf=true` or signed `x-self-agent-*` headers),
 * and full audit logging of every settled x402 payment into `x402_inflows`.
 */
export async function executeX402ProtectedRoute(params: {
  req: NextRequest;
  routePath: string;
  usdtAtomicAmount: string;
  description: string;
  selfAuth?: {
    required?: boolean;
    minAge?: number;
    maxAgentsPerHuman?: number;
    /** Optional identity lookup override for deterministic route-level integration tests. */
    getIdentity?: (agentAddress: Address) => Promise<SelfAgentStatus>;
    /** Optional replay guard override for deterministic route-level integration tests. */
    checkReplay?: (replayHash: `0x${string}`, expiresAtMs: number) => Promise<boolean>;
  };
  handler: (req: NextRequest, selfIdentity: SelfAgentStatus | null) => Promise<NextResponse>;
  onSettled?: (txHash: string, response: NextResponse, selfIdentity: SelfAgentStatus | null) => Promise<void>;
}): Promise<NextResponse> {
  const payTo = getX402PayToAddress();
  if (!payTo) {
    return NextResponse.json(
      {
        error: "VIRE_X402_PAY_TO is not configured. Set VIRE_X402_PAY_TO in .env to enable x402 settlement.",
      },
      { status: 503 }
    );
  }

  const requireSelfParam = params.req.nextUrl.searchParams.get("requireSelf")?.toLowerCase();
  const minAgeParam = Number(params.req.nextUrl.searchParams.get("minAge") || "0");
  const minAge =
    params.selfAuth?.minAge ?? (minAgeParam === 18 || minAgeParam === 21 ? minAgeParam : 0);
  const requireSelf = Boolean(
    params.selfAuth?.required || requireSelfParam === "true" || requireSelfParam === "1" || minAge > 0
  );

  const hasSelfHeaders = Boolean(
    params.req.headers.get(SELF_AGENT_HEADERS.SIGNATURE) ||
      params.req.headers.get(SELF_AGENT_HEADERS.TIMESTAMP)
  );

  let verifiedSelfIdentity: SelfAgentStatus | null = null;
  if (requireSelf || hasSelfHeaders) {
    const rawBody = await params.req.clone().text().catch(() => "");
    if (rawBody.length > 64 * 1024) {
      return NextResponse.json(
        { error: "Request body exceeds 64 KB limit for Self-signed x402 calls.", code: "PAYLOAD_TOO_LARGE" },
        { status: 413 }
      );
    }
    const hasPaymentHeader = Boolean(
      params.req.headers.get("payment-signature") || params.req.headers.get("x-payment")
    );
    const maxAgentsPerHuman = params.selfAuth?.maxAgentsPerHuman ?? DEFAULT_SELF_MAX_AGENTS_PER_HUMAN;
    const verification = await verifySelfAgentRequest({
      headers: params.req.headers,
      method: params.req.method,
      url: params.req.nextUrl.pathname + params.req.nextUrl.search,
      rawBody,
      rpcUrl: params.selfAuth?.getIdentity ? undefined : getCeloRpcUrl(),
      publicClient: params.selfAuth?.getIdentity ? undefined : getPublicClient(),
      getIdentity: params.selfAuth?.getIdentity,
      minAge,
      maxAgentsPerHuman,
      // Consume distributed replay nonce on paid execution so @x402/fetch 402-challenge -> retry works seamlessly
      // while blocking any replay of a paid request across serverless instances.
      checkReplay: hasPaymentHeader
        ? (params.selfAuth?.checkReplay ?? claimSelfReplaySignature)
        : undefined,
    });

    if (!verification.ok || !verification.identity) {
      return NextResponse.json(
        {
          error: verification.reason,
          code: verification.code,
          requireSelf: true,
          minAge,
          sybilLimit: maxAgentsPerHuman,
          reauthUrl: verification.reauthUrl ?? null,
          docsUrl: "https://docs.self.xyz/docs/agent-id/overview/",
        },
        { status: verification.status }
      );
    }

    verifiedSelfIdentity = verification.identity;
  }

  const cngnOnly = params.req.nextUrl.searchParams.get("asset")?.toLowerCase() === "cngn";
  const routeConfig = buildCeloX402RouteConfig({
    payTo,
    usdtAtomicAmount: params.usdtAtomicAmount,
    description: params.description,
    cngnOnly,
  });

  const server = await getInitializedX402ResourceServer();
  const wrapped = withX402(
    (paidReq) => params.handler(paidReq, verifiedSelfIdentity),
    { [params.routePath]: routeConfig },
    server,
    undefined,
    undefined,
    false
  );

  const response = await wrapped(params.req);

  if (response.status >= 200 && response.status < 300) {
    const header =
      response.headers.get("payment-response") ?? response.headers.get("x-payment-response");
    const settled = parseX402PaymentResponseHeader(header);
    if (settled.txHash) {
      await ensureDatabaseReady();
      const db = getDb();
      const raw = settled.raw ?? {};
      const extra = (raw.extra as Record<string, unknown> | undefined) ?? {};
      const assetAddr =
        typeof raw.asset === "string"
          ? raw.asset
          : cngnOnly
            ? CELO_TOKENS.cNGN.address
            : CELO_TOKENS.USDT.address;
      const tokenInfo = Object.values(CELO_TOKENS).find(
        (t) => t.address.toLowerCase() === assetAddr.toLowerCase()
      );

      await db.insert(schema.x402Inflows).values({
        id: `x402_${randomUUID()}`,
        endpoint: params.routePath,
        payerWallet: (settled.payer ?? "unknown").toLowerCase(),
        payToWallet: payTo.toLowerCase(),
        assetAddress: assetAddr,
        assetSymbol: tokenInfo?.symbol ?? (cngnOnly ? "cNGN" : "USDT"),
        amountAtomic: typeof raw.amount === "string" ? raw.amount : params.usdtAtomicAmount,
        settlementTxHash: settled.txHash,
        blockNumber: typeof extra.blockNumber === "number" ? extra.blockNumber : null,
        selfAgentId: verifiedSelfIdentity ? verifiedSelfIdentity.agentId.toString() : null,
        selfHumanNullifier: verifiedSelfIdentity?.humanNullifierHash?.toLowerCase() ?? null,
        metadataJson: JSON.stringify(raw),
        createdAt: Date.now(),
      });
      if (params.onSettled) {
        await params.onSettled(settled.txHash, response, verifiedSelfIdentity);
      }
    }
  }

  return response;
}
