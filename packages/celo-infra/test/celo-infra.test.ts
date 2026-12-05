import { toDataSuffix } from "@celo/attribution-tags";
import { computeSigningMessage as sdkComputeSigningMessage, SelfAgent } from "@selfxyz/agent-sdk";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it, vi } from "vitest";
import {
  buildAttributionDataSuffix,
  CELO_CONTRACTS,
  CELO_TOKENS,
  DEFAULT_ATTRIBUTION_CODE,
} from "@vire/shared";
import {
  appendAttributionSuffixSafe,
  buildAgentCardManifest,
  buildGiveFeedbackCall,
  buildSelfRegistrationLink,
  canonicalizeSelfSigningUrl,
  CeloBuyClient,
  computeSelfAgentKey,
  computeSelfBodyHash,
  computeSelfHumanNullifierHash,
  computeSelfRegistrationChallenge,
  computeSelfSigningMessage,
  decodeAttributionSuffix,
  parseX402PaymentResponseHeader,
  resolveSafeFeeCurrency,
  SELF_AGENT_CONFIG,
  SELF_AGENT_HEADERS,
  sendTaggedErc20Transfer,
  signSelfAgentRequest,
  verifySelfAgentRequest,
  type SelfAgentStatus,
} from "../src/index.js";

describe("packages/celo-infra security & protocol guards", () => {
  it("appends ERC-8021 suffix cleanly and blocks double-tagging", () => {
    const baseCalldata = "0xa9059cbb0000000000000000000000001111111111111111111111111111111111111111" as const;
    const tagged = appendAttributionSuffixSafe(baseCalldata, DEFAULT_ATTRIBUTION_CODE);
    const decoded = decodeAttributionSuffix(tagged);

    expect(decoded).not.toBeNull();
    expect(decoded?.codes).toEqual([DEFAULT_ATTRIBUTION_CODE]);
    expect(decoded?.schemaId).toBe(0);

    // Must throw if called a second time on already-tagged calldata
    expect(() => appendAttributionSuffixSafe(tagged, DEFAULT_ATTRIBUTION_CODE)).toThrow(/double-tag/i);
  });

  it("enforces CIP-64 USD₮ FeeCurrency Adapter and rejects raw 6-decimal token addresses", () => {
    expect(resolveSafeFeeCurrency({ useUsdtFeeAbstraction: true })).toBe(CELO_CONTRACTS.USDT_FEE_ADAPTER);
    expect(resolveSafeFeeCurrency({ useUsdtFeeAbstraction: false })).toBeUndefined();
    expect(() =>
      resolveSafeFeeCurrency({ feeCurrencyAdapter: CELO_TOKENS.USDT.address })
    ).toThrow(/FeeCurrency Adapter/i);
    expect(() =>
      resolveSafeFeeCurrency({ feeCurrencyAdapter: CELO_TOKENS.USDC.address })
    ).toThrow(/FeeCurrency Adapter/i);
  });

  it("builds valid ERC-8004 registration manifest and giveFeedback calldata", () => {
    const card = buildAgentCardManifest({
      appUrl: "https://vire.example.com/",
      vaultAddress: "0x2222222222222222222222222222222222222222",
      agentId: 42n,
    });
    expect(card.type).toBe("https://eips.ethereum.org/EIPS/eip-8004#registration-v1");
    expect(card.x402Support).toBe(true);
    expect(card.registrations?.[0]?.agentId).toBe(42);
    expect(card.registrations?.[0]?.agentRegistry).toBe(
      `eip155:42220:${CELO_CONTRACTS.ERC8004_IDENTITY_REGISTRY}`
    );
    expect(card.vire.corridors).toContain("wCOP (CO)");
    expect(card.services.some((s) => s.name === "docs" && s.endpoint.endsWith("/docs"))).toBe(true);
    expect(card.services.some((s) => s.name === "proof" && s.endpoint.endsWith("/api/proof"))).toBe(true);

    const fb = buildGiveFeedbackCall({
      agentId: 42n,
      score: 95,
      endpoint: "https://vire.example.com",
      corridorTag: "cNGN",
    });
    expect(fb.to).toBe(CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY);
    expect(fb.args[3]).toBe("settlement");
    expect(fb.data.startsWith("0x")).toBe(true);
  });

  it("parses x402 base64 payment-response header cleanly", () => {
    const encoded = Buffer.from(
      JSON.stringify({ transaction: "0xabc123", network: "eip155:42220", payer: "0x1111" }),
      "utf8"
    ).toString("base64");
    const parsed = parseX402PaymentResponseHeader(encoded);
    expect(parsed.txHash).toBe("0xabc123");
    expect(parsed.network).toBe("eip155:42220");
  });

  it("selects configured USDT (not default USDC) when usebuy.ai offers [USDC, USDT]", async () => {
    const paymentRequiredV2 = {
      x402Version: 2,
      error: "payment_required",
      resource: {
        url: "https://gateway.usebuy.ai/cencori/v1/chat/completions",
        description: "Chat completion, maximo-atlas-1.3",
        mimeType: "application/json",
      },
      accepts: [
        {
          scheme: "exact",
          network: "eip155:42220",
          amount: "10000",
          asset: CELO_TOKENS.USDC.address,
          payTo: "0x20faAca5F980E29639A0FCC6dcA6988E18ed333B",
          maxTimeoutSeconds: 60,
          extra: { name: "USDC", version: "2" },
        },
        {
          scheme: "exact",
          network: "eip155:42220",
          amount: "10000",
          asset: CELO_TOKENS.USDT.address,
          payTo: "0x20faAca5F980E29639A0FCC6dcA6988E18ed333B",
          maxTimeoutSeconds: 60,
          extra: { name: "Tether USD", version: "1" },
        },
      ],
    };

    let selectedAsset: string | null = null;
    let callCount = 0;
    const mockFetch: typeof fetch = vi.fn(async (input) => {
      callCount += 1;
      const req = input instanceof Request ? input : new Request(String(input));
      if (callCount === 1) {
        return new Response(JSON.stringify({ error: "payment_required" }), {
          status: 402,
          headers: {
            "Content-Type": "application/json",
            "payment-required": Buffer.from(JSON.stringify(paymentRequiredV2), "utf8").toString("base64"),
          },
        });
      }
      const sigHeader = req.headers.get("payment-signature") ?? req.headers.get("PAYMENT-SIGNATURE");
      expect(sigHeader).toBeTruthy();
      const decoded = JSON.parse(Buffer.from(sigHeader!, "base64").toString("utf8")) as {
        accepted?: { asset?: string };
      };
      selectedAsset = decoded.accepted?.asset ?? null;
      return new Response(
        JSON.stringify({
          model: "maximo-atlas-1.3",
          choices: [{ message: { content: '{"verdict":"pass","score":92,"confidence":0.95,"reason":"ok","evidenceSummary":"ok"}' } }],
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "payment-response": Buffer.from(
              JSON.stringify({ transaction: "0x9999", network: "eip155:42220" }),
              "utf8"
            ).toString("base64"),
          },
        }
      );
    });

    const buyClient = new CeloBuyClient({
      agentPrivateKey: "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      paymentToken: "USDT",
      maxAmountUsd: "0.05",
      fetchImpl: mockFetch,
    });

    const res = await buyClient.callCencoriInference({
      messages: [{ role: "user", content: "verify test" }],
      maxTokens: 256,
    });

    expect(callCount).toBe(2);
    expect(selectedAsset?.toLowerCase()).toBe(CELO_TOKENS.USDT.address.toLowerCase());
    expect(res.receipt.paymentTxHash).toBe("0x9999");
  });

  it("builds valid wallet-free Self Agent ID challenge & QR payload without leaking private key", async () => {
    const testPk = "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" as const;
    const account = privateKeyToAccount(testPk);
    const key = computeSelfAgentKey(account.address);
    expect(key).toHaveLength(66);
    expect(key.endsWith(account.address.slice(2).toLowerCase())).toBe(true);

    const challenge = computeSelfRegistrationChallenge(account.address, 0n);
    expect(challenge).toMatch(/^0x[0-9a-f]{64}$/);

    const reg = await buildSelfRegistrationLink({
      account,
      nonce: 0n,
      now: new Date("2026-11-29T08:00:00.000Z"),
    });
    expect(reg.url.startsWith(`${SELF_AGENT_CONFIG.appUrl}/cli/register?payload=`)).toBe(true);
    expect(reg.url).not.toContain(testPk.slice(2));

    const b64 = reg.url.split("payload=")[1]!;
    const decoded = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as {
      mode: string;
      chainId: number;
      registryAddress: string;
      userDefinedData: string;
    };
    expect(decoded.mode).toBe("wallet-free");
    expect(decoded.chainId).toBe(42220);
    expect(decoded.registryAddress).toBe(CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY);
    // W(1) + configIndex(1) + agentAddr(40) + zeroGuardian(40) + r(64) + s(64) + v(2) = 212 chars
    expect(decoded.userDefinedData).toHaveLength(212);
    expect(decoded.userDefinedData.startsWith("W1")).toBe(true);

    const card = buildAgentCardManifest({
      appUrl: "https://usevire.xyz",
      agentId: 10116n,
      selfAgentId: 240n,
    });
    expect(card.supportedTrust).toContain("self-agent-id");
    expect(card.registrations).toHaveLength(2);
    expect(card.registrations?.[1]).toEqual({
      agentId: 240,
      agentRegistry: `eip155:42220:${CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY}`,
    });
  });

  it("matches @celo/attribution-tags byte-for-byte and bypasses ERC-8021 suffix on wBRL transfer()", async () => {
    expect(buildAttributionDataSuffix(DEFAULT_ATTRIBUTION_CODE)).toBe(
      toDataSuffix(DEFAULT_ATTRIBUTION_CODE)
    );

    const taggedSent: Array<{ to: string; data: string }> = [];
    const untaggedSent: Array<{ to: string; data: string }> = [];

    const taggedWallet = {
      __vireAttributedCode: DEFAULT_ATTRIBUTION_CODE,
      account: { address: "0x2222222222222222222222222222222222222222" },
      chain: { id: 42220 },
      sendTransaction: vi.fn(async (req: { to: string; data: string }) => {
        taggedSent.push({ to: req.to, data: req.data });
        return "0x" + "1".repeat(64);
      }),
    } as never;

    const untaggedWallet = {
      account: { address: "0x2222222222222222222222222222222222222222" },
      chain: { id: 42220 },
      sendTransaction: vi.fn(async (req: { to: string; data: string }) => {
        untaggedSent.push({ to: req.to, data: req.data });
        return "0x" + "2".repeat(64);
      }),
    } as never;

    const publicClient = {
      waitForTransactionReceipt: vi.fn(async () => ({ status: "success" })),
    } as never;

    // 1. wBRL MUST use untaggedWallet with clean 68-byte ERC-20 transfer calldata (no ERC-8021 suffix)
    const wbrlRes = await sendTaggedErc20Transfer({
      walletClient: taggedWallet,
      untaggedWalletClient: untaggedWallet,
      publicClient,
      tokenAddress: CELO_TOKENS.wBRL.address,
      recipient: "0x3333333333333333333333333333333333333333",
      amountAtomic: 10n ** 18n,
    });
    expect(wbrlRes.tagApplied).toBe(false);
    expect(untaggedSent).toHaveLength(1);
    expect(taggedSent).toHaveLength(0);
    // 0x + 4-byte selector (8) + 32-byte addr (64) + 32-byte amount (64) = 138 chars
    expect(untaggedSent[0]?.data).toHaveLength(138);

    // 2. wBRL without untaggedWalletClient must fail loudly rather than reverting onchain
    await expect(
      sendTaggedErc20Transfer({
        walletClient: taggedWallet,
        publicClient,
        tokenAddress: CELO_TOKENS.wBRL.address,
        recipient: "0x3333333333333333333333333333333333333333",
        amountAtomic: 10n ** 18n,
      })
    ).rejects.toThrow(/rejects ERC-8021 calldata suffix/i);

    // 3. cNGN MUST still route through taggedWallet with tagApplied=true
    const cngnRes = await sendTaggedErc20Transfer({
      walletClient: taggedWallet,
      untaggedWalletClient: untaggedWallet,
      publicClient,
      tokenAddress: CELO_TOKENS.cNGN.address,
      recipient: "0x3333333333333333333333333333333333333333",
      amountAtomic: 1_000_000_000n,
    });
    expect(cngnRes.tagApplied).toBe(true);
    expect(taggedSent).toHaveLength(1);
  });

  it("parses x402 payment-response headers across base64, raw JSON, null, and malformed inputs", () => {
    const payload = {
      transaction: "0x" + "a".repeat(64),
      payer: "0x5c53414e1f15d7668c2b9ec0a92482a64845f5f6",
      amount: "50000",
    };
    const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
    const parsedB64 = parseX402PaymentResponseHeader(b64);
    expect(parsedB64.txHash).toBe(payload.transaction);
    expect(parsedB64.payer).toBe(payload.payer);

    const parsedJson = parseX402PaymentResponseHeader(JSON.stringify(payload));
    expect(parsedJson.txHash).toBe(payload.transaction);

    expect(parseX402PaymentResponseHeader(null).txHash).toBeNull();
    expect(parseX402PaymentResponseHeader("not-valid-base64-or-json!!!").txHash).toBeNull();
  });

  it("omits self-agent-id from agent card when selfAgentId is not configured", () => {
    const card = buildAgentCardManifest({
      appUrl: "https://usevire.xyz",
      agentId: 10116n,
      selfAgentId: null,
    });
    expect(card.supportedTrust).not.toContain("self-agent-id");
    expect(card.registrations).toHaveLength(1);
    expect(card.registrations?.[0]?.agentId).toBe(10116);
  });

  it("computes deterministic Self Agent key and challenge hash independent of address casing", () => {
    const lower = "0x8ba43426d57e55c51c4fe7c4f8a68df3bf008089" as const;
    const checksum = "0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089" as const;
    expect(computeSelfAgentKey(lower)).toBe(computeSelfAgentKey(checksum));
    expect(computeSelfAgentKey(checksum)).toHaveLength(66);
    expect(computeSelfRegistrationChallenge(lower, 0n)).toBe(
      computeSelfRegistrationChallenge(checksum, 0n)
    );
    expect(computeSelfRegistrationChallenge(checksum, 0n)).not.toBe(
      computeSelfRegistrationChallenge(checksum, 1n)
    );
  });

  it("routes IDRX, wARS, wCOP, and USDT transfers through taggedWallet while isolating only wBRL", async () => {
    const taggedCalls: string[] = [];
    const untaggedCalls: string[] = [];
    const taggedWallet = {
      __vireAttributedCode: DEFAULT_ATTRIBUTION_CODE,
      account: { address: "0x2222222222222222222222222222222222222222" },
      chain: { id: 42220 },
      sendTransaction: vi.fn(async (req: { to: string }) => {
        taggedCalls.push(req.to.toLowerCase());
        return "0x" + "3".repeat(64);
      }),
    } as never;
    const untaggedWallet = {
      account: { address: "0x2222222222222222222222222222222222222222" },
      chain: { id: 42220 },
      sendTransaction: vi.fn(async (req: { to: string }) => {
        untaggedCalls.push(req.to.toLowerCase());
        return "0x" + "4".repeat(64);
      }),
    } as never;
    const publicClient = {
      waitForTransactionReceipt: vi.fn(async () => ({ status: "success" })),
    } as never;

    for (const sym of ["IDRX", "wARS", "wCOP", "USDT"] as const) {
      const res = await sendTaggedErc20Transfer({
        walletClient: taggedWallet,
        untaggedWalletClient: untaggedWallet,
        publicClient,
        tokenAddress: CELO_TOKENS[sym].address,
        recipient: "0x3333333333333333333333333333333333333333",
        amountAtomic: 1000n,
      });
      expect(res.tagApplied).toBe(true);
    }
    expect(taggedCalls).toHaveLength(4);
    expect(untaggedCalls).toHaveLength(0);
  });

  it("signs & verifies Self Agent ID HTTP requests identically to @selfxyz/agent-sdk and enforces all fail-closed checks", async () => {
    // 1. Canonical URL & empty body hash match @selfxyz/agent-sdk v0.3.1
    expect(canonicalizeSelfSigningUrl("https://usevire.xyz/api/x402/verify?requireSelf=true")).toBe(
      "/api/x402/verify?requireSelf=true"
    );
    expect(canonicalizeSelfSigningUrl("/api/x402/verify?requireSelf=true")).toBe(
      "/api/x402/verify?requireSelf=true"
    );
    expect(computeSelfBodyHash("")).toBe(
      "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
    );
    expect(computeSelfBodyHash(undefined)).toBe(computeSelfBodyHash(""));

    // 2. Privacy-preserving nullifier hash is deterministic and hides raw nullifier
    expect(computeSelfHumanNullifierHash(0n)).toBeNull();
    const rawNull = 0x210623877b54abcdef1234567890abcdef1234567890abcdef1234567890abcden;
    const h1 = computeSelfHumanNullifierHash(rawNull);
    const h2 = computeSelfHumanNullifierHash(rawNull);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^0x[0-9a-f]{64}$/);
    expect(h1?.toLowerCase()).not.toContain("210623877b54");

    const agentAccount = privateKeyToAccount(
      "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    );
    const attackerAccount = privateKeyToAccount(
      "0xabcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789"
    );
    const body = JSON.stringify({ deliverableUrl: "https://github.com/eugenennamdi/Vire" });
    const url = "/api/x402/verify?requireSelf=true";
    const nowMs = 1_796_340_000_000;

    const makeIdentity = (overrides: Partial<SelfAgentStatus> = {}): SelfAgentStatus => ({
      agentAddress: agentAccount.address,
      agentKey: computeSelfAgentKey(agentAccount.address),
      nonce: 1n,
      isVerified: true,
      isRegistered: true,
      hasHumanProof: true,
      isProofFresh: true,
      proofExpiresAt: Math.floor(nowMs / 1000) + 86400 * 300,
      proofExpiresAtIso: new Date(nowMs + 86400_000 * 300).toISOString(),
      providerAddress: "0x1111111111111111111111111111111111111111",
      providerMatchesSelf: true,
      humanNullifierHash: h1,
      agentCountForHuman: 1,
      olderThan: 18,
      reauthUrl: null,
      agentId: 239n,
      ...overrides,
    });

    const headers = await signSelfAgentRequest({
      account: agentAccount,
      method: "POST",
      url: `https://usevire.xyz${url}`,
      body,
      timestamp: String(nowMs),
    });

    // Happy path (including absolute URL -> relative URL canonical match)
    const seen = new Set<string>();
    const checkReplay = async (sigHash: string) => {
      if (seen.has(sigHash)) return true;
      seen.add(sigHash);
      return false;
    };

    const okRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 2_000,
      minAge: 18,
      maxAgentsPerHuman: 1,
      checkReplay,
      getIdentity: async () => makeIdentity(),
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.status).toBe(200);
    expect(okRes.code).toBe("VERIFIED");
    expect(okRes.identity?.agentId).toBe(239n);

    // Replay MUST fail
    const replayRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 3_000,
      checkReplay,
      getIdentity: async () => makeIdentity(),
    });
    expect(replayRes.ok).toBe(false);
    expect(replayRes.status).toBe(401);
    expect(replayRes.code).toBe("REPLAYED_SIGNATURE");

    // Tampered body MUST fail (recovered signer won't match declared address)
    const tamperedBodyRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: JSON.stringify({ deliverableUrl: "https://evil.example/tampered" }),
      nowMs: nowMs + 2_000,
      getIdentity: async () => makeIdentity(),
    });
    expect(tamperedBodyRes.ok).toBe(false);
    expect(tamperedBodyRes.status).toBe(401);

    // Spoofed x-self-agent-address header signed by attacker MUST fail
    const attackerHeaders = await signSelfAgentRequest({
      account: attackerAccount,
      method: "POST",
      url,
      body,
      timestamp: String(nowMs),
    });
    const spoofedRes = await verifySelfAgentRequest({
      headers: {
        ...attackerHeaders,
        [SELF_AGENT_HEADERS.ADDRESS]: agentAccount.address,
      },
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 1_000,
      getIdentity: async () => makeIdentity(),
    });
    expect(spoofedRes.ok).toBe(false);
    expect(spoofedRes.code).toBe("SIGNER_MISMATCH");

    // Expired timestamp (>5m) MUST fail
    const staleRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 6 * 60_000,
      getIdentity: async () => makeIdentity(),
    });
    expect(staleRes.ok).toBe(false);
    expect(staleRes.code).toBe("TIMESTAMP_EXPIRED");

    // Missing headers MUST fail
    const missingRes = await verifySelfAgentRequest({
      headers: {},
      method: "POST",
      url,
      rawBody: body,
      nowMs,
      getIdentity: async () => makeIdentity(),
    });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.code).toBe("MISSING_SELF_HEADERS");

    // Expired on-chain proof (even when isRegistered=true!) MUST fail with PROOF_EXPIRED + reauthUrl
    const expiredProofRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 1_000,
      getIdentity: async () =>
        makeIdentity({
          isVerified: false,
          isRegistered: true,
          isProofFresh: false,
          reauthUrl: "https://agent-api.self.xyz/api/agent/refresh?agentId=239",
        }),
    });
    expect(expiredProofRes.ok).toBe(false);
    expect(expiredProofRes.status).toBe(403);
    expect(expiredProofRes.code).toBe("PROOF_EXPIRED");
    expect(expiredProofRes.reauthUrl).toContain("agentId=239");

    // Wrong proof provider MUST fail
    const badProviderRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 1_000,
      getIdentity: async () => makeIdentity({ isVerified: false, providerMatchesSelf: false }),
    });
    expect(badProviderRes.ok).toBe(false);
    expect(badProviderRes.code).toBe("INVALID_PROOF_PROVIDER");

    // Age requirement 21+ when credential is 18+ MUST fail
    const underageRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 1_000,
      minAge: 21,
      getIdentity: async () => makeIdentity({ olderThan: 18 }),
    });
    expect(underageRes.ok).toBe(false);
    expect(underageRes.code).toBe("AGE_REQUIREMENT_NOT_MET");

    // Sybil limit exceeded MUST fail
    const sybilRes = await verifySelfAgentRequest({
      headers,
      method: "POST",
      url,
      rawBody: body,
      nowMs: nowMs + 1_000,
      maxAgentsPerHuman: 1,
      getIdentity: async () => makeIdentity({ agentCountForHuman: 2 }),
    });
    expect(sybilRes.ok).toBe(false);
    expect(sybilRes.code).toBe("SYBIL_LIMIT_EXCEEDED");
  });

  it("achieves exact signing & verification parity with official @selfxyz/agent-sdk SelfAgent", async () => {
    const testPrivKey = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
    const sdkAgent = new SelfAgent({ privateKey: testPrivKey, network: "mainnet" });
    const url = "https://usevire.xyz/api/x402/verify/human";
    const body = JSON.stringify({
      deliverableUrl: "https://github.com/eugenennamdi/Vire",
      deliverableType: "qa_bug",
      criteria: "Valid technical submission",
      corridor: "cNGN",
      rewardLocalHuman: "3000",
    });

    const sdkHeaders = await sdkAgent.signRequest("POST", url, body);
    const ts = sdkHeaders["x-self-agent-timestamp"]!;

    // Byte-for-byte digest parity with @selfxyz/agent-sdk computeSigningMessage
    expect(computeSelfSigningMessage(ts, "POST", "/api/x402/verify/human", body)).toBe(
      sdkComputeSigningMessage(ts, "POST", url, body)
    );

    const seen = new Set<string>();
    const verifyRes = await verifySelfAgentRequest({
      headers: sdkHeaders,
      method: "POST",
      url: "/api/x402/verify/human",
      rawBody: body,
      minAge: 18,
      maxAgentsPerHuman: 3,
      checkReplay: async (hash) => {
        if (seen.has(hash)) return true;
        seen.add(hash);
        return false;
      },
      getIdentity: async (addr) => ({
        agentAddress: addr,
        agentKey: computeSelfAgentKey(addr),
        nonce: 1n,
        isVerified: true,
        isRegistered: true,
        hasHumanProof: true,
        isProofFresh: true,
        proofExpiresAt: Math.floor(Date.now() / 1000) + 86400 * 365,
        proofExpiresAtIso: new Date(Date.now() + 86400_000 * 365).toISOString(),
        providerAddress: "0x1111111111111111111111111111111111111111",
        providerMatchesSelf: true,
        humanNullifierHash: computeSelfHumanNullifierHash(0x9876543210n),
        agentCountForHuman: 1,
        olderThan: 18,
        reauthUrl: null,
        agentId: 239n,
      }),
    });

    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.identity?.agentAddress.toLowerCase()).toBe(sdkAgent.address.toLowerCase());

    // Tampered body against the exact SDK signature MUST fail signature recovery / address check
    const tampered = await verifySelfAgentRequest({
      headers: sdkHeaders,
      method: "POST",
      url: "/api/x402/verify/human",
      rawBody: body.replace("3000", "9999"),
      getIdentity: async () => {
        throw new Error("should not reach registry on tampered body");
      },
    });
    expect(tampered.ok).toBe(false);
    expect(tampered.status).toBe(401);
    expect(tampered.code).toBe("SIGNER_MISMATCH");

    // Replaying the exact SDK headers MUST be rejected
    const replay = await verifySelfAgentRequest({
      headers: sdkHeaders,
      method: "POST",
      url: "/api/x402/verify/human",
      rawBody: body,
      checkReplay: async (hash) => seen.has(hash),
      getIdentity: async () => {
        throw new Error("should not reach registry on replayed signature");
      },
    });
    expect(replay.ok).toBe(false);
    expect(replay.status).toBe(401);
    expect(replay.code).toBe("REPLAYED_SIGNATURE");
  });
});
