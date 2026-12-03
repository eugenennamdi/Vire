import { CELO_CONTRACTS, CELO_MAINNET_CHAIN_ID } from "@vire/shared";
import {
  encodePacked,
  getAddress,
  isAddress,
  keccak256,
  parseSignature,
  recoverMessageAddress,
  stringToHex,
  zeroAddress,
  type Address,
  type Chain,
  type Hex,
  type LocalAccount,
  type PublicClient,
  type Transport,
} from "viem";

/**
 * Self Agent ID (Celo Mainnet) — wallet-free human-proof registration bound directly
 * to Vire's Settlement Agent EOA, plus on-chain proof-freshness / nullifier / credential
 * verification and @selfxyz/agent-sdk v0.3 compatible HTTP request signing & verification.
 */
export const SELF_AGENT_CONFIG = {
  registry: CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY,
  chainId: CELO_MAINNET_CHAIN_ID,
  appUrl: "https://agent-api.self.xyz",
  appName: "Self Agent ID",
  scope: "self-agent-id",
  disclosures: {
    minimumAge: 18,
    ofac: false,
    nationality: false,
    name: false,
    date_of_birth: false,
    gender: false,
    issuing_state: false,
  },
  configIndex: 1, // minimumAge 18, no OFAC / PII disclosed
  defaultLinkMinutes: 30,
  defaultMaxAgeMs: 5 * 60 * 1000,
} as const;

/** Standard HTTP headers defined by @selfxyz/agent-sdk. */
export const SELF_AGENT_HEADERS = {
  ADDRESS: "x-self-agent-address",
  SIGNATURE: "x-self-agent-signature",
  TIMESTAMP: "x-self-agent-timestamp",
  KEYTYPE: "x-self-agent-keytype",
  KEY: "x-self-agent-key",
} as const;

export const SELF_AGENT_ID_ABI = [
  {
    type: "function",
    name: "agentNonces",
    stateMutability: "view",
    inputs: [{ name: "agent", type: "address" }],
    outputs: [{ name: "nonce", type: "uint256" }],
  },
  {
    type: "function",
    name: "isVerifiedAgent",
    stateMutability: "view",
    inputs: [{ name: "agentPubKey", type: "bytes32" }],
    outputs: [{ name: "verified", type: "bool" }],
  },
  {
    type: "function",
    name: "getAgentId",
    stateMutability: "view",
    inputs: [{ name: "agentPubKey", type: "bytes32" }],
    outputs: [{ name: "agentId", type: "uint256" }],
  },
  {
    type: "function",
    name: "hasHumanProof",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [{ name: "hasProof", type: "bool" }],
  },
  {
    type: "function",
    name: "isProofFresh",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [{ name: "fresh", type: "bool" }],
  },
  {
    type: "function",
    name: "proofExpiresAt",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [{ name: "expiresAt", type: "uint256" }],
  },
  {
    type: "function",
    name: "getProofProvider",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [{ name: "provider", type: "address" }],
  },
  {
    type: "function",
    name: "selfProofProvider",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "provider", type: "address" }],
  },
  {
    type: "function",
    name: "getHumanNullifier",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [{ name: "nullifier", type: "uint256" }],
  },
  {
    type: "function",
    name: "getAgentCountForHuman",
    stateMutability: "view",
    inputs: [{ name: "nullifier", type: "uint256" }],
    outputs: [{ name: "count", type: "uint256" }],
  },
  {
    type: "function",
    name: "sameHuman",
    stateMutability: "view",
    inputs: [
      { name: "agentIdA", type: "uint256" },
      { name: "agentIdB", type: "uint256" },
    ],
    outputs: [{ name: "same", type: "bool" }],
  },
  {
    type: "function",
    name: "getAgentCredentials",
    stateMutability: "view",
    inputs: [{ name: "agentId", type: "uint256" }],
    outputs: [
      {
        name: "credentials",
        type: "tuple",
        components: [
          { name: "issuingState", type: "string" },
          { name: "name", type: "string[]" },
          { name: "idNumber", type: "string" },
          { name: "nationality", type: "string" },
          { name: "dateOfBirth", type: "string" },
          { name: "gender", type: "string" },
          { name: "expiryDate", type: "string" },
          { name: "olderThan", type: "uint256" },
          { name: "ofac", type: "bool[3]" },
        ],
      },
    ],
  },
] as const;

