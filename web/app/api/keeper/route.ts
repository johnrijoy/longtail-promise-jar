// POST /api/keeper  { jar, rule, now }  ->  { decision, sources }
// Runs the keeper's check for the SIMULATED jar in the UI: loads the watched wallet's trades from
// CoinGecko (server-side, key never leaves the server) and decides what the keeper would send.
// It signs and sends nothing. Once the program is on devnet, the keeper reads jars from the chain
// (getProgramAccounts) instead of trusting a jar the browser sends; see scripts/keeper.ts.
import "server-only";
import { NextResponse } from "next/server";
import { NotCachedError } from "@/lib/coingecko";
import type { Jar } from "@/lib/jar";
import { decide } from "@/lib/keeper";
import type { PromiseRule } from "@/lib/rules";
import { loadWallet, poolAges } from "@/lib/wallet-data";
import { SOLANA_ADDRESS } from "@/lib/address";

const RULE_IDS = new Set(["small-bets", "no-newborns", "hold-sol"]);

export async function POST(req: Request) {
  let body: { jar?: Jar; rule?: PromiseRule; now?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 });
  }
  const { jar, rule, now } = body;
  if (!jar || !rule || typeof now !== "number" || !RULE_IDS.has(rule.id) || !SOLANA_ADDRESS.test(jar.watched ?? "")) {
    return NextResponse.json({ error: "Expected { jar, rule, now } with a Solana address in jar.watched." }, { status: 400 });
  }
  try {
    // Pool ages are only needed for No newborns; skip those lookups otherwise (saves credits).
    const w = await loadWallet(jar.watched, rule.id === "no-newborns" ? undefined : 0);
    const decision = decide(jar, rule, w.trades, poolAges(w.pools), now);
    return NextResponse.json({ decision, sample: w.sources.some((s) => s.sample), sources: w.sources });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof NotCachedError ? 404 : 502 });
  }
}
