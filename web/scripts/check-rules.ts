// Offline check of the rule engine against a saved wallet-trades JSON response.
// Run: npm run check-rules -- <path-to-wallet-trades.json>
// Keep saved responses of real people's wallets OUT of the repo (docs/PLAN.md, honesty rules).

import { readFileSync } from "node:fs";
import type { WalletTrades } from "../lib/coingecko-core";
import { checkHoldSol, checkSmallBets, normalizeTrade } from "../lib/rules";

const file = process.argv[2];
if (!file) {
  console.error("usage: npm run check-rules -- <wallet-trades.json>");
  process.exit(2);
}
const json = JSON.parse(readFileSync(file, "utf8")) as WalletTrades;
const trades = json.data.map((d) => normalizeTrade(d.attributes));
const dexes = [...new Set(trades.map((t) => t.poolDex))];

console.log(`trades: ${trades.length}, buys: ${trades.filter((t) => t.kind === "buy").length}, dexes: ${dexes.join(", ")}`);
console.log(`small-bets ($50) violations: ${checkSmallBets(trades, 50).length}`);
console.log(`hold-sol violations: ${checkHoldSol(trades).length}`);
console.log("no-newborns needs pool ages: run the app or the keeper (it calls /pools/{address}).");
