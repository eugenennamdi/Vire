"use client";

import { ArrowRight, CheckCircle, Plus } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon, TokenStack } from "@/components/ui/token-icon";
import { cn } from "@/lib/utils";

interface CampaignStageView {
  stageIndex: number;
  title: string;
  instructions: string;
  rewardLocalAtomic: string;
  rewardLocalFormatted: string;
  cooldownHours: number;
}

interface CampaignView {
  id: string;
  slug: string;
  partnerName: string;
  partnerLocation: string;
  isLaunchPartner: boolean;
  title: string;
  description: string;
  deliverableType: string;
  corridor: string;
  localTokenDecimals: number;
  stages: CampaignStageView[];
  budgetUsdtAtomic: string;
  remainingUsdtAtomic: string;
  budgetUsdtFormatted: string;
  remainingUsdtFormatted: string;
  maxPerPayoutUsdtFormatted: string;
  dailyLimitUsdtFormatted: string;
  maxPayoutsPerRecipient: number;
  maxSpreadBps: number;
  minPassScore: number;
  spotsRemaining?: number;
  verifiedGmvLocal?: number;
  vouchersClaimed?: number;
  verificationMode?: "auto" | "manual" | "voucher";
  requireSelfHuman?: boolean;
  selfMinAge?: number;
  endsAt?: number | null;
  isExpired?: boolean;
  approvalStats?: { approved: number; rejected: number; pending: number };
  active: boolean;
}

const CORRIDOR_KEYS = ["ALL", "cNGN", "wARS", "wBRL", "IDRX", "wCOP", "wMXN"] as const;
type CorridorFilter = (typeof CORRIDOR_KEYS)[number];
type StatusFilter = "all" | "ongoing" | "ended";

function getCampaignStatus(camp: CampaignView): {
  isOngoing: boolean;
  label: "Live" | "Completed" | "Ended" | "Paused";
  detailLabel: string;
} {
  const paidCount =
    camp.verificationMode === "voucher"
      ? (camp.vouchersClaimed ?? camp.approvalStats?.approved ?? 0)
      : (camp.approvalStats?.approved ?? 0);

  if (!camp.active) {
    return {
      isOngoing: false,
      label: "Paused",
      detailLabel: paidCount > 0 ? `Paused · ${paidCount} paid` : "Paused by owner",
    };
  }
  if (camp.isExpired) {
    return {
      isOngoing: false,
      label: "Ended",
      detailLabel: paidCount > 0 ? `Ended · ${paidCount} paid` : "Ended",
    };
  }
  if (typeof camp.spotsRemaining === "number" && camp.spotsRemaining <= 0) {
    return {
      isOngoing: false,
      label: "Completed",
      detailLabel: paidCount > 0 ? `Completed · ${paidCount} paid` : "Completed · 100% claimed",
    };
  }
  return {
    isOngoing: true,
    label: "Live",
    detailLabel:
      typeof camp.spotsRemaining === "number"
        ? `${camp.spotsRemaining} ${camp.spotsRemaining === 1 ? "spot" : "spots"} left`
        : "Open",
  };
}

