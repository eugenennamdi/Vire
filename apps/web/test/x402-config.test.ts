import { CELO_TOKENS } from "@vire/shared";
import { describe, expect, it } from "vitest";
import { buildCeloX402RouteConfig } from "../src/lib/x402-config.js";

describe("Celo Mainnet x402 route configuration", () => {
  const payTo = "0x1111111111111111111111111111111111111111" as const;

  it("uses explicit Celo Mainnet token objects + eip2612GasSponsoring for default multi-asset route", () => {
    const cfg = buildCeloX402RouteConfig({
      payTo,
      usdtAtomicAmount: "50000",
      description: "Verify endpoint",
    });

    const accepts = Array.isArray(cfg.accepts) ? cfg.accepts : [cfg.accepts];
    expect(accepts.length).toBe(5); // USDT, USDC, wARS, wBRL, wMXN
    expect(cfg.extensions).toHaveProperty("eip2612GasSponsoring");

    const usdtOption = accepts.find(
      (a) => typeof a.price === "object" && a.price.asset === CELO_TOKENS.USDT.address
    );
    expect(usdtOption).toBeDefined();
    expect(typeof usdtOption?.price).toBe("object");
    if (typeof usdtOption?.price === "object") {
      expect(usdtOption.price.amount).toBe("50000");
      expect(usdtOption.price.extra?.name).toBe("Tether USD");
      expect(usdtOption.price.extra?.version).toBe("1");
    }

    const warsOption = accepts.find(
      (a) => typeof a.price === "object" && a.price.asset === CELO_TOKENS.wARS.address
    );
    expect(warsOption).toBeDefined();
    if (typeof warsOption?.price === "object") {
      expect(warsOption.price.extra?.assetTransferMethod).toBe("permit2");
      expect(warsOption.price.extra?.name).toBe("Peso Argentino");
    }
  });

  it("omits eip2612GasSponsoring on cNGN route per Celo x402 facilitator spec", () => {
    const cfg = buildCeloX402RouteConfig({
      payTo,
      usdtAtomicAmount: "50000",
      description: "Verify endpoint",
      cngnOnly: true,
    });

    expect(cfg.extensions).toBeUndefined();
    const accepts = Array.isArray(cfg.accepts) ? cfg.accepts : [cfg.accepts];
    expect(accepts).toHaveLength(1);
    const opt = accepts[0]!;
    if (typeof opt.price === "object") {
      expect(opt.price.asset).toBe(CELO_TOKENS.cNGN.address);
      expect(opt.price.extra?.assetTransferMethod).toBe("permit2");
    }
  });

  it("never emits bare string prices and binds payTo + eip155:42220 on every payment option", () => {
    const cfg = buildCeloX402RouteConfig({
      payTo,
      usdtAtomicAmount: "250000", // $0.25 USDT
      description: "Campaign creation endpoint",
    });

    const accepts = Array.isArray(cfg.accepts) ? cfg.accepts : [cfg.accepts];
    for (const opt of accepts) {
      expect(opt.network).toBe("eip155:42220");
      expect(opt.payTo).toBe(payTo);
      expect(typeof opt.price).toBe("object");
      if (typeof opt.price === "object") {
        expect(opt.price.asset).toMatch(/^0x[a-fA-F0-9]{40}$/);
        expect(BigInt(opt.price.amount)).toBeGreaterThan(0n);
        expect(opt.price.extra?.name).toBeTruthy();
        expect(opt.price.extra?.version).toBeTruthy();
      }
    }
  });

  it("scales 18-decimal wBRL and wMXN Permit2 routes proportionally for $0.05 and $0.25 prices", () => {
    const cfg5c = buildCeloX402RouteConfig({ payTo, usdtAtomicAmount: "50000", description: "5c" });
    const cfg25c = buildCeloX402RouteConfig({ payTo, usdtAtomicAmount: "250000", description: "25c" });

    const findAmount = (cfg: ReturnType<typeof buildCeloX402RouteConfig>, addr: string) => {
      const list = Array.isArray(cfg.accepts) ? cfg.accepts : [cfg.accepts];
      const hit = list.find((a) => typeof a.price === "object" && a.price.asset === addr);
      if (!hit || typeof hit.price !== "object") throw new Error("missing option");
      return { amount: BigInt(hit.price.amount), method: hit.price.extra?.assetTransferMethod };
    };

    const wbrl5 = findAmount(cfg5c, CELO_TOKENS.wBRL.address);
    const wbrl25 = findAmount(cfg25c, CELO_TOKENS.wBRL.address);
    expect(wbrl5.method).toBe("permit2");
    expect(wbrl25.amount).toBeGreaterThan(wbrl5.amount * 4n);

    const wmxn5 = findAmount(cfg5c, CELO_TOKENS.wMXN.address);
    const wmxn25 = findAmount(cfg25c, CELO_TOKENS.wMXN.address);
    expect(wmxn5.method).toBe("permit2");
    expect(wmxn25.amount).toBe(wmxn5.amount * 5n);
  });

  it("enforces at least 1 cNGN minimum on dust cNGN x402 prices", () => {
    const cfg = buildCeloX402RouteConfig({
      payTo,
      usdtAtomicAmount: "100",
      description: "Dust check",
      cngnOnly: true,
    });
    const accepts = Array.isArray(cfg.accepts) ? cfg.accepts : [cfg.accepts];
    const opt = accepts[0]!;
    if (typeof opt.price === "object") {
      expect(BigInt(opt.price.amount)).toBe(1_000_000n); // 1 cNGN (6 decimals)
    }
  });
});
