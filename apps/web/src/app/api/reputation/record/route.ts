import { CELO_CONTRACTS } from "@vire/shared";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { decodeFunctionData, type Hash } from "viem";
import { z } from "zod";
import { ensureDatabaseReady, getDb, schema } from "@/db";
import { getAgentIdBigInt, getPublicClient } from "@/lib/runtime";
import { verifyWalletSessionCookie, WALLET_SESSION_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

const ERC8004_GIVE_FEEDBACK_ABI = [
  {
    type: "function",
    name: "giveFeedback",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agentId", type: "uint256" },
      { name: "value", type: "int128" },
      { name: "valueDecimals", type: "uint8" },
      { name: "tag1", type: "string" },
      { name: "tag2", type: "string" },
      { name: "endpoint", type: "string" },
      { name: "feedbackURI", type: "string" },
      { name: "feedbackHash", type: "bytes32" },
    ],
    outputs: [],
  },
] as const;

const RecordRatingSchema = z.object({
  submissionId: z.string().min(4).max(128),
  feedbackTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export async function POST(req: NextRequest) {
  await ensureDatabaseReady();

  const session = verifyWalletSessionCookie(req.cookies.get(WALLET_SESSION_COOKIE)?.value);

  const body = await req.json().catch(() => null);
  const parsed = RecordRatingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid rating record" }, { status: 400 });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: schema.settlements.id,
      recipientWallet: schema.settlements.recipientWallet,
      erc8004Rated: schema.settlements.erc8004Rated,
    })
    .from(schema.settlements)
    .where(eq(schema.settlements.submissionId, parsed.data.submissionId))
    .limit(1);

  const settlement = rows[0];
  if (!settlement) {
    return NextResponse.json({ error: "Settlement record not found." }, { status: 404 });
  }
  if (session && settlement.recipientWallet.toLowerCase() !== session.wallet.toLowerCase()) {
    return NextResponse.json(
      { error: "Only the settlement recipient can record ERC-8004 feedback." },
      { status: 403 }
    );
  }
  if (settlement.erc8004Rated) {
    return NextResponse.json({ error: "Feedback already recorded for this settlement." }, { status: 409 });
  }

  const feedbackTxHashLower = parsed.data.feedbackTxHash.toLowerCase();
  const reused = await db
    .select({ id: schema.settlements.id })
    .from(schema.settlements)
    .where(eq(schema.settlements.erc8004FeedbackTxHash, feedbackTxHashLower))
    .limit(1);
  if (reused.length > 0) {
    return NextResponse.json(
      { error: "This feedback transaction has already been recorded." },
      { status: 409 }
    );
  }

  // Verify the feedback transaction on Celo Mainnet before recording it in the public ledger
  // (The confirmed tx from recipientWallet -> ERC8004_REPUTATION_REGISTRY.giveFeedback(agentId, ...)
  // cryptographically proves recipient ownership without forcing an extra off-chain SIWE prompt.)
  try {
    const publicClient = getPublicClient();
    const hash = parsed.data.feedbackTxHash as Hash;
    const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 25_000 });
    const tx = await publicClient.getTransaction({ hash });
    const expectedAgentId = getAgentIdBigInt();
    const decoded = decodeFunctionData({ abi: ERC8004_GIVE_FEEDBACK_ABI, data: tx.input });
    const matchesAgent = expectedAgentId === null || decoded.args[0] === expectedAgentId;
    if (
      receipt.status !== "success" ||
      receipt.from.toLowerCase() !== settlement.recipientWallet.toLowerCase() ||
      receipt.to?.toLowerCase() !== CELO_CONTRACTS.ERC8004_REPUTATION_REGISTRY.toLowerCase() ||
      decoded.functionName !== "giveFeedback" ||
      !matchesAgent
    ) {
      return NextResponse.json(
        { error: "Transaction does not match a valid ERC-8004 feedback call from your wallet." },
        { status: 422 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Unable to confirm ERC-8004 feedback transaction on Celo Mainnet." },
      { status: 422 }
    );
  }

  await db
    .update(schema.settlements)
    .set({
      erc8004Rated: true,
      erc8004FeedbackTxHash: feedbackTxHashLower,
    })
    .where(eq(schema.settlements.submissionId, parsed.data.submissionId));

  return NextResponse.json({ recorded: true });
}
