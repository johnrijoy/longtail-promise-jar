// Keeper (DRY RUN, against a mock jar). It signs and sends nothing.
//
//   npm run keeper -- <watched-wallet> '<rule-json>' <startISO> <deadlineISO> [nowISO] [windowSecs]
//   npm run keeper -- sample            # the made-up sample wallet, a 30-day replay; no key needed
//
// What it does: builds the mock jar the program would hold (lib/jar.ts: Active, created at start,
// 48 h dispute window by default), loads the watched wallet's trades from CoinGecko, and asks
// lib/keeper.ts what to send at `now`. It prints the decision, and if it is report_broken, shows that
// the program's checks would accept it.
//
// Once the program is on devnet (docs/TASKS.md, "Keeper"):
//   1. list Active jars with getProgramAccounts on the promise_jar program
//   2. look up each jar's promise by its rule_hash
//   3. same decide() call; send report_broken / settle_broken / settle_kept signed with KEEPER_KEYPAIR_PATH

import * as J from "../lib/jar";
import { decide } from "../lib/keeper";
import type { PromiseRule } from "../lib/rules";
import { ruleText } from "../lib/rules";
import { SAMPLE_WALLET } from "../lib/sample";
import { loadWallet, poolAges } from "../lib/wallet-data";

try {
  process.loadEnvFile(new URL("../../.env", import.meta.url));
} catch {
  /* no .env: the client falls back to cached/sample data */
}

const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

async function main() {
  let args = process.argv.slice(2);
  if (args[0] === "sample") {
    args = [SAMPLE_WALLET, '{"id":"no-newborns","minAgeHours":24}', "2026-11-18T00:00:00Z", "2026-12-10T00:00:00Z", "2026-12-10T00:00:00Z"];
  }
  const [watched, ruleJson, startIso, deadlineIso, nowIso, windowArg] = args;
  if (!watched || !ruleJson || !startIso || !deadlineIso) {
    console.error("usage: npm run keeper -- <wallet> '<rule-json>' <startISO> <deadlineISO> [nowISO] [windowSecs]");
    console.error("   or: npm run keeper -- sample");
    process.exit(2);
  }
  const rule = JSON.parse(ruleJson) as PromiseRule;
  const now = nowIso ? unix(nowIso) : Math.floor(Date.now() / 1000);
  const created = unix(startIso);
  const jar = J.accept(
    J.create(
      {
        promiser: "promiser",
        witness: "witness",
        keeper: "keeper",
        jarId: 1,
        ruleHash: "(dry run)",
        watched,
        deadline: unix(deadlineIso),
        disputeWindowSecs: windowArg ? Number(windowArg) : J.DEFAULT_DISPUTE_WINDOW_SECS,
        stakeLamports: 10_000_000,
      },
      created - 1, // so "now" checks in create() don't block a past (replay) period
    ),
    "witness",
    created - 1,
  );

  const w = await loadWallet(watched, rule.id === "no-newborns" ? undefined : 0);
  const d = decide(jar, rule, w.trades, poolAges(w.pools), now);

  console.log(`promise: "${ruleText(rule)}"  ${startIso} -> ${deadlineIso}  (now ${new Date(now * 1000).toISOString()})`);
  console.log(`data: ${w.trades.length} trades${w.sources.some((s) => s.sample) ? " (MADE-UP sample data)" : ""} from ${w.sources[0].endpoint}`);
  if (d.action === "report_broken") {
    console.log(`BROKEN: ${d.violation.detail} at ${d.violation.trade.time.toISOString()}`);
    const after = J.reportBroken(jar, "keeper", d.txSig, d.tradeTs, now);
    console.log(`DRY RUN: would send report_broken(tx_sig=${d.txSig}, trade_ts=${d.tradeTs}); program checks pass -> ${after.state}`);
    console.log(`         then settle_broken after ${after.disputeWindowSecs / 3600} h unless the promiser disputes`);
  } else {
    console.log(`${d.action.toUpperCase()}: ${d.reason}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
