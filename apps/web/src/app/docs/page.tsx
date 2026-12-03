import {
  ALL_CORRIDORS,
  CELO_CONTRACTS,
  CELO_MAINNET_CHAIN_ID,
  CELO_TOKENS,
  CORRIDORS,
  celoscanAddressUrl,
} from "@vire/shared";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { DocsToc, type DocsSectionItem } from "@/components/docs-toc";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { TokenIcon } from "@/components/ui/token-icon";
import {
  getAgentAddress,
  getAgentIdBigInt,
  getAppUrl,
  getAttributionCode,
  getSelfAgentIdBigInt,
  getVaultAddress,
} from "@/lib/runtime";
import { getX402PayToAddress } from "@/lib/x402";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Technical reference for campaign owners, AI agent builders, and smart contract auditors integrating Vire on Celo Mainnet.",
  alternates: { canonical: "/docs" },
};

const SECTIONS: readonly DocsSectionItem[] = [
  { id: "overview", num: "01", label: "Protocol overview" },
  { id: "modes", num: "02", label: "Campaign modes" },
  { id: "settlement", num: "03", label: "Settlement lifecycle" },
  { id: "vault", num: "04", label: "Vault & safety rails" },
  { id: "corridors", num: "05", label: "Corridors & cash-out" },
  { id: "x402", num: "06", label: "x402 API & AI agents" },
  { id: "contracts", num: "07", label: "Mainnet contracts" },
] as const;

const RESOURCE_PILLS = [
  { label: "llms.txt", href: "/llms.txt" },
  { label: "agent-card.json", href: "/api/agent-card.json" },
  { label: "proof", href: "/api/proof" },
  { label: "self/status", href: "/api/self/status" },
  { label: "corridors/live", href: "/api/corridors/live" },
  { label: "vault", href: "/api/vault" },
] as const;

