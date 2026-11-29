import { describe, expect, it } from "vitest";
import {
  buildAttributionDataSuffix,
  buildOfframpPackage,
  CELO_CONTRACTS,
  CELO_TOKENS,
  computeImpliedRateLocalPerUsdt,
  CreateSubmissionRequestSchema,
  DEFAULT_ATTRIBUTION_CODE,
  formatTokenAmount,
  FUNDING_TOKEN_LIST,
  FUNDING_TOKENS,
  getTokenByAddress,
  isAllowedTextileTarget,
  isSafeHttpUrl,
  isTransferSuffixUnsupportedToken,
  parseTeamBlocklist,
  parseTokenAmount,
  PublishCampaignRequestSchema,
  validateAttributionCode,
  X402VerifyRequestSchema,
} from "../src/index.js";

describe("Canonical Celo Mainnet token registry & decimals", () => {
  it("enforces verified decimals for every stablecoin (especially IDRX=2)", () => {
    expect(CELO_TOKENS.USDT.decimals).toBe(6);
    expect(CELO_TOKENS.USDC.decimals).toBe(6);
    expect(CELO_TOKENS.cNGN.decimals).toBe(6);
    expect(CELO_TOKENS.IDRX.decimals).toBe(2);
    expect(CELO_TOKENS.wARS.decimals).toBe(18);
    expect(CELO_TOKENS.wBRL.decimals).toBe(18);
    expect(CELO_TOKENS.wMXN.decimals).toBe(18);
    expect(CELO_TOKENS.wCOP.decimals).toBe(18);
  });

  it("never confuses USD₮ token address with USD₮ FeeCurrency adapter", () => {
    expect(CELO_TOKENS.USDT.address).not.toBe(CELO_CONTRACTS.USDT_FEE_ADAPTER);
    expect(CELO_TOKENS.USDT.feeCurrencyAdapter).toBe(CELO_CONTRACTS.USDT_FEE_ADAPTER);
  });

  it("scales and formats 2-decimal IDRX, 6-decimal cNGN, and 18-decimal wARS accurately", () => {
    // 50,000 IDRX = 5,000,000 atomic units (2 decimals ONLY)
    expect(parseTokenAmount("50000", "IDRX")).toBe(5_000_000n);
    expect(formatTokenAmount("5000000", "IDRX")).toBe("50,000");
    expect(formatTokenAmount("5000075", "IDRX")).toBe("50,000.75");

    // 15,000 cNGN = 15_000_000_000 atomic units (6 decimals)
    expect(parseTokenAmount("15000", "cNGN")).toBe(15_000_000_000n);
    expect(formatTokenAmount("15000000000", "cNGN")).toBe("15,000");

    // 10,000 wARS = 10_000 * 1e18 (18 decimals)
    expect(parseTokenAmount("10000", "wARS")).toBe(10_000n * 10n ** 18n);
    expect(formatTokenAmount(10_000n * 10n ** 18n, "wARS")).toBe("10,000");

    // Implied rate for 50,000 IDRX costing 3.125 USD₮
    const rate = computeImpliedRateLocalPerUsdt(5_000_000n, 3_125_000n, "IDRX");
    expect(rate).toBeCloseTo(16000, 4);
  });

  it("builds valid prefilled Ripio zero-fee URLs and cNGN/IDRX off-ramp packages", () => {
    const recipient = "0x1111111111111111111111111111111111111111" as const;
    const arsPkg = buildOfframpPackage({
      corridor: "wARS",
      atomicAmount: parseTokenAmount("10000", "wARS"),
      recipientAddress: recipient,
    });
    expect(arsPkg.primaryUrl).toBe(
      "https://ramp.ripio.com/?country=AR&chain=42220&token=WARS&amount=10000&address=0x1111111111111111111111111111111111111111"
    );

    const ngnPkg = buildOfframpPackage({
      corridor: "cNGN",
      atomicAmount: parseTokenAmount("15000", "cNGN"),
      recipientAddress: recipient,
    });
    expect(ngnPkg.venues.map((v) => v.name)).toContain("Busha");
    expect(ngnPkg.tokenAddress).toBe(CELO_TOKENS.cNGN.address);

    const idrxPkg = buildOfframpPackage({
      corridor: "IDRX",
      atomicAmount: parseTokenAmount("50000", "IDRX"),
      recipientAddress: recipient,
    });
    expect(idrxPkg.tokenDecimals).toBe(2);
    expect(idrxPkg.humanAmount).toBe("50000");
  });

  it("validates ERC-8021 attribution codes and Textile target allowlist", () => {
    expect(validateAttributionCode(DEFAULT_ATTRIBUTION_CODE)).toBe("celo_55a64f75ba4a");
    expect(() => validateAttributionCode("textile_bad")).toThrow();
    expect(() => validateAttributionCode("tp_reserved")).toThrow();
    expect(() => validateAttributionCode("BAD-UPPER")).toThrow();

    expect(isAllowedTextileTarget(CELO_CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR)).toBe(true);
    expect(isAllowedTextileTarget(CELO_CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR)).toBe(true);
    expect(isAllowedTextileTarget("0x000000000000000000000000000000000000dead")).toBe(false);
  });

  it("exposes all 9 verified Textile FX funding tokens with exact decimals", () => {
    expect(FUNDING_TOKEN_LIST).toEqual([
      "USDT",
      "USDC",
      "CELO",
      "cNGN",
      "wARS",
      "wBRL",
      "wMXN",
      "IDRX",
      "wCOP",
    ]);
    expect(FUNDING_TOKENS.CELO.decimals).toBe(18);
    expect(FUNDING_TOKENS.IDRX.decimals).toBe(2);
    expect(FUNDING_TOKENS.USDT.decimals).toBe(6);
    expect(FUNDING_TOKENS.USDC.decimals).toBe(6);
    expect(FUNDING_TOKENS.cNGN.decimals).toBe(6);
    expect(FUNDING_TOKENS.wCOP.decimals).toBe(18);
  });

  it("validates cashback voucher campaign and single-use voucher submission payloads", () => {
    const camp = PublishCampaignRequestSchema.parse({
      campaignId: "0x" + "a".repeat(64),
      slug: "swot-ember-cashback-2026",
      partnerName: "SWOT Gadgets",
      partnerLocation: "Abeokuta, Nigeria",
      title: "SWOT Gadgets Ember Sales Cashback",
      description: "Order any gadget 150,000 NGN+ and claim 10,000 cNGN instant cashback on Vire.",
      criteria: "Single-use cashback voucher issued after confirmed 150,000 NGN+ SWOT Gadgets order.",
      deliverableType: "cashback_voucher",
      corridor: "cNGN",
      rewardLocalHuman: "10000",
      visibility: "public",
      verificationMode: "voucher",
      autoRules: null,
      maxPayoutsPerRecipient: 1,
    });
    expect(camp.verificationMode).toBe("voucher");
    expect(camp.deliverableType).toBe("cashback_voucher");

    const sub = CreateSubmissionRequestSchema.parse({
      campaignSlug: "swot-ember-cashback-2026",
      contributorWallet: "0x1111111111111111111111111111111111111111",
      voucherCode: "SWOT-7K9P-2M4X",
    });
    expect(sub.voucherCode).toBe("SWOT-7K9P-2M4X");
    expect(sub.deliverableUrl).toBeUndefined();
  });

  it("formats x402 atomic amounts accurately across all 8 canonical Celo tokens", () => {
    expect(formatTokenAmount("50000", "USDT", 4)).toBe("0.05");
    expect(formatTokenAmount("50000", "USDC", 4)).toBe("0.05");
    expect(formatTokenAmount("73000000", "cNGN", 4)).toBe("73");
    expect(formatTokenAmount("50000", "IDRX", 4)).toBe("500");
    expect(formatTokenAmount(parseTokenAmount("0.29", "wBRL"), "wBRL", 4)).toBe("0.29");
    expect(formatTokenAmount(parseTokenAmount("60", "wARS"), "wARS", 4)).toBe("60");
    expect(formatTokenAmount(parseTokenAmount("1", "wMXN"), "wMXN", 4)).toBe("1");
    expect(formatTokenAmount(parseTokenAmount("250", "wCOP"), "wCOP", 4)).toBe("250");
  });

  it("marks only wBRL as transfer-suffix-unsupported across checksummed and lowercase addresses", () => {
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.wBRL.address)).toBe(true);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.wBRL.address.toLowerCase())).toBe(true);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.USDT.address)).toBe(false);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.cNGN.address)).toBe(false);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.IDRX.address)).toBe(false);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.wARS.address)).toBe(false);
    expect(isTransferSuffixUnsupportedToken(CELO_TOKENS.wCOP.address)).toBe(false);
  });

  it("encodes valid browser-safe ERC-8021 schema-0 suffix and rejects invalid code lengths", () => {
    const suffix = buildAttributionDataSuffix(DEFAULT_ATTRIBUTION_CODE);
    expect(suffix.endsWith("0080218021802180218021802180218021")).toBe(true);
    expect(() => buildAttributionDataSuffix("   ")).toThrow(/Invalid attribution code length/i);
    expect(() => buildAttributionDataSuffix("a".repeat(256))).toThrow(/Invalid attribution code length/i);
  });

  it("builds prefilled Ripio zero-fee off-ramp URLs for wBRL, wMXN, and wCOP", () => {
    const recipient = "0x2222222222222222222222222222222222222222" as const;
    const brl = buildOfframpPackage({
      corridor: "wBRL",
      atomicAmount: parseTokenAmount("25", "wBRL"),
      recipientAddress: recipient,
    });
    expect(brl.primaryUrl).toContain("country=BR&chain=42220&token=WBRL&amount=25");

    const mxn = buildOfframpPackage({
      corridor: "wMXN",
      atomicAmount: parseTokenAmount("100", "wMXN"),
      recipientAddress: recipient,
    });
    expect(mxn.primaryUrl).toContain("country=MX&chain=42220&token=WMXN&amount=100");

    const cop = buildOfframpPackage({
      corridor: "wCOP",
      atomicAmount: parseTokenAmount("8000", "wCOP"),
      recipientAddress: recipient,
    });
    expect(cop.primaryUrl).toContain("country=CO&chain=42220&token=WCOP&amount=8000");
  });

  it("returns 0 safely without Infinity/NaN when computing implied FX rate on zero USD₮ debit", () => {
    expect(computeImpliedRateLocalPerUsdt(10_000_000_000n, 0n, "cNGN")).toBe(0);
  });

  it("enforces safe http/https URL validation and rejects dangerous schemes", () => {
    expect(isSafeHttpUrl("https://usevire.xyz/ledger")).toBe(true);
    expect(isSafeHttpUrl("http://example.com/proof")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<b>x</b>")).toBe(false);
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpUrl(null)).toBe(false);
  });

  it("validates X402VerifyRequestSchema across corridors and rejects malformed rewards", () => {
    const ok = X402VerifyRequestSchema.safeParse({
      deliverableUrl: "https://github.com/eugenennamdi/Vire",
      deliverableType: "qa_bug",
      criteria: "Verify repository contains Celo Mainnet contracts and tests",
      corridor: "IDRX",
      rewardLocalHuman: "20000",
    });
    expect(ok.success).toBe(true);

    const badAmount = X402VerifyRequestSchema.safeParse({
      deliverableUrl: "https://github.com/eugenennamdi/Vire",
      deliverableType: "qa_bug",
      criteria: "Verify repository contains Celo Mainnet contracts and tests",
      corridor: "IDRX",
      rewardLocalHuman: "-500",
    });
    expect(badAmount.success).toBe(false);
  });

  it("resolves all 8 Celo token addresses case-insensitively and parses team blocklists", () => {
    for (const token of Object.values(CELO_TOKENS)) {
      expect(getTokenByAddress(token.address.toLowerCase())?.symbol).toBe(token.symbol);
    }
    expect(getTokenByAddress("0x0000000000000000000000000000000000000000")).toBeUndefined();

    const set = parseTeamBlocklist("0xAAaa000000000000000000000000000000000001, not-an-address, 0xBBbb000000000000000000000000000000000002");
    expect(set.size).toBe(2);
    expect(set.has("0xaaaa000000000000000000000000000000000001")).toBe(true);
  });
});
