import { CELO_CONTRACTS, CELO_MAINNET_CHAIN_ID } from "@vire/shared";
import {
  encodePacked,
  getAddress,
  keccak256,
  parseSignature,
  type Address,
  type Chain,
  type Hex,
  type LocalAccount,
  type PublicClient,
  type Transport,
} from "viem";

/**
 * Self Agent ID (Celo Mainnet) — wallet-free human-proof registration bound directly
 * to Vire's Settlement Agent EOA. The agent signs a registry challenge; the operator
 * scans the generated QR code in the Self mobile app, and Self's hub mints the
 * soulbound proof NFT on Celo without the agent wallet sending any transaction.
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
] as const;

/** Self Agent ID Registry keys an EVM agent by its address left-padded to 32 bytes. */
export function computeSelfAgentKey(agentAddress: Address): Hex {
  const checksummed = getAddress(agentAddress);
  return `0x${checksummed.slice(2).toLowerCase().padStart(64, "0")}` as Hex;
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
  isVerified: boolean;
  agentId: bigint;
}

/** Read current Self Agent ID verification status and agentId directly from Celo Mainnet. */
export async function getSelfAgentIdentity(params: {
  publicClient: PublicClient<Transport, Chain>;
  agentAddress: Address;
}): Promise<SelfAgentStatus> {
  const agentAddress = getAddress(params.agentAddress);
  const agentKey = computeSelfAgentKey(agentAddress);

  const [nonce, isVerified, agentId] = await Promise.all([
    params.publicClient.readContract({
      address: SELF_AGENT_CONFIG.registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "agentNonces",
      args: [agentAddress],
    }),
    params.publicClient.readContract({
      address: SELF_AGENT_CONFIG.registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "isVerifiedAgent",
      args: [agentKey],
    }),
    params.publicClient.readContract({
      address: SELF_AGENT_CONFIG.registry,
      abi: SELF_AGENT_ID_ABI,
      functionName: "getAgentId",
      args: [agentKey],
    }),
  ]);

  return { agentAddress, agentKey, nonce, isVerified, agentId };
}
