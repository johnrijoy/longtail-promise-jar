// The two receipt cards, as pure functions (tests: tests/receipts.test.ts).
//   Card 1, best early catch: the buy that has gained the most since, with how old its pool was.
//   Card 2, costliest pattern: of the buys now under water, which rule would have stopped most of them.
//          That rule becomes the suggested promise.
// "Since you bought" compares the trade's price_to_in_usd with the pool's current token price.

import {
  checkRule,
  DEFAULT_RULES,
  ruleText,
  type PromiseRule,
  type RuleId,
  type Trade,
  type Violation,
} from "./rules";
import type { PoolInfo } from "./wallet-data";

export type EarlyCatch = {
  trade: Trade;
  poolName: string;
  ageHoursAtBuy: number | null;
  changePct: number; // e.g. 140 means +140% since the buy
};

export type Pattern = {
  rule: PromiseRule;
  ruleText: string;
  losingBuys: number; // buys now worth less than at the buy
  caughtByRule: number; // of those, how many this rule would have stopped
  estLossUsd: number; // rough: sum of volume x fall, over the caught ones
  examples: Violation[];
};

/** Price change since the buy, in percent, or null if the current price is unknown. */
export function changeSince(t: Trade, pools: Map<string, PoolInfo>): number | null {
  const now = pools.get(t.poolAddress)?.priceUsd[t.toToken];
  if (!now || !t.priceToUsd) return null;
  return (now / t.priceToUsd - 1) * 100;
}

export function bestEarlyCatch(trades: Trade[], pools: Map<string, PoolInfo>): EarlyCatch | null {
  let best: EarlyCatch | null = null;
  for (const t of trades) {
    if (t.kind !== "buy" || t.anomalous) continue;
    const pct = changeSince(t, pools);
    if (pct === null || pct <= 0) continue;
    if (best && pct <= best.changePct) continue;
    const p = pools.get(t.poolAddress)!;
    best = {
      trade: t,
      poolName: p.name,
      ageHoursAtBuy: p.createdAt ? (t.time.getTime() - p.createdAt.getTime()) / 3_600_000 : null,
      changePct: pct,
    };
  }
  return best;
}

export function costliestPattern(trades: Trade[], pools: Map<string, PoolInfo>): Pattern | null {
  const losing = trades.filter((t) => {
    if (t.kind !== "buy" || t.anomalous) return false;
    const pct = changeSince(t, pools);
    return pct !== null && pct < 0;
  });
  if (!losing.length) return null;
  const ages = new Map([...pools].map(([k, v]) => [k, v.createdAt] as const));

  let best: Pattern | null = null;
  for (const id of Object.keys(DEFAULT_RULES) as RuleId[]) {
    const rule = DEFAULT_RULES[id];
    const v = checkRule(rule, losing, ages);
    if (!v.length) continue;
    const estLossUsd = v.reduce((s, x) => s + x.trade.volumeUsd * (-(changeSince(x.trade, pools) ?? 0) / 100), 0);
    const cand: Pattern = {
      rule,
      ruleText: ruleText(rule),
      losingBuys: losing.length,
      caughtByRule: v.length,
      estLossUsd,
      examples: v.slice(0, 3),
    };
    if (!best || cand.caughtByRule > best.caughtByRule || (cand.caughtByRule === best.caughtByRule && cand.estLossUsd > best.estLossUsd)) {
      best = cand;
    }
  }
  return best;
}