function CampaignsInner() {
  const searchParams = useSearchParams();
  const initialCorridor = searchParams.get("corridor");
  const initialStatus = searchParams.get("status");
  const [corridorFilter, setCorridorFilter] = useState<CorridorFilter>(
    CORRIDOR_KEYS.includes(initialCorridor as CorridorFilter)
      ? (initialCorridor as CorridorFilter)
      : "ALL"
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    initialStatus === "ongoing" || initialStatus === "ended" ? initialStatus : "all"
  );

  useEffect(() => {
    if (initialCorridor && CORRIDOR_KEYS.includes(initialCorridor as CorridorFilter)) {
      setCorridorFilter(initialCorridor as CorridorFilter);
    }
  }, [initialCorridor]);

  const { data, isLoading } = useQuery({
    queryKey: ["campaigns-list"],
    queryFn: async () => {
      const res = await fetch("/api/campaigns");
      if (!res.ok) throw new Error("Failed to load campaigns");
      return (await res.json()) as { campaigns: CampaignView[] };
    },
  });

  const allCampaigns = data?.campaigns ?? [];
  const corridorMatched = allCampaigns.filter(
    (c) => corridorFilter === "ALL" || c.corridor === corridorFilter
  );
  const ongoingCount = corridorMatched.filter((c) => getCampaignStatus(c).isOngoing).length;
  const endedCount = corridorMatched.length - ongoingCount;

  const filtered = corridorMatched.filter((c) => {
    const { isOngoing } = getCampaignStatus(c);
    if (statusFilter === "ongoing") return isOngoing;
    if (statusFilter === "ended") return !isOngoing;
    return true;
  });

  const activeCorridorKeys = CORRIDOR_KEYS.filter(
    (key) => key === "ALL" || key === corridorFilter || allCampaigns.some((c) => c.corridor === key)
  );

  const statusOptions = [
    { value: "all" as const, label: "All", count: corridorMatched.length },
    { value: "ongoing" as const, label: "Ongoing", count: ongoingCount },
    { value: "ended" as const, label: "Ended", count: endedCount },
  ];

  const tabOptions = activeCorridorKeys.map((key) => ({
    value: key,
    label: key === "ALL" ? "All currencies" : key,
    icon: key === "ALL" ? undefined : <TokenIcon symbol={key} size={16} />,
    count:
      key === "ALL"
        ? allCampaigns.length
        : allCampaigns.filter((c) => c.corridor === key).length,
  }));

  return (
    <div className="space-y-8">
      <div className="vire-enter space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[28px] font-medium tracking-[-0.03em] text-[#0A0A0C]">
              Campaigns
            </h1>
            <p className="mt-1 max-w-[58ch] text-[14px] leading-relaxed text-[#71717A]">
              Complete verified tasks and get paid the exact promised amount in your local currency.
            </p>
          </div>

          <Link
            href="/create"
            className={buttonVariants({ variant: "primary", size: "sm", className: "self-start sm:self-auto" })}
          >
            <Plus weight="bold" className="h-3.5 w-3.5" />
            Launch campaign
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <SegmentedTabs
            options={statusOptions}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <SegmentedTabs
            options={tabOptions}
            value={corridorFilter}
            onChange={setCorridorFilter}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="space-y-4 p-6">
              <div className="flex justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-6 w-80" />
                </div>
                <Skeleton className="h-9 w-36 rounded-full" />
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-[14px] font-medium text-[#0A0A0C]">
            {statusFilter === "ongoing"
              ? `No ongoing campaigns${corridorFilter !== "ALL" ? ` for ${corridorFilter}` : ""} right now.`
              : statusFilter === "ended"
                ? `No ended campaigns${corridorFilter !== "ALL" ? ` for ${corridorFilter}` : ""} yet.`
                : `No campaigns for ${corridorFilter} yet.`}
          </p>
          <p className="mt-1 text-[13px] text-[#71717A]">
            {statusFilter !== "all" && corridorMatched.length > 0
              ? "Switch back to All to view past completed campaigns, or launch a new USDT pool."
              : "Launch a new local-currency campaign anytime with your own non-custodial USDT pool."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setCorridorFilter("ALL");
              }}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Show all
            </button>
            <Link href="/create" className={buttonVariants({ variant: "primary", size: "sm" })}>
              Launch a campaign
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {filtered.map((camp, idx) => {
            const totalBig = BigInt(camp.budgetUsdtAtomic || "0");
            const remBig = BigInt(camp.remainingUsdtAtomic || "0");
            const spentBig = totalBig > remBig ? totalBig - remBig : 0n;
            const remainingPct =
              totalBig > 0n ? Math.min(100, Math.max(0, Number((remBig * 100n) / totalBig))) : 0;
            const disbursedFormatted = (Number(spentBig) / 1e6).toLocaleString("en-US", {
              maximumFractionDigits: 2,
            });
            const status = getCampaignStatus(camp);
            const isClosed = !status.isOngoing;

            return (
              <Card
                key={camp.id}
                interactive={status.isOngoing}
                className={cn(
                  "vire-enter overflow-hidden transition-opacity",
                  isClosed && "bg-[#FAFAFB]/80 opacity-[0.86] hover:opacity-100",
                  idx === 1 && "vire-delay-1",
                  idx === 2 && "vire-delay-2",
                  idx >= 3 && "vire-delay-3"
                )}
              >
                <div className="p-4 sm:p-6">
                  <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start lg:gap-6">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:gap-4">
                      <TokenIcon
                        symbol={camp.corridor}
                        size={36}
                        showChainBadge
                        className={cn("mt-0.5 shrink-0", isClosed && "grayscale-[35%]")}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-[#71717A]">
                          {status.isOngoing ? (
                            <Badge tone="positive">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                              Live
                            </Badge>
                          ) : (
                            <Badge tone="neutral">
                              {status.label === "Completed" && (
                                <CheckCircle weight="fill" className="h-3.5 w-3.5 text-[#52525B]" />
                              )}
                              {status.label}
                            </Badge>
                          )}
                          {camp.isLaunchPartner ? (
                            <Badge tone="ink">Verified Partner</Badge>
                          ) : (
                            <Badge tone="outline">Community</Badge>
                          )}
                          <Badge tone="outline">
                            {camp.verificationMode === "voucher"
                              ? "Cashback voucher"
                              : camp.verificationMode === "manual"
                                ? "Manual review"
                                : "Instant auto-pay"}
                          </Badge>
                          {camp.requireSelfHuman && (
                            <Badge tone="ink">
                              Self human-verified{camp.selfMinAge ? ` · ${camp.selfMinAge}+` : ""}
                            </Badge>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <span className="font-mono font-medium text-[#0A0A0C]">
                              {camp.corridor}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{camp.partnerName}</span>
                          </span>
                          <span className="hidden sm:inline">({camp.partnerLocation})</span>
                        </div>

                        <h2
                          className={cn(
                            "mt-2 text-[17px] font-medium tracking-[-0.02em] sm:text-[18px]",
                            isClosed ? "text-[#3F3F46]" : "text-[#0A0A0C]"
                          )}
                        >
                          {camp.title}
                        </h2>
                        <p className="mt-1.5 max-w-[66ch] text-[13.5px] leading-[1.6] text-[#52525B]">
                          {camp.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:w-64 lg:flex-col lg:items-stretch">
                      <div className="vire-well min-w-0 space-y-2 rounded-xl px-4 py-3 sm:min-w-[230px] sm:flex-1 lg:min-w-0 lg:flex-none">
                        <div className="flex items-center justify-between gap-3 text-[12px]">
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-[#71717A]">
                            <TokenIcon symbol="USDT" size={14} />
                            {isClosed ? "Disbursed" : "Remaining"}
                          </span>
                          <span className="whitespace-nowrap font-mono font-medium text-[#0A0A0C] tabular-nums">
                            ${isClosed ? disbursedFormatted : camp.remainingUsdtFormatted}
                            <span className="font-normal text-[#71717A]">
                              {" "}
                              / ${camp.budgetUsdtFormatted}
                            </span>
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-black/[0.08]">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              isClosed ? "bg-[#A1A1AA]" : "bg-[#0A0A0C]"
                            )}
                            style={{ width: `${isClosed ? 100 : remainingPct}%` }}
                          />
                        </div>
                      </div>

                      <Link
                        href={`/c/${encodeURIComponent(camp.slug)}`}
                        className={buttonVariants({
                          variant: isClosed
                            ? "secondary"
                            : camp.isLaunchPartner
                              ? "primary"
                              : "secondary",
                          size: "md",
                          className: "h-11 w-full sm:w-auto sm:shrink-0 sm:px-6 lg:h-10 lg:w-full",
                        })}
                      >
                        {isClosed
                          ? "View campaign"
                          : camp.verificationMode === "voucher"
                            ? "Claim cashback"
                            : "Submit work"}
                        <ArrowRight weight="bold" className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Task & reward divider row */}
                <div
                  className={cn(
                    "grid grid-cols-1 divide-y divide-black/[0.06] border-t border-black/[0.06] md:divide-x md:divide-y-0",
                    camp.stages.length === 1
                      ? "md:grid-cols-1"
                      : camp.stages.length === 2
                        ? "md:grid-cols-2"
                        : "md:grid-cols-3"
                  )}
                >
                  {camp.stages.map((st) => (
                    <Link
                      key={st.stageIndex}
                      href={
                        isClosed
                          ? `/c/${encodeURIComponent(camp.slug)}`
                          : `/claim?campaign=${encodeURIComponent(camp.slug)}&stage=${st.stageIndex}`
                      }
                      className="group flex flex-col justify-between p-5 transition-colors hover:bg-[#FAFAFB]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 font-mono text-[11.5px]">
                          <span className="text-[#A1A1AA]">
                            {camp.stages.length === 1 ? "VERIFIED FCFS" : `STAGE 0${st.stageIndex}`}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 font-medium tabular-nums",
                              isClosed ? "text-[#52525B]" : "text-[#0A0A0C]"
                            )}
                          >
                            <TokenIcon symbol={camp.corridor} size={15} />
                            {st.rewardLocalFormatted} {camp.corridor}
                          </span>
                        </div>
                        <h3
                          className={cn(
                            "mt-2 text-[14px] font-medium group-hover:underline",
                            isClosed ? "text-[#3F3F46]" : "text-[#0A0A0C]"
                          )}
                        >
                          {st.title.replace(/^Stage \d+\s*[—-]\s*/i, "")}
                        </h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-[#71717A]">
                          {st.instructions}
                        </p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#A1A1AA]">
                        <span>
                          {camp.maxPayoutsPerRecipient === 1
                            ? "1 claim per person · first-come, first-served"
                            : st.cooldownHours === 0
                              ? "Immediate entry"
                              : `${st.cooldownHours}h cooldown after Stage ${st.stageIndex - 1}`}
                        </span>
                        <span
                          className={
                            status.isOngoing
                              ? "font-medium text-[#0A0A0C]"
                              : "font-medium text-[#71717A]"
                          }
                        >
                          {status.detailLabel}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Plain-English limits strip */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-black/[0.06] bg-[#FAFAFB] px-6 py-2.5 font-mono text-[11.5px] text-[#71717A] tabular-nums">
                  <span className="font-medium text-[#0A0A0C]">Rules</span>
                  <span>
                    {camp.maxPayoutsPerRecipient === 1
                      ? "1 payout per person (FCFS)"
                      : `Max ${camp.maxPayoutsPerRecipient} payouts/person`}
                  </span>
                  <span>Up to ${camp.maxPerPayoutUsdtFormatted}/payout</span>
                  <span>${camp.dailyLimitUsdtFormatted}/day cap</span>
                  <span>{(camp.maxSpreadBps / 100).toFixed(1).replace(/\.0$/, "")}% max FX spread</span>
                  {camp.requireSelfHuman && (
                    <span className="font-medium text-[#0A0A0C]">
                      Self 1-per-human{camp.selfMinAge ? ` (${camp.selfMinAge}+)` : ""}
                    </span>
                  )}
                  {camp.verificationMode === "voucher" && (camp.verifiedGmvLocal ?? 0) > 0 && (
                    <span className="font-medium text-[#15803D]">
                      Verified sales: {Math.round(camp.verifiedGmvLocal!).toLocaleString("en-US")}{" "}
                      {camp.corridor.replace(/^[cw]/, "")}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}

          {/* Multi-currency campaign launch strip */}
          <Card className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <TokenStack symbols={["wBRL", "IDRX", "wCOP", "wMXN"]} size={20} />
                <h2 className="text-[14.5px] font-medium text-[#0A0A0C]">
                  Launch a campaign in any supported currency
                </h2>
              </div>
              <p className="max-w-[56ch] text-[13px] text-[#71717A]">
                Brands and teams can fund automated local-currency payout campaigns in{" "}
                <span className="font-mono text-[#0A0A0C]">
                  cNGN, IDRX, wARS, wBRL, wCOP, or wMXN
                </span>
                .
              </p>
            </div>
            <Link href="/create" className={buttonVariants({ variant: "primary", size: "md" })}>
              Launch a campaign
              <ArrowRight weight="bold" className="h-3.5 w-3.5" />
            </Link>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-56 w-full" />
        </div>
      }
    >
      <CampaignsInner />
    </Suspense>
  );
}