/** Self Agent ID Registry keys an EVM agent by its address left-padded to 32 bytes. */
export function computeSelfAgentKey(agentAddress: Address): Hex {
  const checksummed = getAddress(agentAddress);
  return `0x${checksummed.slice(2).toLowerCase().padStart(64, "0")}` as Hex;
}

/**
 * Derive a deterministic, app-scoped hash from a Self human nullifier so Vire can enforce
 * 1-human-per-campaign across wallets/agents without ever persisting or exposing raw cross-app nullifiers.
 */
export function computeSelfHumanNullifierHash(nullifier: bigint): Hex | null {
  if (nullifier <= 0n) return null;
  const padded = nullifier.toString(16).padStart(64, "0");
  return keccak256(stringToHex(`vire:self-human-v1:${padded}`));
}

/** Build the Self Agent ID proof-refresh URL when an agent's proof has lapsed. */
export function buildSelfReauthUrl(agentId: bigint): string {
  return `${SELF_AGENT_CONFIG.appUrl}/api/agent/refresh?agentId=${agentId.toString()}&chainId=${SELF_AGENT_CONFIG.chainId}&registry=${SELF_AGENT_CONFIG.registry}`;
}

/** Deterministic challenge hash signed by the agent key to authorize wallet-free registration. */
export function computeSelfRegistrationChallenge(
  agentAddress: Address,
  nonce: bigint,
  registry: Address = SELF_AGENT_CONFIG.registry,
  chainId: number = SELF_AGENT_CONFIG.chainId
): Hex {
  return keccak256(
    encodePacked(
      ["string", "address", "uint256", "address", "uint256"],
      ["self-agent-id:register:", getAddress(agentAddress), BigInt(chainId), getAddress(registry), nonce]
    )
  );
}

