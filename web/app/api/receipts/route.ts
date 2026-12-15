// GET /api/receipts?address=<solana wallet>
// Server-side: pulls the wallet's recent trades and pool data from CoinGecko, builds the two receipt
// cards and replays all three rules. Returns every endpoint used, for the "Show the API" toggle.
import "server-only";
import { NextResponse } from "next/server";
import { NotCachedError } from "@/lib/coingecko";
import { bestEarlyCatch, costliestPattern } from "@/lib/receipts";
import { checkRule, DEFAULT_RULES, ruleText, type RuleId } from "@/lib/rules";
import { loadWallet, poolAges } from "@/lib/wallet-data";
import { SOLANA_ADDRESS } from "@/lib/address";

export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address")?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(address)) {
    return NextResponse.json({ error: "That doesn't look like a Solana address." }, { status: 400 });
  }
  try {
    const w = await loadWallet(address);
    const ages = poolAges(w.pools);
    const replay = (Object.keys(DEFAULT_RULES) as RuleId[]).map((id) => ({
      rule: DEFAULT_RULES[id],
      text: ruleText(DEFAULT_RULES[id]),
      violations: checkRule(DEFAULT_RULES[id], w.trades, ages),
    }));
    const t = w.trades;
    return NextResponse.json({
      address,
      sample: w.sources.some((s) => s.sample),
      tradeCount: t.length,
      window: t.length ? { from: t[t.length - 1].time, to: t[0].time } : null,
      earlyCatch: bestEarlyCatch(t, w.pools),
      pattern: costliestPattern(t, w.pools),
      replay,
      poolsChecked: w.pools.size,
      poolsTotal: w.poolsTotal,
      sources: w.sources,
    });
  } catch (e) {
    const notCached = e instanceof NotCachedError;
    return NextResponse.json({ error: (e as Error).message }, { status: notCached ? 404 : 502 });
  }
}
