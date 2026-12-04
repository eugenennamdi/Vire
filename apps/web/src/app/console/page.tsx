"use client";

import { ArrowUpRight, Lightning, PaperPlaneTilt, Pause, Play, ShieldCheck } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import {
  buildAttributionDataSuffix,
  CELO_CONTRACTS,
  CELO_TOKENS,
  celoscanTxUrl,
  VIRE_VAULT_ABI,
} from "@vire/shared";
import { x402Client } from "@x402/core/client";
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { useState } from "react";
import { toast } from "sonner";
import { erc20Abi, keccak256, stringToHex, type Address } from "viem";
import { useAccount, useChainId, usePublicClient, useSignMessage, useSignTypedData, useSwitchChain, useWriteContract } from "wagmi";
import { celo } from "wagmi/chains";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { TokenIcon } from "@/components/ui/token-icon";
import { cn, truncateMiddle } from "@/lib/utils";

interface VaultApiResponse {
  deployed: boolean;
  address: Address | null;
  owner: Address | null;
  settlementAgent: Address | null;
  paused: boolean | null;
  usdtBalanceFormatted: string | null;
  totalCommittedBudgetFormatted: string | null;
  attributionCode: string;
  agentId?: string | null;
  selfAgentId?: string | null;
  selfStatus?: {
    verified: boolean;
    isProofFresh: boolean;
    providerMatchesSelf: boolean;
    olderThan: number | null;
    proofExpiresAtIso: string | null;
    agentId: string | null;
  } | null;
  x402PayTo?: Address | null;
  error?: string;
}