/** Build the Self mobile-app QR registration link for an existing agent EOA (contains signature only, never the key). */
export async function buildSelfRegistrationLink(params: {
  account: LocalAccount;
  nonce: bigint;
  now?: Date;
  linkMinutes?: number;
}): Promise<{ url: string; expiresAt: string; agentKey: Hex; agentAddress: Address }> {
  const now = params.now ?? new Date();
  const linkMinutes = params.linkMinutes ?? SELF_AGENT_CONFIG.defaultLinkMinutes;
  const agentAddress = getAddress(params.account.address);
  const hash = computeSelfRegistrationChallenge(agentAddress, params.nonce);
  const rawSig = await params.account.signMessage({ message: { raw: hash } });
  const sig = parseSignature(rawSig);
  const v = sig.v !== undefined ? Number(sig.v) : 27 + (sig.yParity ?? 0);
  const strip0x = (h: Hex) => h.slice(2).toLowerCase();

  // Mode "W" (wallet-free) + configIndex + 20-byte agent addr + 20-byte zero guardian + 65-byte ECDSA sig
  const userDefinedData =
    "W" +
    SELF_AGENT_CONFIG.configIndex +
    strip0x(agentAddress) +
    "0".repeat(40) +
    strip0x(sig.r).padStart(64, "0") +
    strip0x(sig.s).padStart(64, "0") +
    v.toString(16).padStart(2, "0");

  const expiresMs = now.getTime() + linkMinutes * 60_000;
  const payload = {
    version: 1,
    operation: "register",
    mode: "wallet-free",
    chainId: SELF_AGENT_CONFIG.chainId,
    registryAddress: SELF_AGENT_CONFIG.registry,
    endpointType: "celo",
    appName: SELF_AGENT_CONFIG.appName,
    scope: SELF_AGENT_CONFIG.scope,
    humanIdentifier: agentAddress,
    disclosures: SELF_AGENT_CONFIG.disclosures,
    userDefinedData,
    expiresAt: expiresMs,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return {
    url: `${SELF_AGENT_CONFIG.appUrl}/cli/register?payload=${encoded}`,
    expiresAt: new Date(expiresMs).toISOString(),
    agentKey: computeSelfAgentKey(agentAddress),
    agentAddress,
  };
}

export interface SelfAgentStatus {
  agentAddress: Address;
  agentKey: Hex;
  nonce: bigint;
  /** True ONLY when registered, hasHumanProof, isProofFresh, AND provider === selfProofProvider. */
  isVerified: boolean;
  /** Raw SelfAgentRegistry.isVerifiedAgent() (remains true after expiry; always check isProofFresh). */
  isRegistered: boolean;
  hasHumanProof: boolean;
  isProofFresh: boolean;
  proofExpiresAt: number | null;
  proofExpiresAtIso: string | null;
  providerAddress: Address | null;
  providerMatchesSelf: boolean;
  /** Privacy-preserving keccak256 hash derived from the ZK human nullifier (never raw cross-app nullifier). */
  humanNullifierHash: Hex | null;
  agentCountForHuman: number;
  /** ZK-attested minimum age threshold (e.g. 18 or 21), or null if unavailable. Zero PII is stored. */
  olderThan: number | null;
  reauthUrl: string | null;
  agentId: bigint;
}

/**
 * Read complete Self Agent ID verification status directly from Celo Mainnet,
 * always enforcing proof freshness (`isProofFresh`) and Self Protocol provider provenance.
 */
export async function getSelfAgentIdentity(params: {
  publicClient: PublicClient<Transport, Chain>;
  agentAddress: Address;
}): Promise<SelfAgentStatus> {
  const agentAddress = getAddress(params.agentAddress);
  const agentKey = computeSelfAgentKey(agentAddress);
  const registry = SELF_AGENT_CONFIG.registry;

  const [nonce, isRegisteredRaw, agentId] = await Promise.all([
    params.publicClient.readContract({
      address: registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "agentNonces",
      args: [agentAddress],
    }),
    params.publicClient.readContract({
      address: registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "isVerifiedAgent",
      args: [agentKey],
    }),
    params.publicClient.readContract({
      address: registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "getAgentId",
      args: [agentKey],
    }),
  ]);

  if (agentId === 0n) {
    return {
      agentAddress,
      agentKey,
      nonce,
      isVerified: false,
      isRegistered: false,
      hasHumanProof: false,
      isProofFresh: false,
      proofExpiresAt: null,
      proofExpiresAtIso: null,
      providerAddress: null,
      providerMatchesSelf: false,
      humanNullifierHash: null,
      agentCountForHuman: 0,
      olderThan: null,
      reauthUrl: null,
      agentId: 0n,
    };
  }

  const [hasProof, isFresh, expiresAtSecs, providerAddr, selfProviderAddr, rawNullifier, credentials] =
    await Promise.all([
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "hasHumanProof",
        args: [agentId],
      }),
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "isProofFresh",
        args: [agentId],
      }),
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "proofExpiresAt",
        args: [agentId],
      }),
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "getProofProvider",
        args: [agentId],
      }),
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "selfProofProvider",
      }),
      params.publicClient.readContract({
        address: registry,
        abi: SELF_AGENT_ID_ABI,
        functionName: "getHumanNullifier",
        args: [agentId],
      }),
      params.publicClient
        .readContract({
          address: registry,
          abi: SELF_AGENT_ID_ABI,
          functionName: "getAgentCredentials",
          args: [agentId],
        })
        .catch(() => null),
    ]);

  const agentCount =
    rawNullifier > 0n
      ? await params.publicClient
          .readContract({
            address: registry,
            abi: SELF_AGENT_ID_ABI,
            functionName: "getAgentCountForHuman",
            args: [rawNullifier],
          })
          .catch(() => 0n)
      : 0n;

  const providerMatchesSelf =
    providerAddr.toLowerCase() !== zeroAddress &&
    providerAddr.toLowerCase() === selfProviderAddr.toLowerCase();
  const isRegistered = Boolean(isRegisteredRaw);
  const isVerified = Boolean(isRegistered && hasProof && isFresh && providerMatchesSelf);
  const proofExpiresAt = expiresAtSecs > 0n ? Number(expiresAtSecs) : null;
  const proofExpiresAtIso = proofExpiresAt ? new Date(proofExpiresAt * 1000).toISOString() : null;
  const olderThan =
    credentials && typeof credentials.olderThan === "bigint" ? Number(credentials.olderThan) : null;

  return {
    agentAddress,
    agentKey,
    nonce,
    isVerified,
    isRegistered,
    hasHumanProof: Boolean(hasProof),
    isProofFresh: Boolean(isFresh),
    proofExpiresAt,
    proofExpiresAtIso,
    providerAddress: providerAddr.toLowerCase() === zeroAddress ? null : getAddress(providerAddr),
    providerMatchesSelf,
    humanNullifierHash: computeSelfHumanNullifierHash(rawNullifier),
    agentCountForHuman: Number(agentCount),
    olderThan,
    reauthUrl: !isFresh ? buildSelfReauthUrl(agentId) : null,
    agentId,
  };
}

