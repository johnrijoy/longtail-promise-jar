import { test } from "node:test";
import assert from "node:assert/strict";
import { bestEarlyCatch, changeSince, costliestPattern } from "../lib/receipts";
import type { PoolInfo } from "../lib/wallet-data";
import { trade } from "./helpers";

const pool = (address: string, createdAt: string | null, price: number): [string, PoolInfo] => [
  address,
  { address, name: `${address} / SOL`, createdAt: createdAt ? new Date(createdAt) : null, priceUsd: { [`coin-${address}`]: price } },
];
const pools = new Map([
  pool("early", "2026-12-01T10:00:00Z", 2.4), // bought at 1 -> +140%
  pool("dud1", "2026-12-02T00:00:00Z", 0.2),
  pool("dud2", "2026-12-03T00:00:00Z", 0.5),
  pool("bigOld", "2026-01-01T00:00:00Z", 0.9),
]);
const trades = [
  trade({ poolAddress: "early", toToken: "coin-early", at: "2026-12-01T12:00:00Z", volumeUsd: 20 }),
  trade({ poolAddress: "dud1", toToken: "coin-dud1", at: "2026-12-02T03:00:00Z", volumeUsd: 30 }),
  trade({ poolAddress: "dud2", toToken: "coin-dud2", at: "2026-12-03T05:00:00Z", volumeUsd: 30, fromToken: "USDC" }),
  trade({ poolAddress: "bigOld", toToken: "coin-bigOld", volumeUsd: 200, fromToken: "USDC" }),
  trade({ poolAddress: "unknown", toToken: "coin-x", volumeUsd: 1000 }),
];

test("changeSince uses the pool's current price for the coin bought", () => {
  assert.ok(Math.abs(changeSince(trades[0], pools)! - 140) < 1e-9);
  assert.equal(changeSince(trades[4], pools), null);
});

test("best early catch: biggest gain, with pool age at the buy", () => {
  const c = bestEarlyCatch(trades, pools)!;
  assert.equal(c.poolName, "early / SOL");
  assert.ok(Math.abs(c.changePct - 140) < 1e-9);
  assert.equal(c.ageHoursAtBuy, 2);
});

test("costliest pattern: the rule that would have stopped most losing buys", () => {
  const p = costliestPattern(trades, pools)!;
  assert.equal(p.losingBuys, 3); // dud1, dud2, bigOld
  assert.equal(p.rule.id, "no-newborns"); // dud1 + dud2 (2 of 3); small bets and hold catch 1 each
  assert.equal(p.caughtByRule, 2);
  assert.ok(p.estLossUsd > 0);
});

test("no prices: no cards", () => {
  assert.equal(bestEarlyCatch(trades, new Map()), null);
  assert.equal(costliestPattern(trades, new Map()), null);
});