export default function ConsolePage() {
  const { address: connectedWallet } = useAccount();
  const chainId = useChainId();
  const celoPublicClient = usePublicClient({ chainId: celo.id });
  const { switchChainAsync } = useSwitchChain();
  const { signMessageAsync } = useSignMessage();
  const { signTypedDataAsync } = useSignTypedData();
  const { writeContractAsync, isPending: isVaultActionPending } = useWriteContract();

  const [x402AssetMode, setX402AssetMode] = useState<"default" | "cngn">("default");
  const [x402RequireSelf, setX402RequireSelf] = useState(false);
  const [x402UrlInput, setX402UrlInput] = useState("https://github.com/eugenennamdi/Vire");
  const [x402Status, setX402Status] = useState<number | null>(null);
  const [x402LatencyMs, setX402LatencyMs] = useState<number | null>(null);
  const [x402DecodedHeader, setX402DecodedHeader] = useState<string | null>(null);
  const [x402Body, setX402Body] = useState<string | null>(null);
  const [x402SettledTx, setX402SettledTx] = useState<string | null>(null);
  const [isTestingX402, setIsTestingX402] = useState(false);
  const [isPayingX402, setIsPayingX402] = useState(false);

  const { data: vault, refetch: refetchVault } = useQuery({
    queryKey: ["vault-console"],
    queryFn: async () => {
      const r = await fetch("/api/vault");
      return (await r.json()) as VaultApiResponse;
    },
  });

  const isVaultOwner =
    Boolean(connectedWallet && vault?.owner) &&
    connectedWallet!.toLowerCase() === vault!.owner!.toLowerCase();

  async function handleTogglePause() {
    if (!vault?.address) return;
    try {
      await writeContractAsync({
        address: vault.address,
        abi: VIRE_VAULT_ABI,
        functionName: vault.paused ? "unpause" : "pause",
        chainId: celo.id,
        dataSuffix: buildAttributionDataSuffix(),
      });
      toast.success(vault.paused ? "VireVault resumed" : "VireVault paused");
      await refetchVault();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Vault transaction cancelled");
    }
  }

  function buildX402Endpoint(): string {
    const qs = new URLSearchParams();
    if (x402AssetMode === "cngn") qs.set("asset", "cngn");
    if (x402RequireSelf) qs.set("requireSelf", "true");
    const suffix = qs.toString();
    return suffix ? `/api/x402/verify?${suffix}` : "/api/x402/verify";
  }

  async function buildSelfHeaders(endpoint: string, body: string): Promise<Record<string, string>> {
    if (!connectedWallet) return {};
    const timestamp = Date.now().toString();
    const bodyHash = keccak256(stringToHex(body));
    const messageHash = keccak256(stringToHex(`${timestamp}POST${endpoint}${bodyHash}`));
    toast.message("Sign Self Agent ID request proof in your wallet…");
    const signature = await signMessageAsync({ message: { raw: messageHash } });
    return {
      "x-self-agent-address": connectedWallet,
      "x-self-agent-signature": signature,
      "x-self-agent-timestamp": timestamp,
    };
  }

  async function handleProbeX402() {
    setIsTestingX402(true);
    setX402Status(null);
    setX402LatencyMs(null);
    setX402DecodedHeader(null);
    setX402Body(null);
    setX402SettledTx(null);

    const start = performance.now();
    try {
      const url = buildX402Endpoint();
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliverableUrl: x402UrlInput.trim() || "https://github.com/eugenennamdi/Vire",
          deliverableType: "qa_bug",
          criteria: "Valid technical submission with reproducible steps.",
          corridor: "cNGN",
          rewardLocalHuman: "3000",
        }),
      });
      setX402LatencyMs(Math.round(performance.now() - start));
      setX402Status(res.status);
      const reqHeader = res.headers.get("payment-required");
      if (reqHeader) {
        try {
          const decoded = JSON.parse(atob(reqHeader));
          setX402DecodedHeader(JSON.stringify(decoded, null, 2));
        } catch {
          setX402DecodedHeader(reqHeader);
        }
      }
      const text = await res.text();
      try {
        setX402Body(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setX402Body(text || "{}");
      }
      if (res.status === 402) {
        toast.success("HTTP 402 challenge received");
      } else if (res.status === 401 || res.status === 403) {
        toast.message("Blocked by Self Agent ID gate before x402");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Probe request failed";
      setX402Body(msg);
      toast.error(msg);
    } finally {
      setIsTestingX402(false);
    }
  }

  async function handlePaidX402Call() {
    if (!connectedWallet) {
      toast.error("Connect a Celo wallet holding at least $0.05 USDT or cNGN first.");
      return;
    }
    setIsPayingX402(true);
    setX402Status(null);
    setX402LatencyMs(null);
    setX402DecodedHeader(null);
    setX402Body(null);
    setX402SettledTx(null);

    const start = performance.now();
    try {
      if (chainId !== celo.id && switchChainAsync) {
        await switchChainAsync({ chainId: celo.id });
      }
      const endpoint = buildX402Endpoint();
      const payloadBody = JSON.stringify({
        deliverableUrl: x402UrlInput.trim() || "https://github.com/eugenennamdi/Vire",
        deliverableType: "qa_bug",
        criteria: "Valid technical submission with reproducible steps.",
        corridor: "cNGN",
        rewardLocalHuman: "3000",
      });

      const selfHeaders = x402RequireSelf ? await buildSelfHeaders(endpoint, payloadBody) : {};

      // Step 1: Fetch live HTTP 402 challenge (Self-verified first when requireSelf=true)
      const challengeRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...selfHeaders,
        },
        body: payloadBody,
      });
      const reqHeader =
        challengeRes.headers.get("payment-required") ??
        challengeRes.headers.get("x-payment-required");
      if (challengeRes.status !== 402 || !reqHeader) {
        setX402LatencyMs(Math.round(performance.now() - start));
        setX402Status(challengeRes.status);
        const errText = await challengeRes.text();
        try {
          setX402Body(JSON.stringify(JSON.parse(errText), null, 2));
        } catch {
          setX402Body(errText);
        }
        throw new Error(
          challengeRes.status === 403 || challengeRes.status === 401
            ? `Self Agent ID gate rejected this wallet (HTTP ${challengeRes.status}) — no $0.05 charged`
            : `Expected HTTP 402 challenge, got HTTP ${challengeRes.status}`
        );
      }
      const paymentRequired = decodePaymentRequiredHeader(reqHeader);
      setX402DecodedHeader(JSON.stringify(paymentRequired, null, 2));

      // Step 2: Pick a funded EIP-3009 asset (USDT -> USDC fallback) and sign gasless authorization
      let preferredAsset = (
        x402AssetMode === "cngn" ? CELO_TOKENS.cNGN.address : CELO_TOKENS.USDT.address
      ).toLowerCase();
      if (x402AssetMode === "default" && celoPublicClient) {
        try {
          const usdtReq = paymentRequired.accepts.find(
            (r) => r.asset.toLowerCase() === CELO_TOKENS.USDT.address.toLowerCase()
          );
          const usdcReq = paymentRequired.accepts.find(
            (r) => r.asset.toLowerCase() === CELO_TOKENS.USDC.address.toLowerCase()
          );
          const [usdtBal, usdcBal] = await Promise.all([
            celoPublicClient.readContract({
              address: CELO_TOKENS.USDT.address,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [connectedWallet],
            }),
            celoPublicClient.readContract({
              address: CELO_TOKENS.USDC.address,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [connectedWallet],
            }),
          ]);
          const needUsdt = BigInt(usdtReq?.amount ?? "50000");
          const needUsdc = BigInt(usdcReq?.amount ?? "50000");
          if (usdtBal < needUsdt && usdcBal >= needUsdc) {
            preferredAsset = CELO_TOKENS.USDC.address.toLowerCase();
          } else if (usdtBal < needUsdt && usdcBal < needUsdc) {
            throw new Error(
              "Connected wallet has less than $0.05 USDT or USDC on Celo Mainnet (0 CELO gas needed)."
            );
          }
        } catch (balErr) {
          if (balErr instanceof Error && balErr.message.includes("less than $0.05")) {
            throw balErr;
          }
          // Non-fatal RPC read failure: continue with default USDT
        }
      }
      const client = new x402Client();
      client.setSpendControls({ maxAmountPerPayment: "$0.25" });
      registerExactEvmScheme(client, {
        signer: {
          address: connectedWallet,
          signTypedData: async (typedData: unknown) =>
            signTypedDataAsync(typedData as Parameters<typeof signTypedDataAsync>[0]),
        } as unknown as Parameters<typeof registerExactEvmScheme>[1]["signer"],
        policies: [
          (_version, requirements) => {
            const preferred = requirements.filter((r) => r.asset.toLowerCase() === preferredAsset);
            return preferred.length > 0 ? preferred : requirements;
          },
        ],
      });

      toast.message("Sign gasless x402 payment ($0.05) in your wallet…");
      const paymentPayload = await client.createPaymentPayload(paymentRequired);
      const signatureHeader = encodePaymentSignatureHeader(paymentPayload);

      // Step 3: Submit signed payment (+ Self headers if enabled) to Celo x402 facilitator
      const paidRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "PAYMENT-SIGNATURE": signatureHeader,
          ...selfHeaders,
        },
        body: payloadBody,
      });
      setX402LatencyMs(Math.round(performance.now() - start));
      setX402Status(paidRes.status);

      const respHeader =
        paidRes.headers.get("payment-response") ?? paidRes.headers.get("x-payment-response");
      if (respHeader) {
        try {
          const settled = decodePaymentResponseHeader(respHeader) as { transaction?: string };
          if (settled.transaction) {
            setX402SettledTx(settled.transaction);
          }
        } catch {
          // ignore decode error
        }
      }

      const failReqHeader = !paidRes.ok
        ? paidRes.headers.get("payment-required") ?? paidRes.headers.get("x-payment-required")
        : null;
      let failReason: string | null = null;
      if (failReqHeader) {
        try {
          const decodedFail = decodePaymentRequiredHeader(failReqHeader) as { error?: string };
          setX402DecodedHeader(JSON.stringify(decodedFail, null, 2));
          if (typeof decodedFail.error === "string" && decodedFail.error.trim()) {
            failReason = decodedFail.error.trim();
          }
        } catch {
          // ignore decode error
        }
      }

      const bodyText = await paidRes.text();
      if (!paidRes.ok && failReason && (!bodyText || bodyText.trim() === "{}")) {
        setX402Body(JSON.stringify({ status: paidRes.status, error: failReason }, null, 2));
      } else {
        try {
          setX402Body(JSON.stringify(JSON.parse(bodyText), null, 2));
        } catch {
          setX402Body(bodyText || "{}");
        }
      }

      if (paidRes.ok) {
        toast.success("x402 payment settled on Celo & logged on /ledger!");
      } else {
        toast.error(failReason ? `x402 rejected: ${failReason}` : `x402 payment returned HTTP ${paidRes.status}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "x402 payment cancelled or failed";
      toast.error(msg);
      setX402Body((prev) => prev || msg);
    } finally {
      setIsPayingX402(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://usevire.xyz";
  const sdkSnippet = x402RequireSelf
    ? `import { SelfAgent } from "@selfxyz/agent-sdk";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const selfAgent = new SelfAgent({ privateKey: process.env.AGENT_KEY, network: "mainnet" });
const client = new x402Client();
client.setSpendControls({ maxAmountPerPayment: "$1" });
client.register("eip155:*", new ExactEvmScheme(privateKeyToAccount(process.env.AGENT_KEY)));

const url = "${origin}/api/x402/verify?requireSelf=true";
const body = JSON.stringify({
  deliverableUrl: "https://github.com/eugenennamdi/Vire",
  deliverableType: "qa_bug",
  criteria: "Reproducible bug report with environment details",
  corridor: "cNGN",
  rewardLocalHuman: "3000"
});
const selfHeaders = await selfAgent.signRequest("POST", url, body);
const payFetch = wrapFetchWithPayment(fetch, client);
const res = await payFetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...selfHeaders },
  body
});
console.log(await res.json());`
    : `import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const client = new x402Client();
