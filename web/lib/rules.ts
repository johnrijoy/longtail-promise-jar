// The three promise rules. Pure functions over normalized trades: no network, easy to test.
// Each rule uses only data CoinGecko returns (see docs/PLAN.md, "Promise rules").

import type { WalletTradeAttrs } from "./coingecko-core";

/** Wrapped SOL mint: how wallet trades show SOL. */
export const WSOL = "So11111111111111111111111111111111111111112";

export type Trade = {
  txHash: string;
  time: Date;
  kind: "buy" | "sell";
  poolAddress: string;
  poolDex: string;
  fromToken: string;
  toToken: string;
  volumeUsd: number;
  /** USD price of the token received, at the time of the trade (the coin bought, for a buy). */
  priceToUsd: number;
  anomalous: boolean;
};

export function normalizeTrade(a: WalletTradeAttrs): Trade {
  return {
    txHash: a.tx_hash,
    time: new Date(a.block_timestamp),
    kind: a.kind,
    poolAddress: a.pool_address,
    poolDex: a.pool_dex,
    fromToken: a.from_token_address,
    toToken: a.to_token_address,
    volumeUsd: Number(a.volume_in_usd),
    priceToUsd: Number(a.price_to_in_usd),
    anomalous: a.is_anomalous,
  };
}

export type RuleId = "small-bets" | "no-newborns" | "hold-sol";

export type PromiseRule =
  | { id: "small-bets"; maxUsd: number }
  | { id: "no-newborns"; minAgeHours: number }
  | { id: "hold-sol" };

export const RULE_TEXT: Record<RuleId, (r: PromiseRule) => string> = {
  "small-bets": (r) => `No single buy over $${(r as { maxUsd: number }).maxUsd}`,
  "no-newborns": (r) => `No coins younger than ${(r as { minAgeHours: number }).minAgeHours} hours`,
  "hold-sol": () => "No swapping my SOL",
};

/** The default parameters used for replays and suggestions. */
export const DEFAULT_RULES: Record<RuleId, PromiseRule> = {
  "small-bets": { id: "small-bets", maxUsd: 50 },
  "no-newborns": { id: "no-newborns", minAgeHours: 24 },
  "hold-sol": { id: "hold-sol" },
};

export function ruleText(r: PromiseRule) {
  return RULE_TEXT[r.id](r);
}

export type Violation = { rule: RuleId; trade: Trade; detail: string };

/** A buy whose USD value is over the limit. Anomalous trades are skipped (CoinGecko flags them). */
export function checkSmallBets(trades: Trade[], maxUsd: number): Violation[] {
  return trades
    .filter((t) => t.kind === "buy" && !t.anomalous && t.volumeUsd > maxUsd)
    .map((t) => ({ rule: "small-bets", trade: t, detail: `$${t.volumeUsd.toFixed(2)} buy (limit $${maxUsd})` }));
}

/**
 * A buy in a pool younger than `minAgeHours` at the time of the trade.
 * `poolCreatedAt` maps pool address -> pool_created_at. pump.fun bonding-curve buys
 * appear as pool_dex "pump-fun" (checked 2026-12-10), so newborn launches are covered.
 */
export function checkNoNewborns(
  trades: Trade[],
  poolCreatedAt: Map<string, Date | null>,
  minAgeHours: number,
): Violation[] {
  const out: Violation[] = [];
  for (const t of trades) {
    if (t.kind !== "buy" || t.anomalous) continue;
    const created = poolCreatedAt.get(t.poolAddress);
    if (!created) continue; // unknown age: never accuse on missing data
    const ageH = (t.time.getTime() - created.getTime()) / 3_600_000;
    if (ageH >= 0 && ageH < minAgeHours) {
      out.push({ rule: "no-newborns", trade: t, detail: `bought ${ageH.toFixed(1)} h after the pool opened` });
    }
  }
  return out;
}

/**
 * Any swap that spends SOL. Worded "no swapping SOL" on purpose: CoinGecko transfers don't
 * include native SOL, so a SOL send to an exchange is not visible here (see docs/DECISIONS.md).
 */
export function checkHoldSol(trades: Trade[]): Violation[] {
  return trades
    .filter((t) => t.fromToken === WSOL && !t.anomalous)
    .map((t) => ({ rule: "hold-sol", trade: t, detail: `swapped SOL (${t.poolDex})` }));
}

export function checkRule(rule: PromiseRule, trades: Trade[], poolCreatedAt: Map<string, Date | null>) {
  switch (rule.id) {
    case "small-bets":
      return checkSmallBets(trades, rule.maxUsd);
    case "no-newborns":
      return checkNoNewborns(trades, poolCreatedAt, rule.minAgeHours);
    case "hold-sol":
      return checkHoldSol(trades);
  }
}

/** Only trades inside the promise period count. */
export function inPeriod(trades: Trade[], from: Date, to: Date) {
  return trades.filter((t) => t.time >= from && t.time <= to);
}
