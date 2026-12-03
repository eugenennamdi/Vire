"use client";

import { ArrowClockwise, ArrowUpRight } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Select } from "@/components/ui/field";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/ui/token-icon";
import { cn, truncateMiddle } from "@/lib/utils";

interface LedgerData {
  metrics: {
    totalCompletedSettlements: number;
    totalExternalRecipients: number;
    repeatContributorsCount: number;
    corridorsClearedCount: number;
    corridorsCleared: string[];
    totalUsdtSettledFormatted: string;
    totalRejectedClaims: number;
    totalPaidBuyCalls: number;
    totalBuyCallsRecorded: number;
    totalX402Inflows: number;
  };
  completedSettlements: Array<{
    id: string;
    campaignTitle: string;
    partnerName: string;
    recipientWallet: string;
    corridor: string;
    localAmountFormatted: string;
    usdtSpentFormatted: string;
    usdtRefundedFormatted: string;
    vaultReleaseTxHash: string;
    vaultReleaseUrl: string;
    textileSwapTxHash: string;
    textileSwapUrl: string;
    payoutTxHash: string;
    payoutUrl: string;
    receiptTxHash: string;
    receiptUrl: string;
    buyPaymentTxHash: string | null;
    buyPaymentUrl: string | null;
    erc8004Rated: boolean;
    selfAgentId?: string | null;
    settledAt: number;
  }>;
  rejectedClaims: Array<{
    id: string;
    campaignTitle: string;
    corridor: string;
    contributorWallet: string;
    deliverableUrl: string | null;
    failedPolicyRule: string | null;
    aiVerdict: string | null;
    aiScore: number | null;
    aiReason: string | null;
    createdAt: number;
  }>;
  buyPayments: Array<{
    id: string;
    capabilityId: string;
    paymentToken: string;
    paymentAmountFormatted: string;
    paymentTxHash: string | null;
    txUrl: string | null;
    dryRun: boolean;
    createdAt: number;
  }>;
  x402Inflows: Array<{
    id: string;
    endpoint: string;
    payerWallet: string;
    payToWallet: string;
    assetSymbol: string;
    amountAtomic: string;
    amountFormatted?: string;
    settlementTxHash: string;
    txUrl: string;
    blockNumber: number | null;
    selfAgentId?: string | null;
    createdAt: number;
  }>;
}

type TabKey = "settled" | "rejected" | "buy" | "x402";

function formatBlockedClaim(r: LedgerData["rejectedClaims"][number]): {
  ruleLabel: string;
  headline: string;
  detail: string;
} {
  const reason = (r.aiReason ?? "").trim();
  const isVoucher = /voucher/i.test(reason);

  switch (r.failedPolicyRule) {
    case "UNIQUE_DELIVERABLE_HASH":
      return isVoucher
        ? {
            ruleLabel: "Duplicate voucher",
            headline: "Voucher already redeemed",
            detail: "Blocked before vault release — single-use codes can only settle once.",
          }
        : {
            ruleLabel: "Duplicate claim",
            headline: "Deliverable already paid",
            detail: "Blocked before vault release — this submission link was already settled.",
          };
    case "VERIFICATION_SCORE_THRESHOLD":
      if (isVoucher) {
        return {
          ruleLabel: "Invalid voucher",
          headline: "Voucher code not recognized",
          detail: "Blocked before vault release — code did not match an active campaign voucher.",
        };
      }
      return {
        ruleLabel: "Check not passed",
        headline:
          typeof r.aiScore === "number" && r.aiScore > 0
            ? `Did not pass verification (${r.aiScore}/100)`
            : "Did not meet campaign criteria",
        detail: reason || "Blocked before vault release.",
      };
    case "VERIFIED_EXTERNAL_IDENTITY":
      return {
        ruleLabel: "Wallet restricted",
        headline: "Ineligible recipient wallet",
        detail: reason || "Creator or unverified wallets cannot claim from this pool.",
      };
    case "STAGE_CAP_AND_COOLDOWN":
      return {
        ruleLabel: "Claim limit reached",
        headline: "Per-wallet limit reached",
        detail: reason || "Wallet has already claimed its maximum payouts for this campaign.",
      };
    case "CAMPAIGN_ACTIVE_AND_FUNDED":
      return {
        ruleLabel: "Pool limit reached",
        headline: "Budget or daily cap reached",
        detail: reason || "Blocked before vault release — campaign limit enforced onchain.",
      };
    case "TEXTILE_MIN_NOTIONAL":
    case "TEXTILE_MIN_NOTIONAL_FLOOR":
      return {
        ruleLabel: "Below FX minimum",
        headline: "Payout below minimum swap size",
        detail: reason || "Blocked before vault release — does not clear Textile FX minimum.",
      };
    case "TEXTILE_PREVIEW_AND_SPREAD":
    case "CORRIDOR_LIQUIDITY_AND_SPREAD":
      return {
        ruleLabel: "FX spread limit",
        headline: "Exchange spread exceeded campaign cap",
        detail: reason || "Blocked before vault release — protected against unfavorable FX rate.",
      };
    case "SELF_HUMAN_VERIFICATION":
      return {
        ruleLabel: "Self ID required",
        headline: "No fresh Self human proof",
        detail:
          reason ||
          "Blocked before vault release — campaign requires a fresh Self Agent ID human proof on Celo Mainnet.",
      };
    case "UNIQUE_SELF_HUMAN":
      return {
        ruleLabel: "Duplicate human",
        headline: "Same human already claimed",
        detail:
          reason ||
          "Blocked before vault release — Self ZK human nullifier already claimed this campaign on another wallet.",
      };
    default:
      return {
        ruleLabel: "Policy blocked",
        headline: "Stopped before vault release",
        detail: reason || "Submission did not pass campaign safety rules.",
      };
  }
}

