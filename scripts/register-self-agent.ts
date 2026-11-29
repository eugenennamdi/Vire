import { exec } from "node:child_process";
import {
  buildSelfRegistrationLink,
  createCeloPublicClient,
  getSelfAgentIdentity,
  SELF_AGENT_CONFIG,
} from "@vire/celo-infra";
import { CELO_MAINNET_CHAIN_ID, DEFAULT_CELO_RPC_URL } from "@vire/shared";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { loadDotEnv } from "./load-env.js";

loadDotEnv();

async function main() {
  const args = new Set(process.argv.slice(2));
  const checkOnly = args.has("--check");
  const noOpen = args.has("--no-open");
  const wait = args.has("--wait");

  const pk = process.env.VIRE_AGENT_PRIVATE_KEY?.trim();
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    throw new Error("VIRE_AGENT_PRIVATE_KEY (0x + 64 hex chars) is required in .env");
  }

  const account = privateKeyToAccount(pk as Hex);
  const rpcUrl = process.env.CELO_RPC_URL?.trim() || DEFAULT_CELO_RPC_URL;
  const publicClient = createCeloPublicClient({ rpcUrl, chainId: CELO_MAINNET_CHAIN_ID });

  const status = await getSelfAgentIdentity({ publicClient, agentAddress: account.address });
  console.log("Self Agent ID Registry (Celo Mainnet):", SELF_AGENT_CONFIG.registry);
  console.log("Vire Settlement Agent Wallet:         ", status.agentAddress);

  if (status.isVerified && status.agentId > 0n) {
    console.log("\nSelf Agent ID is ALREADY verified on Celo Mainnet!");
    console.log("  Self Agent ID:", status.agentId.toString());
    console.log(
      "  Celoscan NFT: ",
      `https://celoscan.io/nft/${SELF_AGENT_CONFIG.registry}/${status.agentId.toString()}`
    );
    console.log(
      "  Self API:     ",
      `${SELF_AGENT_CONFIG.appUrl}/api/agent/info/${CELO_MAINNET_CHAIN_ID}/${status.agentId.toString()}`
    );
    console.log(`\nAdd to .env & Vercel:\n  VIRE_SELF_AGENT_ID=${status.agentId.toString()}`);
    return;
  }

  if (checkOnly) {
    console.log("\nStatus: NOT YET VERIFIED (nonce:", status.nonce.toString() + ")");
    return;
  }

  const reg = await buildSelfRegistrationLink({ account, nonce: status.nonce });
  console.log("\nGenerated wallet-free Self Agent ID registration link (valid 30 min):");
  console.log("  Expires:", reg.expiresAt);
  console.log("  URL:    ", reg.url);
  console.log("\nSteps:");
  console.log("  1. Open the URL above to view the QR code.");
  console.log("  2. Open the Self app on your phone and scan the QR code with your NFC passport/ID.");
  console.log("  3. Self's hub verifies the ZK proof (only 'over 18' disclosed) and mints the NFT to Vire's agent wallet.");

  if (!noOpen && process.platform === "darwin") {
    exec(`open "${reg.url}"`, () => undefined);
  }

  if (!wait) {
    console.log("\nOnce you complete the scan in the Self app, re-run:\n  pnpm register-self-agent --check");
    return;
  }

  console.log("\nWaiting for onchain Self Agent ID confirmation on Celo Mainnet (up to 30m)...");
  const deadline = Date.now() + 30 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 4_000));
    const latest = await getSelfAgentIdentity({ publicClient, agentAddress: account.address });
    if (latest.isVerified && latest.agentId > 0n) {
      console.log("\nSelf Agent ID Confirmed on Celo Mainnet!");
      console.log("  Self Agent ID:", latest.agentId.toString());
      console.log(
        "  Celoscan NFT: ",
        `https://celoscan.io/nft/${SELF_AGENT_CONFIG.registry}/${latest.agentId.toString()}`
      );
      console.log(
        "  Self API:     ",
        `${SELF_AGENT_CONFIG.appUrl}/api/agent/info/${CELO_MAINNET_CHAIN_ID}/${latest.agentId.toString()}`
      );
      return;
    }
  }
  throw new Error("Timed out waiting for Self Agent ID confirmation.");
}

main().catch((err) => {
  console.error("Self Agent ID registration error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