/**
 * Canonicalize request URL identically to `@selfxyz/agent-sdk` `canonicalizeSigningUrl`:
 * absolute URL -> pathname + search; relative path/query preserved.
 */
export function canonicalizeSelfSigningUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      const parsed = new URL(url);
      return (parsed.pathname || "/") + parsed.search;
    } catch {
      return url;
    }
  }
  if (url.startsWith("?")) return `/${url}`;
  if (url.startsWith("/")) return url;
  try {
    const parsed = new URL(url, "http://self.local");
    return (parsed.pathname || "/") + parsed.search;
  } catch {
    return url;
  }
}

/** Keccak256 digest of raw UTF-8 request body (empty string when absent), matching @selfxyz/agent-sdk. */
export function computeSelfBodyHash(body?: string | null): Hex {
  return keccak256(stringToHex(body ?? ""));
}

/**
 * Compute the exact cross-language signing digest defined by `@selfxyz/agent-sdk`:
 * `keccak256(timestamp + METHOD + canonicalUrl + keccak256(body))`.
 */
export function computeSelfSigningMessage(
  timestamp: string,
  method: string,
  url: string,
  body?: string | null
): Hex {
  const canonicalUrl = canonicalizeSelfSigningUrl(url);
  const bodyHash = computeSelfBodyHash(body);
  return keccak256(stringToHex(timestamp + method.toUpperCase() + canonicalUrl + bodyHash));
}

/** Unique replay-guard digest bound to both signature and canonical message digest. */
export function computeSelfReplayHash(signature: string, messageHash: Hex): Hex {
  return keccak256(stringToHex(`${signature.trim().toLowerCase()}:${messageHash.toLowerCase()}`));
}

export interface SelfSignedRequestHeaders {
  "x-self-agent-address": Address;
  "x-self-agent-signature": Hex;
  "x-self-agent-timestamp": string;
}

/**
 * Sign an outgoing HTTP request identically to `@selfxyz/agent-sdk` `SelfAgent.signRequest()`.
 * Signs raw 32-byte digest (`{ raw: messageHash }`) using EIP-191 personal_sign.
 */
export async function signSelfAgentRequest(params: {
  account: LocalAccount;
  method: string;
  url: string;
  body?: string | null;
  timestamp?: string;
}): Promise<SelfSignedRequestHeaders> {
  const timestamp = params.timestamp ?? Date.now().toString();
  const message = computeSelfSigningMessage(timestamp, params.method, params.url, params.body);
  const signature = await params.account.signMessage({ message: { raw: message } });
  return {
    [SELF_AGENT_HEADERS.ADDRESS]: getAddress(params.account.address),
    [SELF_AGENT_HEADERS.SIGNATURE]: signature,
    [SELF_AGENT_HEADERS.TIMESTAMP]: timestamp,
  };
}