client.setSpendControls({ maxAmountPerPayment: "$1" });
client.register(
  "eip155:*",
  new ExactEvmScheme(privateKeyToAccount(process.env.BUYER_KEY))
);

const payFetch = wrapFetchWithPayment(fetch, client);
const res = await payFetch("${origin}/api/x402/verify", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    deliverableUrl: "https://github.com/org/repo/pull/12",
    deliverableType: "qa_bug",
    criteria: "Reproducible bug report with environment details",
    corridor: "cNGN",
    rewardLocalHuman: "3000"
  })
});
console.log(await res.json());`;

  return (
    <div className="space-y-8">
      <div className="vire-enter">
        <h1 className="text-[28px] font-medium tracking-[-0.03em] text-[#0A0A0C]">
          Developer console
        </h1>
        <p className="mt-1 max-w-[60ch] text-[14px] leading-relaxed text-[#71717A]">
          Live treasury status, supported Celo Mainnet token contracts, and interactive API payment
          testing.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: VireVault + Official Token Registry */}
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <Card className="vire-enter vire-delay-1 overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FAFAFB] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <TokenIcon symbol="USDT" size={20} showChainBadge />
                <h2 className="text-[13.5px] font-medium text-[#0A0A0C]">
                  Treasury vault
                </h2>
              </div>
              <Badge tone={vault?.deployed && !vault.paused ? "positive" : "neutral"}>
                {vault?.deployed ? (vault.paused ? "Paused" : "Active") : "Unconfigured"}
              </Badge>
            </div>

            <dl className="divide-y divide-black/[0.055] px-5 font-mono text-[12px]">
              {[
                { label: "Vault", value: vault?.address, copy: true },
                { label: "Owner", value: vault?.owner, copy: true },
                { label: "Agent", value: vault?.settlementAgent, copy: true },
                {
                  label: "USDT balance",
                  value: vault?.usdtBalanceFormatted
                    ? `$${Number(vault.usdtBalanceFormatted.replace(/,/g, "")).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
                    : "—",
                  copy: false,
                },
                {
                  label: "Committed",
                  value: vault?.totalCommittedBudgetFormatted
                    ? `$${Number(vault.totalCommittedBudgetFormatted.replace(/,/g, "")).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
                    : "—",
                  copy: false,
                },
                {
                  label: "ERC-8021",
                  value: vault?.attributionCode ?? "celo_55a64f75ba4a",
                  copy: true,
                },
                {
                  label: "ERC-8004",
                  value: vault?.agentId ? `Agent #${vault.agentId}` : "Agent #10116",
                  href: `https://8004scan.io/agents/celo/${vault?.agentId ?? "10116"}`,
                  copy: false,
                },
                {
                  label: "Self Agent ID",
                  value: vault?.selfStatus?.verified
                    ? `#${vault.selfStatus.agentId ?? vault.selfAgentId ?? "239"} · Fresh${vault.selfStatus.olderThan ? ` · ${vault.selfStatus.olderThan}+` : ""}`
                    : vault?.selfAgentId
                      ? `Verified #${vault.selfAgentId}`
                      : "Verified #239",
                  href: `https://celoscan.io/nft/${CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY}/${vault?.selfAgentId ?? "239"}`,
                  copy: false,
                },
                ...(vault?.x402PayTo
                  ? [{ label: "x402 PayTo", value: vault.x402PayTo, copy: true }]
                  : []),
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-[#71717A]">{row.label}</dt>
                  <dd className="flex min-w-0 items-center gap-1.5 text-[#0A0A0C] tabular-nums">
                    {"href" in row && row.href ? (
                      <a
                        href={row.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 truncate underline underline-offset-2"
                      >
                        {row.value}
                        <ArrowUpRight className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="truncate">
                        {row.value && row.value.startsWith("0x")
                          ? truncateMiddle(row.value, 8, 6)
                          : row.value ?? "—"}
                      </span>
                    )}
                    {row.copy && row.value && (
                      <CopyButton value={row.value} toastMessage={`${row.label} copied`} />
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            {vault?.deployed && vault.address && (
              <div className="flex items-center justify-between gap-2 border-t border-black/[0.06] bg-[#FAFAFB] px-5 py-3">
                <a
                  href={`https://celoscan.io/address/${vault.address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[12px] text-[#0A0A0C] underline underline-offset-2"
                >
                  Celoscan <ArrowUpRight className="h-3.5 w-3.5" />
                </a>

                <Button
                  size="sm"
                  variant="outlineStrong"
                  disabled={!isVaultOwner || isVaultActionPending}
                  onClick={handleTogglePause}
                  title={
                    isVaultOwner
                      ? "Owner emergency control"
                      : "Connect the VireVault owner wallet to pause/unpause"
                  }
                >
                  {vault.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {vault.paused ? "Resume vault" : "Pause vault"}
                </Button>
              </div>
            )}
          </Card>

          <Card className="vire-enter vire-delay-2 overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FAFAFB] px-5 py-3.5">
              <h3 className="text-[13.5px] font-medium text-[#0A0A0C]">
                Supported tokens
              </h3>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#71717A]">
                <TokenIcon symbol="CELO" size={14} />
                Celo Mainnet
              </span>
            </div>
            <div className="divide-y divide-black/[0.055] font-mono text-[12px]">
              {Object.values(CELO_TOKENS).map((t) => (
                <div key={t.symbol} className="flex items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-5">
                  <span className="inline-flex shrink-0 items-center gap-2 font-medium text-[#0A0A0C]">
                    <TokenIcon symbol={t.symbol} size={20} />
                    {t.symbol}
                  </span>
                  <span className="min-w-0 truncate text-[#71717A]">{truncateMiddle(t.address, 6, 4)}</span>
                  <span className="shrink-0 text-[#3F3F46] tabular-nums">
                    {t.decimals}
                    <span className="sm:hidden"> dec</span>
                    <span className="hidden sm:inline"> decimals</span>
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right: x402 Playground */}
        <Card className="vire-enter vire-delay-1 min-w-0 overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] bg-[#FAFAFB] px-5 py-3.5">
            <h2 className="font-mono text-[12.5px] font-medium text-[#0A0A0C]">
              POST {buildX402Endpoint()}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <SegmentedTabs
                value={x402AssetMode}
                onChange={setX402AssetMode}
                options={[
                  { value: "default", label: "USDT / wFIAT" },
                  { value: "cngn", label: "cNGN", icon: <TokenIcon symbol="cNGN" size={15} /> },
                ]}
              />
              <Button
                size="sm"
                variant="outlineStrong"
                disabled={isTestingX402 || isPayingX402}
                onClick={handleProbeX402}
              >
                <PaperPlaneTilt weight="fill" className="h-3.5 w-3.5" />
                {isTestingX402 ? "Probing…" : x402RequireSelf ? "Probe Gate" : "Probe 402"}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={isTestingX402 || isPayingX402}
                onClick={handlePaidX402Call}
                title={
                  connectedWallet
                    ? "Sign gasless EIP-3009 x402 payment ($0.05) and run live verification"
                    : "Connect a Celo wallet to run a live paid x402 call"
                }
              >
                <Lightning weight="fill" className="h-3.5 w-3.5" />
                {isPayingX402 ? "Settling…" : "Pay $0.05 & Verify"}
              </Button>
            </div>
          </div>

          <div className="space-y-5 p-4 sm:p-6">
            <div
              className={cn(
                "flex items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-all duration-200",
                x402RequireSelf
                  ? "bg-white ring-1 ring-[#0A0A0C]/20 shadow-[0_1px_2px_rgba(10,10,12,0.05)]"
                  : "bg-[#FAFAFB] ring-1 ring-black/[0.07] hover:bg-white hover:ring-black/[0.12]"
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] transition-colors",
                    x402RequireSelf
                      ? "bg-[#0A0A0C] text-white"
                      : "bg-white text-[#52525B] shadow-[0_0_0_1px_rgba(10,10,12,0.08)]"
                  )}
                >
                  <ShieldCheck weight={x402RequireSelf ? "fill" : "regular"} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-[#0A0A0C]">
                      Self Agent ID Gate
                    </span>
                    <Badge tone={x402RequireSelf ? "ink" : "neutral"}>
                      {x402RequireSelf ? "?requireSelf=true" : "Optional"}
                    </Badge>
                  </div>
                  <p className="text-[12px] text-[#71717A]">
                    Verify signed Self human proof on Celo before x402 payment settlement.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={x402RequireSelf}
                aria-label="Require Self Agent ID before x402 payment"
                onClick={() => setX402RequireSelf((prev) => !prev)}
                className={cn(
                  "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0C]/30 focus-visible:ring-offset-2",
                  x402RequireSelf ? "bg-[#0A0A0C]" : "bg-black/[0.13] hover:bg-black/[0.18]"
                )}
              >
                <span
                  className={cn(
                    "block h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(10,10,12,0.24)] transition-transform duration-200 ease-[var(--ease-out)]",
                    x402RequireSelf ? "translate-x-5" : "translate-x-0"
                  )}
                />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11.5px] text-[#71717A]">
                Deliverable URL to verify
              </label>
              <input
                type="url"
                value={x402UrlInput}
                onChange={(e) => setX402UrlInput(e.target.value)}
                placeholder="https://github.com/org/repo/pull/1"
                className="w-full rounded-xl border border-black/[0.09] bg-white px-3.5 py-2 font-mono text-[12px] text-[#0A0A0C] outline-none transition focus:border-[#0A0A0C]"
              />
            </div>

            {x402Status !== null ? (
              <div className="space-y-4">
                <div className="vire-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge
                      tone={
                        x402Status === 200
                          ? "positive"
                          : x402Status === 402
                            ? "ink"
                            : x402Status === 401 || x402Status === 403
                              ? "destructive"
                              : "outline"
                      }
                    >
                      HTTP {x402Status}
                    </Badge>
                    <span className="text-[#3F3F46]">
                      {x402Status === 200
                        ? x402RequireSelf
                          ? "Self-Verified + x402 Paid"
                          : "x402 Paid & Verified"
                        : x402Status === 402
                          ? "x402 v2 Payment Required"
                          : x402Status === 401 || x402Status === 403
                            ? "Blocked by Self Agent ID Gate"
                            : "Response received"}
                    </span>
                    {x402SettledTx && (
                      <a
                        href={celoscanTxUrl(x402SettledTx)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#0A0A0C] underline underline-offset-2"
                      >
                        {truncateMiddle(x402SettledTx, 8, 6)}
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {x402LatencyMs !== null && (
                    <span className="text-[11px] text-[#71717A] tabular-nums">
                      {x402LatencyMs}ms
                    </span>
                  )}
                </div>

                {x402DecodedHeader && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[11.5px] text-[#71717A]">
                        Decoded payment-required header
                      </span>
                      <CopyButton
                        value={x402DecodedHeader}
                        label="Copy JSON"
                        toastMessage="Challenge copied"
                      />
                    </div>
                    <pre className="vire-well max-h-80 overflow-auto rounded-xl p-4 font-mono text-[11.5px] leading-relaxed text-[#0A0A0C]">
                      {x402DecodedHeader}
                    </pre>
                  </div>
                )}

                {x402Body && (
                  <div>
                    <div className="mb-1.5 font-mono text-[11.5px] text-[#71717A]">
                      Response body
                    </div>
                    <pre className="vire-well max-h-96 overflow-auto rounded-xl p-3 font-mono text-[11.5px] text-[#52525B]">
                      {x402Body}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="vire-well rounded-xl px-5 py-8 text-center">
                <p className="text-[13px] font-medium text-[#0A0A0C]">
                  Send an unpaid POST request to inspect the live HTTP 402 challenge.
                </p>
                <p className="mt-1 text-[12.5px] text-[#71717A]">
                  Decodes EIP-3009 and Permit2 payment requirements from{" "}
                  <code className="font-mono text-[#0A0A0C]">POST /api/x402/verify</code>.
                </p>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11.5px] text-[#71717A]">
                  @x402/fetch client example
                </span>
                <CopyButton
                  value={sdkSnippet}
                  label="Copy"
                  toastMessage="Snippet copied"
                />
              </div>
              <pre className="vire-well overflow-x-auto rounded-xl p-4 font-mono text-[11.5px] leading-relaxed text-[#0A0A0C]">
                {sdkSnippet}
              </pre>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