export default function DocsPage() {
  const baseUrl = getAppUrl();
  const vaultAddress = getVaultAddress() ?? "0x8969060F1605A6C351210323169Efb226667b26f";
  const agentAddress = getAgentAddress() ?? "0x8ba43426D57E55C51c4fe7C4F8a68Df3bf008089";
  const x402PayTo = getX402PayToAddress() ?? "0xA7A58893e8e57ac028B497A7ecAf59e0c089D216";
  const erc8004Id = getAgentIdBigInt()?.toString() ?? "10116";
  const selfAgentId = getSelfAgentIdBigInt()?.toString() ?? "239";
  const attributionCode = getAttributionCode();

  const curlProbeSnippet = `curl -i -X POST ${baseUrl}/api/x402/verify \\
  -H "Content-Type: application/json" \\
  -d '{
    "deliverableUrl": "https://github.com/eugenennamdi/Vire",
    "deliverableType": "qa_bug",
    "criteria": "Valid technical submission with reproducible steps",
    "corridor": "cNGN",
    "rewardLocalHuman": "3000"
  }'`;

  const x402ClientSnippet = `import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const client = new x402Client();
client.setSpendControls({ maxAmountPerPayment: "$1" });
client.register(
  "eip155:42220",
  new ExactEvmScheme(privateKeyToAccount(process.env.BUYER_KEY as \`0x\${string}\`))
);

const payFetch = wrapFetchWithPayment(fetch, client);
const res = await payFetch("${baseUrl}/api/x402/verify", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    deliverableUrl: "https://github.com/org/repo/pull/12",
    deliverableType: "qa_bug",
    criteria: "Reproducible bug report with environment details",
    corridor: "cNGN",
    rewardLocalHuman: "3000",
  }),
});
const { attestation, signature } = await res.json();`;

  const apiEndpoints = [
    {
      method: "GET",
      path: "/api/proof",
      desc: "Single machine-readable proof manifest: VireVault solvency, ERC-8004 reputation, Self Agent ID, corridors, settlements, paid @celo/buy receipts, and x402 inflows.",
    },
    {
      method: "GET",
      path: "/api/corridors/live",
      desc: "Live Textile FX v2 exact-output quotes, implied FX rates, and maker liquidity across cNGN, IDRX, wARS, wBRL, wMXN, and wCOP.",
    },
    {
      method: "GET",
      path: "/api/campaigns",
      desc: "Public campaign directory merged with live on-chain VireVault v2 remaining budgets, daily limits, and open spots.",
    },
    {
      method: "GET",
      path: "/api/ledger",
      desc: "Complete public audit ledger of settled payouts, blocked claims, autonomous @celo/buy calls, and x402 inflows.",
    },
    {
      method: "GET",
      path: "/api/vault",
      desc: "Live on-chain VireVault v2 solvency check confirming USDT.balanceOf(vault) equals sum of committed campaign budgets.",
    },
    {
      method: "GET",
      path: "/api/agent-card.json",
      desc: "ERC-8004 and Self Agent ID discovery card (also mirrored at /.well-known/agent-card.json and /llms.txt).",
    },
    {
      method: "GET",
      path: "/api/self/status",
      desc: "Read-only Celo Mainnet SelfAgentRegistry check (?wallet=0x..., defaults to Vire Agent #239): verifies isProofFresh, Self provider provenance, age threshold (18+/21+), and zero-PII human tag.",
    },
    {
      method: "POST",
      path: "/api/x402/verify",
      desc: "HTTP 402 paid oracle ($0.05 USDT or cNGN on Celo): verifies a deliverable URL, fetches a live Textile FX quote, and returns an agent-signed attestation. Append ?requireSelf=true (and optional &minAge=18|21) to enforce signed Self Agent ID proof-of-human headers before x402 settlement.",
    },
    {
      method: "POST",
      path: "/api/x402/campaigns",
      desc: "HTTP 402 paid endpoint for AI agents to programmatically publish a campaign specification ready for VireVault funding.",
    },
  ] as const;

  const contractRows: Array<{
    name: string;
    address: string;
    explorerHref: string;
    notes: string;
    symbol?: "USDT" | "USDC";
  }> = [
    {
      name: "VireVault v2",
      address: vaultAddress,
      explorerHref: celoscanAddressUrl(vaultAddress),
      notes: "Non-custodial USDT treasury · creator withdrawal custody · on-chain caps",
    },
    {
      name: "Settlement Agent EOA",
      address: agentAddress,
      explorerHref: celoscanAddressUrl(agentAddress),
      notes: `ERC-8004 owner (#${erc8004Id}) · executes RFQ swaps, payouts, and rollbacks`,
    },
    {
      name: "x402 PayTo Treasury",
      address: x402PayTo,
      explorerHref: celoscanAddressUrl(x402PayTo),
      notes: "Receives $0.05 x402 API revenue on Celo Mainnet",
    },
    {
      name: "Textile LimitOrderReactor",
      address: CELO_CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR),
      notes: "Allowlisted Textile FX v2 exact-output RFQ reactor",
    },
    {
      name: "Textile VaultOrderExecutor",
      address: CELO_CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR),
      notes: "Allowlisted Textile FX v2 vault executor",
    },
    {
      name: "Permit2",
      address: CELO_CONTRACTS.PERMIT2,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.PERMIT2),
      notes: "Canonical Permit2 router for cNGN and wFIAT x402 settlements",
    },
    {
      name: `ERC-8004 Identity (#${erc8004Id})`,
      address: CELO_CONTRACTS.ERC8004_IDENTITY_REGISTRY,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.ERC8004_IDENTITY_REGISTRY),
      notes: `On-chain agent identity NFT #${erc8004Id}`,
    },
    {
      name: "ERC-8004 Reputation",
      address: CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY),
      notes: "Stores recipient-signed giveFeedback() ratings (tag: settlement)",
    },
    {
      name: `Self Agent ID (#${selfAgentId})`,
      address: CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY,
      explorerHref: `https://celoscan.io/nft/${CELO_CONTRACTS.SELF_AGENT_ID_REGISTRY}/${selfAgentId}`,
      notes: "Human-backed passport-verified agent credential",
    },
    {
      name: "USDT (Celo)",
      address: CELO_TOKENS.USDT.address,
      explorerHref: celoscanAddressUrl(CELO_TOKENS.USDT.address),
      notes: "6 decimals · EIP-3009 native · vault settlement reserve",
      symbol: "USDT",
    },
    {
      name: "USDT CIP-64 Fee Adapter",
      address: CELO_CONTRACTS.USDT_FEE_ADAPTER,
      explorerHref: celoscanAddressUrl(CELO_CONTRACTS.USDT_FEE_ADAPTER),
      notes: "Gas-in-USDT adapter for Celo CIP-64 fee currency",
    },
    {
      name: "USDC (Celo)",
      address: CELO_TOKENS.USDC.address,
      explorerHref: celoscanAddressUrl(CELO_TOKENS.USDC.address),
      notes: "6 decimals · EIP-3009 native · supported campaign funding token",
      symbol: "USDC",
    },
  ];

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Header */}
      <header className="vire-enter space-y-5 border-b border-black/[0.06] pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#71717A]">
            <span>Celo Mainnet · Chain {CELO_MAINNET_CHAIN_ID}</span>
            <span className="text-[#D4D4D8]">/</span>
            <span>Protocol Reference</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[13px]">
            <Link
              href="/campaigns"
              className="inline-flex items-center gap-1.5 text-[#52525B] transition-colors hover:text-[#0A0A0C]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Live campaigns
            </Link>
            <Link
              href="/console"
              className="inline-flex items-center gap-1.5 font-medium text-[#0A0A0C] transition-colors hover:text-[#52525B]"
            >
              Developer console
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-[30px] font-medium tracking-[-0.035em] text-[#0A0A0C] sm:text-[36px]">
            Vire Protocol &amp; API Documentation.
          </h1>
          <p className="max-w-[66ch] text-[15px] leading-relaxed text-[#71717A]">
            Technical reference for campaign owners, AI agent builders, and smart contract auditors
            using programmable local-currency payouts on Celo Mainnet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {RESOURCE_PILLS.map((pill) => (
            <a
              key={pill.label}
              href={pill.href}
              target="_blank"
              rel="noreferrer"
              className="vire-pill-surface inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-mono text-[11.5px] text-[#3F3F46] transition-colors hover:text-[#0A0A0C]"
            >
              <span>{pill.label}</span>
              <ArrowUpRight className="h-3 w-3 text-[#71717A]" />
            </a>
          ))}
        </div>
      </header>

      {/* Two-Column Body */}
      <div className="grid gap-10 lg:grid-cols-[216px_minmax(0,1fr)] lg:gap-12">
        <DocsToc sections={SECTIONS} />

        <div className="min-w-0 space-y-16">
          {/* 01 — Protocol overview */}
          <section id="overview" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">01</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                Protocol overview
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                Vire separates treasury custody, work verification, and local FX execution into three
                auditable layers on Celo Mainnet. Merchants and teams fund a non-custodial{" "}
                <span className="font-mono text-[13px] text-[#0A0A0C]">USDT</span> pool once, and
                verified recipients receive exact local stablecoins — with zero seed phrases, zero
                manual FX conversion, and built-in last-mile cash-out.
              </p>
            </div>

            <Card className="overflow-hidden">
              <div className="grid divide-y divide-black/[0.06] md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#A1A1AA]">
                    Layer 1
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Non-custodial treasury
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Campaign budgets live inside{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">VireVault v2</code> in
                    Celo <code className="font-mono text-[12px] text-[#0A0A0C]">USDT</code>. Creators
                    keep unilateral pause, limit-edit, and withdrawal rights over unspent funds.
                  </p>
                </div>

                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#A1A1AA]">
                    Layer 2
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Verification &amp; policy gate
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Every claim passes deterministic replay, cap, and identity checks plus one of
                    three campaign modes (single-use voucher, owner approval, or autonomous AI
                    verification).
                  </p>
                </div>

                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#A1A1AA]">
                    Layer 3
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Atomic Textile FX &amp; x402
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Textile FX v2 runs a competitive market-maker RFQ auction that clears exact local
                    payouts (e.g.{" "}
                    <span className="font-mono text-[12px] text-[#0A0A0C]">10,000 cNGN</span>) in a
                    single atomic transaction with zero counterparty risk. External agents can also
                    buy verification + live FX quotes via{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">HTTP 402</code>.
                  </p>
                </div>
              </div>
            </Card>

            <p className="text-[13.5px] leading-relaxed text-[#52525B]">
              <strong className="font-medium text-[#0A0A0C]">Open Celo FX infrastructure:</strong>{" "}
              Vire connects standardized non-custodial{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">USDT</code> treasury reserves
              (<code className="font-mono text-[12.5px] text-[#0A0A0C]">VireVault v2</code>) with
              live Celo Mainnet local-currency rails — Textile FX,{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">cNGN</code>,{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">IDRX</code>, Ripio{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">wFIAT</code>, and Opera
              MiniPay — for frictionless freelancer payouts and SMB merchant settlement.
            </p>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 02 — Campaign modes */}
          <section id="modes" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">02</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                Three verification modes
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                Campaign creators pick how work or commerce is verified when launching a pool on{" "}
                <Link href="/create" className="text-[#0A0A0C] underline underline-offset-2">
                  /create
                </Link>
                . All three modes share the exact same{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">VireVault</code> spending
                limits and Textile FX settlement engine.
              </p>
            </div>

            <Card className="overflow-hidden">
              <div className="grid divide-y divide-black/[0.06] md:grid-cols-3 md:divide-x md:divide-y-0">
                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#71717A]">
                    Mode · Voucher
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Instant retail cashback
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Merchants generate single-use codes (e.g.{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">SWOT-7K9P-2M4X</code>) in
                    Workspace after confirming an order. Shoppers sign in with Google, email, or
                    MiniPay, enter the code, and get paid in seconds.
                  </p>
                </div>

                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#71717A]">
                    Mode · Manual review
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Owner-approved deliverables
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Contributors submit any proof link (Figma, YouTube, TikTok, Doc, X, GitHub). The
                    campaign owner reviews submissions in{" "}
                    <Link href="/manage" className="text-[#0A0A0C] underline underline-offset-2">
                      Workspace
                    </Link>{" "}
                    and clicks <strong>Approve &amp; Pay</strong> for instant FX settlement.
                  </p>
                </div>

                <div className="space-y-2 p-5">
                  <div className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#71717A]">
                    Mode · Auto-AI
                  </div>
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Autonomous verification
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Vire fetches public GitHub PRs/issues or X posts (using paid{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">@celo/buy</code> data
                    calls), scores the submission against your rubric, and settles automatically when
                    it clears <code className="font-mono text-[12px] text-[#0A0A0C]">minPassScore</code>.
                  </p>
                </div>
              </div>
            </Card>

            <p className="text-[13.5px] leading-relaxed text-[#52525B]">
              <strong className="font-medium text-[#0A0A0C]">
                Anti-replay, self-claim &amp; opt-in Self Proof-of-Human Sybil gate:
              </strong>{" "}
              Every deliverable URL or voucher code is hashed into a{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">bytes32 deliverableHash</code>{" "}
              enforced directly inside{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">VireVault</code>. Duplicate
              claims revert on-chain, campaign creators cannot claim their own pools, and campaign
              owners can optionally enable{" "}
              <strong className="font-medium text-[#0A0A0C]">Self Proof-of-Human</strong> (with
              optional <code className="font-mono text-[12.5px] text-[#0A0A0C]">18+</code> /{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">21+</code> ZK age gate) to
              verify live freshness on Celo&apos;s{" "}
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">SelfAgentRegistry</code> and
              enforce 1 payout per unique human across wallets &amp; agents using an app-scoped
              nullifier hash — with zero PII stored.
            </p>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 03 — Settlement lifecycle */}
          <section id="settlement" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">03</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                Settlement &amp; rollback lifecycle
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                Every payout produces an auditable chain of Celo Mainnet transactions visible in the{" "}
                <Link href="/ledger" className="text-[#0A0A0C] underline underline-offset-2">
                  Public ledger
                </Link>
                . If an external market-maker quote expires mid-flight, funds are refunded back to the
                vault automatically.
              </p>
            </div>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="whitespace-nowrap px-5 py-3.5">Phase</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Actor</th>
                      <th className="px-5 py-3.5">On-chain action &amp; guarantee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {[
                      {
                        phase: "01 · QUOTE",
                        actor: "Settlement Agent",
                        detail:
                          "Requests an exact-output Textile FX v2 RFQ for the target local amount (falling back to live /rfq/levels if preview times out) and verifies vault budget + spread bounds.",
                      },
                      {
                        phase: "02 · RELEASE",
                        actor: "VireVault.releaseForSettlement",
                        detail:
                          "Atomically checks campaign active status, remainingBudget, maxPerPayoutUsdt, dailyLimitUsdt, maxPayoutsPerRecipient, and unused deliverableHash before releasing exact USDT.",
                      },
                      {
                        phase: "03 · FX FILL",
                        actor: "Textile LimitOrderReactor",
                        detail:
                          "Executes the firm RFQ swap from USDT into exact local stablecoin against allowlisted Textile FX v2 settlement contracts only.",
                      },
                      {
                        phase: "04 · PAYOUT",
                        actor: "Agent EOA + VireVault",
                        detail:
                          "Transfers exact local tokens to the recipient wallet, sponsors 0.25 CELO launch gas on first payout, records an immutable SettlementReceipt on VireVault, and logs a paid chainstack.celo @celo/buy verification check.",
                      },
                      {
                        phase: "ROLLBACK",
                        actor: "VireVault.refundUnusedUsdt",
                        detail:
                          "If the firm FX quote expires or reverts after vault release, 100% of released USDT is returned to the campaign balance and usedDeliverableHashes is cleared so the claim can safely retry.",
                      },
                    ].map((row) => (
                      <tr key={row.phase} className="align-top">
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-[12px] font-medium text-[#0A0A0C]">
                          {row.phase}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-mono text-[12px] text-[#52525B]">
                          {row.actor}
                        </td>
                        <td className="px-5 py-4 leading-relaxed text-[#52525B]">{row.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <p className="text-[13.5px] leading-relaxed text-[#52525B]">
              <strong className="font-medium text-[#0A0A0C]">Concurrency &amp; nonce serialization:</strong>{" "}
              All settlement agent EOA transactions (voucher claims, auto-AI claims, manual approvals,
              and gas top-ups) acquire a distributed database lease (
              <code className="font-mono text-[12.5px] text-[#0A0A0C]">withSettlementAgentLock</code>
              ) across serverless instances so simultaneous approvals never collide on EOA nonces.
            </p>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 04 — Vault & safety rails */}
          <section id="vault" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">04</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                VireVault v2 safety rails &amp; verifiable identity
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                The settlement agent can only move funds inside the hard per-payout, daily, and
                per-recipient caps written to Celo Mainnet by the campaign creator. It can never drain
                a pool or withdraw creator capital.
              </p>
            </div>

            {/* Invariant / Formula Stack Card */}
            <Card className="divide-y divide-black/[0.06] overflow-hidden">
              <div className="space-y-1.5 p-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#A1A1AA]">
                  Strict vault solvency invariant (live at /api/vault)
                </div>
                <div className="overflow-x-auto font-mono text-[13px] text-[#0A0A0C]">
                  USDT.balanceOf(VireVault) == Σ remainingBudgetUsdt(campaign_i)
                </div>
              </div>
              <div className="space-y-1.5 p-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#A1A1AA]">
                  Exact-output release bound
                </div>
                <div className="overflow-x-auto font-mono text-[13px] text-[#0A0A0C]">
                  takerPaysUsdt &lt;= min(maxPerPayoutUsdt, dailyLimitUsdt − dailySpentUsdt,
                  remainingBudgetUsdt)
                </div>
              </div>
              <div className="space-y-1.5 p-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#A1A1AA]">
                  Autonomous x402 API economics
                </div>
                <div className="overflow-x-auto font-mono text-[13px] text-[#0A0A0C]">
                  x402 verify price ($0.05 USDT) covers @celo/buy data ($0.005–$0.01) + inference
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="grid divide-y divide-black/[0.06] md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="space-y-2 p-5">
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Creator custody guarantees
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Only the campaign creator wallet can call{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">withdrawUnused()</code>,{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">topUpCampaign()</code>,{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">setCampaignActive()</code>,{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">updateCampaignLimits()</code>
                    , or{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">
                      transferCampaignCreator()
                    </code>{" "}
                    to hand custody to a team Safe multisig.
                  </p>
                </div>

                <div className="space-y-2 p-5">
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    ERC-8004, Self Agent ID &amp; ERC-8021
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Vire operates as registered ERC-8004 Agent{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">#{erc8004Id}</code>{" "}
                    (recipient-rated on-chain via{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">giveFeedback()</code>) and
                    passport-verified Self Agent ID{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">#{selfAgentId}</code>.
                    Transactions append ERC-8021 attribution suffix{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">{attributionCode}</code>{" "}
                    (safely omitted on{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">wBRL</code>{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">transfer()</code>, whose
                    proxy rejects extra trailing bytes).
                  </p>
                </div>
              </div>
            </Card>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 05 — Corridors & cash-out */}
          <section id="corridors" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">05</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                Textile FX v2 corridors &amp; local cash-out
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                Vire supports all six Celo Mainnet local stablecoin corridors routed through Textile
                FX v2 across Africa, Southeast Asia, and Latin America. Token decimals vary per
                corridor — always scale using the canonical registry in{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">@vire/shared</code> rather
                than assuming 18 decimals.
              </p>
            </div>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="whitespace-nowrap px-5 py-3.5">Corridor</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Region</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Decimals</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Celo Mainnet Address</th>
                      <th className="px-5 py-3.5">Settlement Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {ALL_CORRIDORS.map((sym) => {
                      const c = CORRIDORS[sym];
                      const t = CELO_TOKENS[sym];
                      return (
                        <tr key={sym} className="hover:bg-[#FAFAFB]">
                          <td className="whitespace-nowrap px-5 py-3.5 font-medium text-[#0A0A0C]">
                            <span className="inline-flex items-center gap-2">
                              <TokenIcon symbol={sym} size={18} />
                              <span>{sym}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-[#52525B]">
                            {c.countryName} · {c.region}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-[12px] text-[#0A0A0C] tabular-nums">
                            {t.decimals}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <div className="inline-flex items-center gap-2">
                              <a
                                href={celoscanAddressUrl(t.address)}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono text-[12px] text-[#0A0A0C] hover:underline"
                              >
                                {t.address.slice(0, 10)}…{t.address.slice(-6)}
                              </a>
                              <CopyButton value={t.address} toastMessage={`${sym} address copied`} />
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-[12.5px] text-[#52525B]">{t.notes}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="grid divide-y divide-black/[0.06] md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="space-y-2 p-5">
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Zero-friction recipient onboarding
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    Recipients can sign in with Google, email (Privy embedded Celo wallet), or
                    connect Opera MiniPay directly. First-time paid recipients automatically receive{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">0.25 CELO</code> launch
                    gas so conversions, transfers, and on-chain ratings never stall on gas.
                  </p>
                </div>
                <div className="space-y-2 p-5">
                  <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                    Built-in Convert to USDT &amp; MiniPay send
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#52525B]">
                    From the post-payout receipt or top-right wallet menu, recipients can convert any
                    supported local stablecoin back to Celo{" "}
                    <code className="font-mono text-[12px] text-[#0A0A0C]">USDT</code> via Textile FX
                    v2 (with automatic exact-output rounding fallback) and send straight to MiniPay or
                    local bank/exchange rails.
                  </p>
                </div>
              </div>
            </Card>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 06 — x402 API & AI agents */}
          <section id="x402" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">06</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                x402 paid API &amp; AI agent integration
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                External apps, bounty bots, and autonomous agents can consume Vire&apos;s verification
                + live FX oracle per request over{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">HTTP 402</code> — no API keys,
                no subscriptions, and gasless{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">EIP-3009</code> /{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">Permit2</code> settlement via
                the Celo x402 facilitator.
              </p>
            </div>

            {/* 3-Column x402 Summary Strip */}
            <Card className="overflow-hidden">
              <div className="grid divide-y divide-black/[0.06] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-5">
                  <div className="font-mono text-[22px] font-normal tracking-[-0.03em] text-[#0A0A0C] tabular-nums">
                    $0.05 USDT
                  </div>
                  <div className="mt-1 text-[12.5px] text-[#71717A]">
                    Per verification + live FX quote (or cNGN via Permit2)
                  </div>
                </div>
                <div className="p-5">
                  <div className="font-mono text-[22px] font-normal tracking-[-0.03em] text-[#0A0A0C]">
                    Gasless
                  </div>
                  <div className="mt-1 text-[12.5px] text-[#71717A]">
                    EIP-3009 signature settled on Celo by x402 facilitator
                  </div>
                </div>
                <div className="p-5">
                  <div className="font-mono text-[22px] font-normal tracking-[-0.03em] text-[#0A0A0C]">
                    Signed
                  </div>
                  <div className="mt-1 text-[12.5px] text-[#71717A]">
                    Returned with Agent #{erc8004Id} cryptographic attestation
                  </div>
                </div>
              </div>
            </Card>

            {/* Probe + Client Code Blocks */}
            <div className="grid gap-4">
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FAFAFB] px-4 py-2.5">
                  <span className="font-mono text-[11.5px] text-[#52525B]">
                    1. Probe the live HTTP 402 challenge (free)
                  </span>
                  <CopyButton value={curlProbeSnippet} label="Copy" toastMessage="curl copied" />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-[#0A0A0C]">
                  <code>{curlProbeSnippet}</code>
                </pre>
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FAFAFB] px-4 py-2.5">
                  <span className="font-mono text-[11.5px] text-[#52525B]">
                    2. Pay &amp; call programmatically with @x402/fetch
                  </span>
                  <CopyButton
                    value={x402ClientSnippet}
                    label="Copy"
                    toastMessage="TypeScript example copied"
                  />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-[#0A0A0C]">
                  <code>{x402ClientSnippet}</code>
                </pre>
              </Card>
            </div>

            {/* Public & Paid API Reference List */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium text-[#0A0A0C]">
                  HTTP API &amp; machine-readable endpoints ({baseUrl})
                </h3>
                <Link
                  href="/console"
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0A0A0C] hover:underline"
                >
                  Test live in Developer console
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <Card className="divide-y divide-black/[0.06] overflow-hidden">
                {apiEndpoints.map((ep) => (
                  <div
                    key={ep.path}
                    className="grid gap-2 px-5 py-3.5 sm:grid-cols-[230px_minmax(0,1fr)] sm:items-baseline sm:gap-4"
                  >
                    <div className="flex items-center gap-2 font-mono text-[12px]">
                      <span
                        className={
                          ep.method === "POST"
                            ? "rounded bg-[#0A0A0C] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                            : "rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#3F3F46]"
                        }
                      >
                        {ep.method}
                      </span>
                      <span className="font-medium text-[#0A0A0C]">{ep.path}</span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[#52525B]">{ep.desc}</p>
                  </div>
                ))}
              </Card>
            </div>
          </section>

          <hr className="border-black/[0.06]" />

          {/* 07 — Mainnet contracts */}
          <section id="contracts" className="scroll-mt-24 space-y-5">
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-[#A1A1AA]">07</div>
              <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0A0A0C]">
                Verified mainnet contracts &amp; dependencies
              </h2>
              <p className="max-w-[68ch] text-[14.5px] leading-relaxed text-[#52525B]">
                Every contract, identity registry, and settlement router below is live on Celo
                Mainnet (Chain ID {CELO_MAINNET_CHAIN_ID}). Run{" "}
                <code className="font-mono text-[13px] text-[#0A0A0C]">pnpm verify:mainnet</code> in
                the repository for a zero-key live verification.
              </p>
            </div>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-black/[0.06] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#71717A]">
                    <tr>
                      <th className="whitespace-nowrap px-5 py-3.5">Contract</th>
                      <th className="whitespace-nowrap px-5 py-3.5">Mainnet Address</th>
                      <th className="px-5 py-3.5">Verification &amp; Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.055]">
                    {contractRows.map((row) => (
                      <tr key={row.name} className="hover:bg-[#FAFAFB]">
                        <td className="whitespace-nowrap px-5 py-3.5 font-medium text-[#0A0A0C]">
                          <span className="inline-flex items-center gap-2">
                            {row.symbol && <TokenIcon symbol={row.symbol} size={16} />}
                            <span>{row.name}</span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono text-[12px] text-[#0A0A0C]">
                              {row.address}
                            </span>
                            <CopyButton
                              value={row.address}
                              toastMessage={`${row.name} copied`}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[12.5px] text-[#52525B]">
                          <a
                            href={row.explorerHref}
                            target="_blank"
                            rel="noreferrer"
                            className="mr-2 inline-flex items-center gap-0.5 font-medium text-[#0A0A0C] hover:underline"
                          >
                            Celoscan
                            <ArrowUpRight className="h-3 w-3" />
                          </a>
                          <span>· {row.notes}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <p className="font-mono text-[12px] text-[#71717A]">
              Chain: Celo Mainnet ({CELO_MAINNET_CHAIN_ID}) · Attribution: {attributionCode} ·
              ERC-8004: #{erc8004Id} · Self Agent ID: #{selfAgentId}.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