export type SelfVerificationErrorCode =
  | "MISSING_SELF_HEADERS"
  | "UNSUPPORTED_KEYTYPE"
  | "TIMESTAMP_EXPIRED"
  | "INVALID_SIGNATURE"
  | "SIGNER_MISMATCH"
  | "REPLAYED_SIGNATURE"
  | "NOT_VERIFIED_AGENT"
  | "PROOF_EXPIRED"
  | "INVALID_PROOF_PROVIDER"
  | "SYBIL_LIMIT_EXCEEDED"
  | "AGE_REQUIREMENT_NOT_MET"
  | "REGISTRY_UNAVAILABLE";

export interface SelfRequestVerificationResult {
  ok: boolean;
  status: 200 | 400 | 401 | 403 | 503;
  code: "VERIFIED" | SelfVerificationErrorCode;
  reason: string;
  replayHash?: Hex;
  reauthUrl?: string | null;
  identity?: SelfAgentStatus;
}

function readHeaderCaseInsensitive(
  headers: Headers | Record<string, string | null | undefined>,
  name: string
): string | null {
  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    return headers.get(name)?.trim() || null;
  }
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && typeof v === "string" && v.trim()) {
      return v.trim();
    }
  }
  return null;
}

/**
 * Service-side verifier for signed Self Agent ID HTTP requests (`x-self-agent-*`).
 * Recovers the signer strictly from the EIP-191 signature (never trusting the address header),
 * enforces timestamp freshness, optional replay guard, live Celo Mainnet registry registration,
 * proof freshness (`isProofFresh`), Self provider match, optional Sybil limit, and minAge.
 */
