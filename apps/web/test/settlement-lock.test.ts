import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const tempDir = mkdtempSync(join(tmpdir(), "vire-lock-test-"));
process.env.DATABASE_URL = `file:${join(tempDir, "lock.db")}`;

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("withSettlementAgentLock distributed EOA lease", () => {
  it("strictly serializes concurrent settlements so two simultaneous claims never collide on agent EOA nonces", async () => {
    const { withSettlementAgentLock } = await import("../src/db/index.js");

    let active = 0;
    let peak = 0;
    const events: string[] = [];

    await Promise.all([
      withSettlementAgentLock(
        async () => {
          active += 1;
          peak = Math.max(peak, active);
          events.push("start:1");
          await new Promise((r) => setTimeout(r, 80));
          events.push("end:1");
          active -= 1;
        },
        { pollMs: 15, waitTimeoutMs: 5_000, leaseMs: 5_000 }
      ),
      withSettlementAgentLock(
        async () => {
          active += 1;
          peak = Math.max(peak, active);
          events.push("start:2");
          await new Promise((r) => setTimeout(r, 40));
          events.push("end:2");
          active -= 1;
        },
        { pollMs: 15, waitTimeoutMs: 5_000, leaseMs: 5_000 }
      ),
    ]);

    expect(peak).toBe(1);
    expect(active).toBe(0);
    // Strict non-overlapping execution: whichever starts first finishes before the second starts
    expect(events[0]?.startsWith("start:")).toBe(true);
    expect(events[1]?.startsWith("end:")).toBe(true);
    expect(events[2]?.startsWith("start:")).toBe(true);
    expect(events[3]?.startsWith("end:")).toBe(true);
  });

  it("reclaims an expired lease automatically so a crashed lambda can never deadlock future payouts", async () => {
    const { ensureDatabaseReady, getLibsqlClient, withSettlementAgentLock } = await import("../src/db/index.js");

    await ensureDatabaseReady();
    const client = getLibsqlClient();
    await client.execute({
      sql: "INSERT OR REPLACE INTO settlement_locks (lock_key, owner_id, expires_at) VALUES (?, ?, ?)",
      args: ["vire_settlement_agent_eoa", "crashed-lambda", Date.now() - 10_000],
    });

    const result = await withSettlementAgentLock(async () => "recovered", {
      pollMs: 10,
      waitTimeoutMs: 2_000,
      leaseMs: 5_000,
    });
    expect(result).toBe("recovered");
  });

  it("enforces atomic single-use Self signature replay guard across concurrent requests and prunes expired entries", async () => {
    const { claimSelfReplaySignature } = await import("../src/db/index.js");
    const sigHash = "0x" + "ab".repeat(32);
    const futureExpiry = Date.now() + 60_000;

    // Two concurrent identical requests: exactly ONE claims (false), ONE is blocked as replay (true)
    const [r1, r2] = await Promise.all([
      claimSelfReplaySignature(sigHash, futureExpiry),
      claimSelfReplaySignature(sigHash, futureExpiry),
    ]);
    expect([r1, r2].sort()).toEqual([false, true]);

    // Subsequent replay is always rejected (true)
    expect(await claimSelfReplaySignature(sigHash, futureExpiry)).toBe(true);

    // Expired entry is pruned cleanly and does not accumulate forever
    const expiredHash = "0x" + "cd".repeat(32);
    expect(await claimSelfReplaySignature(expiredHash, Date.now() - 1_000)).toBe(false);
    expect(await claimSelfReplaySignature(expiredHash, Date.now() + 60_000)).toBe(false);
  });
});