export default function LedgerPage() {
  const [tab, setTab] = useState<TabKey>("settled");
  const [corridor, setCorridor] = useState("");

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["public-ledger", corridor],
    queryFn: async () => {
      const q = corridor ? `?corridor=${encodeURIComponent(corridor)}` : "";
      const r = await fetch(`/api/ledger${q}`);
      if (!r.ok) throw new Error("Failed to load audit ledger");
      return (await r.json()) as LedgerData;
    },
    refetchInterval: 15_000,
  });

  const m = data?.metrics;

  return (
    <div className="space-y-8">
      <div className="vire-enter flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.03em] text-[#0A0A0C]">
            Public ledger
          </h1>
          <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-[#71717A]">
            Transparent record of every payout sent, blocked claim, and on-chain agent payment on
            Celo Mainnet.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={() => refetch()}>
          <ArrowClockwise className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* 6-Cell Calm Statement Metrics */}
      <Card className="vire-enter vire-delay-1 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-black/[0.06] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          {[
            { label: "Contributors", value: m?.totalExternalRecipients ?? 0, sub: "unique wallets" },
            { label: "Returning", value: m?.repeatContributorsCount ?? 0, sub: "2+ payouts" },
            {
              label: "Payouts",
              value: m?.totalCompletedSettlements ?? 0,
              sub: `$${m?.totalUsdtSettledFormatted ?? "0"} USDT`,
            },
            {
              label: "Currencies",
              value: m?.corridorsClearedCount ?? 0,
              sub: m?.corridorsCleared.join(", ") || "ready",
            },
            {
              label: "Agent spend",
              value: m?.totalPaidBuyCalls ?? 0,
              sub: "paid buy calls",
            },
            {
              label: "API payments",
              value: m?.totalX402Inflows ?? 0,
              sub: "x402 verified",
            },
          ].map((kpi) => (
            <div key={kpi.label} className="p-4 sm:p-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                {kpi.label}
              </div>
              <div className="mt-1.5 text-[22px] font-normal tracking-[-0.03em] text-[#0A0A0C] tabular-nums sm:text-[24px]">
                {kpi.value}
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-[#A1A1AA]">
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Capsule Tabs + Currency Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "settled", label: "Payouts", count: data?.completedSettlements.length ?? 0 },
            { value: "rejected", label: "Blocked", count: data?.rejectedClaims.length ?? 0 },
            { value: "buy", label: "Agent spend", count: data?.buyPayments.length ?? 0 },
            { value: "x402", label: "API", count: data?.x402Inflows.length ?? 0 },
          ]}
        />

        {(tab === "settled" || tab === "rejected") && (
          <div className="w-full sm:w-48">
            <Select
              aria-label="Filter by currency"
              value={corridor}
              onChange={(e) => setCorridor(e.target.value)}
              className="h-[38px] rounded-full px-4 text-[12.5px] font-medium"
            >
              <option value="">All currencies</option>
              <option value="cNGN">cNGN · Nigeria</option>
              <option value="wARS">wARS · Argentina</option>
              <option value="wBRL">wBRL · Brazil</option>
              <option value="wMXN">wMXN · Mexico</option>
              <option value="IDRX">IDRX · Indonesia</option>
              <option value="wCOP">wCOP · Colombia</option>
            </Select>
          </div>
        )}
      </div>

      {/* Ledger Table (Desktop) + Native Statement Cards (Mobile & Tablet) */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4 sm:p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : tab === "settled" ? (
          data?.completedSettlements.length ? (
            <>
              {/* Mobile & Tablet native statement cards — zero horizontal overflow */}
              <div className="divide-y divide-black/[0.06] lg:hidden">
                {data.completedSettlements.map((s) => (
                  <div key={s.id} className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#0A0A0C]">{s.campaignTitle}</div>
                        <div className="mt-1 flex items-center gap-1.5 font-mono text-[11.5px] text-[#71717A]">
                          <span className="whitespace-nowrap">{truncateMiddle(s.recipientWallet, 8, 6)}</span>
                          <CopyButton value={s.recipientWallet} toastMessage="Recipient copied" />
                        </div>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 sm:block sm:shrink-0 sm:text-right">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[14px] font-medium text-[#0A0A0C] tabular-nums">
                          <TokenIcon symbol={s.corridor} size={18} showChainBadge />
                          <span>
                            {s.localAmountFormatted} {s.corridor}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#71717A] tabular-nums sm:mt-0.5">
                          ${s.usdtSpentFormatted} USDT
                          {s.usdtRefundedFormatted !== "0" ? (
                            <span className="hidden sm:inline"> · +${s.usdtRefundedFormatted} refunded</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11.5px]">
                        <a
                          href={s.vaultReleaseUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="vire-pill-surface inline-flex h-8 items-center gap-1 rounded-full px-3 text-[#3F3F46] hover:text-[#0A0A0C]"
                        >
                          Vault <ArrowUpRight className="h-3 w-3" />
                        </a>
                        <a
                          href={s.textileSwapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0A0A0C] px-3 text-white hover:bg-[#232327]"
                        >
                          Swap <ArrowUpRight className="h-3 w-3" />
                        </a>
                        <a
                          href={s.payoutUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="vire-pill-surface inline-flex h-8 items-center gap-1 rounded-full px-3 text-[#3F3F46] hover:text-[#0A0A0C]"
                        >
                          Payout <ArrowUpRight className="h-3 w-3" />
                        </a>
                        {s.buyPaymentUrl && (
                          <a
                            href={s.buyPaymentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#F2F2F4] px-3 text-[#3F3F46] hover:text-[#0A0A0C]"
                          >
                            x402 <ArrowUpRight className="h-3 w-3" />
                          </a>
                        )}
                        {s.erc8004Rated && <Badge tone="positive">Rated</Badge>}
                        {s.selfAgentId && <Badge tone="outline">Self #{s.selfAgentId}</Badge>}
                      </div>
                      <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                        {new Date(s.settledAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop institutional table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="px-5 py-3.5">Time</th>
                      <th className="px-5 py-3.5">Campaign / Wallet</th>
                      <th className="px-5 py-3.5">Amount paid</th>
                      <th className="px-5 py-3.5">Treasury cost</th>
                      <th className="px-5 py-3.5">Onchain receipts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {data.completedSettlements.map((s) => (
                      <tr
                        key={s.id}
                        className="transition-colors duration-150 hover:bg-[#FAFAFB]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-[11.5px] text-[#71717A] tabular-nums">
                          {new Date(s.settledAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-[#0A0A0C]">{s.campaignTitle}</div>
                          <div className="mt-1 flex items-center gap-1.5 font-mono text-[11.5px] text-[#71717A]">
                            <span className="whitespace-nowrap">{truncateMiddle(s.recipientWallet, 8, 6)}</span>
                            <CopyButton value={s.recipientWallet} toastMessage="Recipient copied" />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className="inline-flex items-center gap-2 font-mono font-medium text-[#0A0A0C] tabular-nums">
                            <TokenIcon symbol={s.corridor} size={22} showChainBadge />
                            {s.localAmountFormatted} {s.corridor}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-[#52525B] tabular-nums">
                          ${s.usdtSpentFormatted}
                          {s.usdtRefundedFormatted !== "0" && (
                            <span className="block text-[10.5px] text-[#A1A1AA]">
                              +${s.usdtRefundedFormatted} refunded
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                            <a
                              href={s.vaultReleaseUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="vire-pill-surface inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[#3F3F46] hover:text-[#0A0A0C]"
                            >
                              Vault <ArrowUpRight className="h-3 w-3" />
                            </a>
                            <a
                              href={s.textileSwapUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0A0A0C] px-2.5 text-white hover:bg-[#232327]"
                            >
                              Swap <ArrowUpRight className="h-3 w-3" />
                            </a>
                            <a
                              href={s.payoutUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="vire-pill-surface inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[#3F3F46] hover:text-[#0A0A0C]"
                            >
                              Payout <ArrowUpRight className="h-3 w-3" />
                            </a>
                            {s.buyPaymentUrl && (
                              <a
                                href={s.buyPaymentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-[#F2F2F4] px-2.5 text-[#3F3F46] hover:text-[#0A0A0C]"
                              >
                                x402 <ArrowUpRight className="h-3 w-3" />
                              </a>
                            )}
                            {s.erc8004Rated && <Badge tone="positive">Rated</Badge>}
                            {s.selfAgentId && <Badge tone="outline">Self #{s.selfAgentId}</Badge>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="px-6 py-16 text-center">
              <p className="text-[14px] font-medium text-[#0A0A0C]">No payouts sent yet</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#71717A]">
                Verified payouts appear here with public Celo Mainnet transaction links as soon as
                they are sent.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Link href="/claim" className={buttonVariants({ variant: "primary", size: "sm" })}>
                  Submit work
                </Link>
                <Link href="/console" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  View treasury
                </Link>
              </div>
            </div>
          )
        ) : tab === "rejected" ? (
          data?.rejectedClaims.length ? (
            <>
              <div className="divide-y divide-black/[0.06] lg:hidden">
                {data.rejectedClaims.map((r) => {
                  const info = formatBlockedClaim(r);
                  return (
                    <div key={r.id} className="space-y-2.5 p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium text-[#0A0A0C]">
                            {r.campaignTitle}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1.5 font-mono text-[11.5px] text-[#71717A]">
                            <TokenIcon symbol={r.corridor} size={14} />
                            <span className="whitespace-nowrap">
                              {truncateMiddle(r.contributorWallet, 8, 6)} · {r.corridor}
                            </span>
                          </div>
                        </div>
                        <Badge tone="destructive">{info.ruleLabel}</Badge>
                      </div>
                      <div className="space-y-0.5 text-[12.5px] leading-relaxed">
                        <div className="font-medium text-[#0A0A0C]">{info.headline}</div>
                        <p className="text-[#71717A]">{info.detail}</p>
                      </div>
                      <div className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                        {new Date(r.createdAt).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="w-[180px] whitespace-nowrap px-5 py-3.5">Timestamp</th>
                      <th className="px-5 py-3.5">Campaign / Wallet</th>
                      <th className="w-[175px] whitespace-nowrap px-5 py-3.5">Check triggered</th>
                      <th className="px-5 py-3.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {data.rejectedClaims.map((r) => {
                      const info = formatBlockedClaim(r);
                      return (
                        <tr key={r.id} className="align-top hover:bg-[#FAFAFB]">
                          <td className="whitespace-nowrap px-5 py-4 font-mono text-[11.5px] text-[#71717A] tabular-nums">
                            {new Date(r.createdAt).toLocaleString()}
                          </td>
                          <td className="px-5 py-4">
                            <div className="font-medium text-[#0A0A0C]">{r.campaignTitle}</div>
                            <div className="mt-1 inline-flex items-center gap-1.5 font-mono text-[11.5px] text-[#71717A]">
                              <TokenIcon symbol={r.corridor} size={14} />
                              <span className="whitespace-nowrap">
                                {truncateMiddle(r.contributorWallet, 8, 6)} · {r.corridor}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4">
                            <Badge tone="destructive">{info.ruleLabel}</Badge>
                          </td>
                          <td className="max-w-md px-5 py-4 leading-relaxed">
                            <div className="font-medium text-[#0A0A0C]">{info.headline}</div>
                            <div className="mt-0.5 text-[12.5px] text-[#71717A]">{info.detail}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="px-6 py-16 text-center">
              <p className="text-[14px] font-medium text-[#0A0A0C]">No blocked claims</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[13px] text-[#71717A]">
                Submissions stopped by safety or budget checks are logged here.
              </p>
            </div>
          )
        ) : tab === "buy" ? (
          data?.buyPayments.length ? (
            <>
              <div className="divide-y divide-black/[0.06] lg:hidden">
                {data.buyPayments.map((b) => (
                  <div key={b.id} className="space-y-2 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-all font-mono text-[12.5px] font-medium text-[#0A0A0C]">
                        {b.capabilityId}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[12.5px] text-[#52525B] tabular-nums">
                        <TokenIcon symbol={b.paymentToken} size={15} />
                        {b.paymentAmountFormatted} {b.paymentToken}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px]">
                      {b.txUrl && b.paymentTxHash ? (
                        <a
                          href={b.txUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="vire-pill-surface inline-flex h-8 items-center gap-1 rounded-full px-3 text-[#0A0A0C]"
                        >
                          {truncateMiddle(b.paymentTxHash, 8, 6)}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-[#71717A]">{b.dryRun ? "dry-run" : "recorded"}</span>
                      )}
                      <span className="text-[#A1A1AA] tabular-nums">
                        {new Date(b.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="px-5 py-3.5">Timestamp</th>
                      <th className="px-5 py-3.5">Capability</th>
                      <th className="px-5 py-3.5">Spend</th>
                      <th className="px-5 py-3.5">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {data.buyPayments.map((b) => (
                      <tr key={b.id} className="hover:bg-[#FAFAFB]">
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-[11.5px] text-[#71717A] tabular-nums">
                          {new Date(b.createdAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-4 font-mono text-[#0A0A0C]">{b.capabilityId}</td>
                        <td className="px-5 py-4 font-mono text-[#52525B] tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <TokenIcon symbol={b.paymentToken} size={16} />
                            {b.paymentAmountFormatted} {b.paymentToken}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-mono text-[11.5px]">
                          {b.txUrl && b.paymentTxHash ? (
                            <a
                              href={b.txUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#0A0A0C] underline underline-offset-2"
                            >
                              {truncateMiddle(b.paymentTxHash, 10, 6)}
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-[#71717A]">
                              {b.dryRun ? "dry-run" : "recorded"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="px-6 py-16 text-center">
              <p className="text-[14px] font-medium text-[#0A0A0C]">No x402 call receipts</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[13px] text-[#71717A]">
                Paid verification calls to{" "}
                <code className="font-mono text-[#0A0A0C]">gateway.usebuy.ai</code> are indexed here.
              </p>
            </div>
          )
        ) : data?.x402Inflows.length ? (
          <>
            <div className="divide-y divide-black/[0.06] lg:hidden">
              {data.x402Inflows.map((x) => (
                <div key={x.id} className="space-y-2 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[12.5px] font-medium text-[#0A0A0C]">
                        {x.endpoint}
                      </span>
                      {x.selfAgentId && <Badge tone="ink">Self #{x.selfAgentId}</Badge>}
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[12.5px] text-[#52525B] tabular-nums">
                      <TokenIcon symbol={x.assetSymbol} size={15} />
                      {x.amountFormatted ?? x.amountAtomic} {x.assetSymbol}
                    </span>
                  </div>
                  <div className="font-mono text-[11.5px] text-[#71717A]">
                    {truncateMiddle(x.payerWallet, 6, 4)} → {truncateMiddle(x.payToWallet, 6, 4)}
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11.5px]">
                    <a
                      href={x.txUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="vire-pill-surface inline-flex h-8 items-center gap-1 rounded-full px-3 text-[#0A0A0C]"
                    >
                      {truncateMiddle(x.settlementTxHash, 8, 6)}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <span className="text-[#A1A1AA] tabular-nums">
                      {new Date(x.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                  <tr>
                    <th className="px-5 py-3.5">Timestamp</th>
                    <th className="px-5 py-3.5">Endpoint</th>
                    <th className="px-5 py-3.5">Payer → PayTo</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Transaction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.055]">
                  {data.x402Inflows.map((x) => (
                    <tr key={x.id} className="hover:bg-[#FAFAFB]">
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-[11.5px] text-[#71717A] tabular-nums">
                        {new Date(x.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-4 font-mono text-[#0A0A0C]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{x.endpoint}</span>
                          {x.selfAgentId && <Badge tone="ink">Self #{x.selfAgentId}</Badge>}
                        </div>
                      </td>
                      <td className="px-5 py-4 font-mono text-[11.5px] text-[#71717A]">
                        {truncateMiddle(x.payerWallet, 6, 4)} → {truncateMiddle(x.payToWallet, 6, 4)}
                      </td>
                      <td className="px-5 py-4 font-mono text-[#52525B] tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <TokenIcon symbol={x.assetSymbol} size={16} />
                          {x.amountFormatted ?? x.amountAtomic} {x.assetSymbol}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-mono text-[11.5px]">
                        <a
                          href={x.txUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#0A0A0C] underline underline-offset-2"
                        >
                          {truncateMiddle(x.settlementTxHash, 10, 6)}
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="px-6 py-16 text-center">
            <p className="text-[14px] font-medium text-[#0A0A0C]">No x402 inflows yet</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] text-[#71717A]">
              Paid calls to <code className="font-mono text-[#0A0A0C]">/api/x402/verify</code>{" "}
              or <code className="font-mono text-[#0A0A0C]">/api/x402/campaigns</code> appear here.
            </p>
            <div className="mt-5">
              <Link href="/console" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Test in Console
              </Link>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