export async function verifySelfAgentRequest(params: {
  headers: Headers | Record<string, string | null | undefined>;
  method: string;
  url: string;
  rawBody?: string | null;
  publicClient?: PublicClient<Transport, Chain>;
  /** Optional identity lookup override (for tests or shared server caching). */
  getIdentity?: (agentAddress: Address) => Promise<SelfAgentStatus>;
  /** Optional replay checker returning true if this signature was ALREADY used (must fail closed). */
  checkReplay?: (replayHash: Hex, expiresAtMs: number) => Promise<boolean>;
  nowMs?: number;
  maxAgeMs?: number;
  minAge?: number;
  maxAgentsPerHuman?: number;
  requireSelfProvider?: boolean;
}): Promise<SelfRequestVerificationResult> {
  const signature = readHeaderCaseInsensitive(params.headers, SELF_AGENT_HEADERS.SIGNATURE);
  const timestamp = readHeaderCaseInsensitive(params.headers, SELF_AGENT_HEADERS.TIMESTAMP);
  const declaredAddress = readHeaderCaseInsensitive(params.headers, SELF_AGENT_HEADERS.ADDRESS);
  const keytype = readHeaderCaseInsensitive(params.headers, SELF_AGENT_HEADERS.KEYTYPE)?.toLowerCase();

  if (!signature || !timestamp) {
    return {
      ok: false,
      status: 401,
      code: "MISSING_SELF_HEADERS",
      reason:
        "Signed Self Agent ID headers (x-self-agent-signature and x-self-agent-timestamp) are required.",
    };
  }

  if (keytype && keytype !== "secp256k1") {
    return {
      ok: false,
      status: 400,
      code: "UNSUPPORTED_KEYTYPE",
      reason: `Unsupported Self agent keytype "${keytype}". Sign requests with an EVM secp256k1 Self Agent key.`,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const maxAgeMs = params.maxAgeMs ?? SELF_AGENT_CONFIG.defaultMaxAgeMs;
  if (!/^\d{10,16}$/.test(timestamp)) {
    return {
      ok: false,
      status: 401,
      code: "TIMESTAMP_EXPIRED",
      reason: "Invalid x-self-agent-timestamp header (expected Unix milliseconds).",
    };
  }
  const ts = Number(timestamp);
  if (!Number.isSafeInteger(ts) || Math.abs(nowMs - ts) > maxAgeMs) {
    return {
      ok: false,
      status: 401,
      code: "TIMESTAMP_EXPIRED",
      reason: `Self request timestamp expired (must be within ${Math.round(maxAgeMs / 60_000)} minutes of server time).`,
    };
  }

  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      reason: "Malformed x-self-agent-signature header.",
    };
  }

  const messageHash = computeSelfSigningMessage(timestamp, params.method, params.url, params.rawBody);
  let signerAddress: Address;
  try {
    signerAddress = getAddress(
      await recoverMessageAddress({
        message: { raw: messageHash },
        signature: signature as Hex,
      })
    );
  } catch {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      reason: "Could not recover valid signer from x-self-agent-signature.",
    };
  }

  if (declaredAddress) {
    if (!isAddress(declaredAddress) || getAddress(declaredAddress).toLowerCase() !== signerAddress.toLowerCase()) {
      return {
        ok: false,
        status: 401,
        code: "SIGNER_MISMATCH",
        reason: "x-self-agent-address header does not match cryptographic signer.",
      };
    }
  }

  const replayHash = computeSelfReplayHash(signature, messageHash);
  if (params.checkReplay) {
    const alreadyUsed = await params.checkReplay(replayHash, ts + maxAgeMs * 2);
    if (alreadyUsed) {
      return {
        ok: false,
        status: 401,
        code: "REPLAYED_SIGNATURE",
        reason: "Self request signature has already been used. Sign a fresh request.",
        replayHash,
      };
    }
  }

  let identity: SelfAgentStatus;
  try {
    if (params.getIdentity) {
      identity = await params.getIdentity(signerAddress);
    } else if (params.publicClient) {
      identity = await getSelfAgentIdentity({
        publicClient: params.publicClient,
        agentAddress: signerAddress,
      });
    } else {
      throw new Error("publicClient or getIdentity is required");
    }
  } catch {
    return {
      ok: false,
      status: 503,
      code: "REGISTRY_UNAVAILABLE",
      reason: "Unable to verify Self Agent ID against Celo Mainnet registry right now.",
      replayHash,
    };
  }

  if (!identity.isRegistered || identity.agentId === 0n || !identity.hasHumanProof) {
    return {
      ok: false,
      status: 403,
      code: "NOT_VERIFIED_AGENT",
      reason: `Wallet ${signerAddress} is not a Self-verified human-backed agent on Celo Mainnet.`,
      replayHash,
      identity,
    };
  }

  if (!identity.isProofFresh) {
    return {
      ok: false,
      status: 403,
      code: "PROOF_EXPIRED",
      reason: `Self Agent #${identity.agentId.toString()} human proof has expired and must be refreshed.`,
      replayHash,
      reauthUrl: identity.reauthUrl,
      identity,
    };
  }

  const requireSelfProvider = params.requireSelfProvider ?? true;
  if (requireSelfProvider && !identity.providerMatchesSelf) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_PROOF_PROVIDER",
      reason: `Self Agent #${identity.agentId.toString()} was not attested by the official Self proof provider.`,
      replayHash,
      identity,
    };
  }

  const maxAgentsPerHuman = params.maxAgentsPerHuman ?? 0;
  if (maxAgentsPerHuman > 0 && identity.agentCountForHuman > maxAgentsPerHuman) {
    return {
      ok: false,
      status: 403,
      code: "SYBIL_LIMIT_EXCEEDED",
      reason: `Human holds ${identity.agentCountForHuman} agents (max allowed: ${maxAgentsPerHuman}).`,
      replayHash,
      identity,
    };
  }

  const minAge = params.minAge ?? 0;
  if (minAge > 0 && (identity.olderThan === null || identity.olderThan < minAge)) {
    return {
      ok: false,
      status: 403,
      code: "AGE_REQUIREMENT_NOT_MET",
      reason: `Self Agent #${identity.agentId.toString()} does not meet the minimum age requirement (${minAge}+).`,
      replayHash,
      identity,
    };
  }

  return {
    ok: true,
    status: 200,
    code: "VERIFIED",
    reason: `Verified Self Agent #${identity.agentId.toString()} (fresh human proof on Celo Mainnet).`,
    replayHash,
    identity,
  };
}
