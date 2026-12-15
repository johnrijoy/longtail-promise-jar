import { test } from "node:test";
import assert from "node:assert/strict";
import { checkHoldSol, checkNoNewborns, checkRule, checkSmallBets, inPeriod, normalizeTrade, ruleText } from "../lib/rules";
import { canonical, ruleHash, toHex } from "../lib/promise";
import { createHash } from "node:crypto";
import { trade } from "./helpers";

test("small bets: only non-anomalous buys over the limit", () => {
  const ts = [
    trade({ volumeUsd: 49.99 }),
    trade({ volumeUsd: 50 }), // equal is allowed
    trade({ volumeUsd: 50.01 }),
    trade({ volumeUsd: 500, kind: "sell" }), // sells never count
    trade({ volumeUsd: 500, anomalous: true }), // CoinGecko-flagged: ignored
  ];
  const v = checkSmallBets(ts, 50);
  assert.equal(v.length, 1);
  assert.equal(v[0].trade.volumeUsd, 50.01);
  assert.match(v[0].detail, /\$50\.01 buy \(limit \$50\)/);
});

test("no newborns: buys in pools younger than the limit, unknown age never counts", () => {
  const ages = new Map<string, Date | null>([
    ["young", new Date("2026-12-05T00:00:00Z")],
    ["old", new Date("2026-11-01T00:00:00Z")],
    ["unknown", null],
  ]);
  const ts = [
    trade({ poolAddress: "young", at: "2026-12-05T02:00:00Z" }), // 2 h old: broken
    trade({ poolAddress: "young", at: "2026-12-06T00:00:00Z" }), // exactly 24 h: allowed
    trade({ poolAddress: "old" }),
    trade({ poolAddress: "unknown" }),
    trade({ poolAddress: "missing" }),
    trade({ poolAddress: "young", at: "2026-12-05T01:00:00Z", kind: "sell" }),
  ];
  const v = checkNoNewborns(ts, ages, 24);
  assert.equal(v.length, 1);
  assert.match(v[0].detail, /2\.0 h after the pool opened/);
});

test("hold: any swap that spends SOL, buys or sells", () => {
  const ts = [
    trade(), // SOL -> COIN
    trade({ fromToken: "USDC" }),
    trade({ kind: "sell", fromToken: "COIN", toToken: "So11111111111111111111111111111111111111112" }),
    trade({ anomalous: true }),
  ];
  assert.equal(checkHoldSol(ts).length, 1);
});

test("checkRule dispatches, inPeriod is inclusive", () => {
  const ts = [trade({ at: "2026-12-01T00:00:00Z" }), trade({ at: "2026-12-10T00:00:00Z" }), trade({ at: "2026-12-11T00:00:00Z" })];
  const p = inPeriod(ts, new Date("2026-12-01T00:00:00Z"), new Date("2026-12-10T00:00:00Z"));
  assert.equal(p.length, 2);
  assert.equal(checkRule({ id: "hold-sol" }, p, new Map()).length, 2);
  assert.equal(ruleText({ id: "small-bets", maxUsd: 25 }), "No single buy over $25");
  assert.equal(ruleText({ id: "hold-sol" }), "No swapping my SOL");
});

test("normalizeTrade reads CoinGecko's string numbers", () => {
  const t = normalizeTrade({
    pool_address: "P", pool_dex: "pump-fun", block_number: 1, block_timestamp: "2026-12-05T00:00:00Z",
    tx_hash: "sig", tx_from_address: "W", kind: "buy", from_token_address: "A", to_token_address: "B",
    from_token_amount: "1", to_token_amount: "2", price_from_in_usd: "180", price_to_in_usd: "0.5",
    volume_in_usd: "12.5", is_anomalous: false,
  });
  assert.equal(t.volumeUsd, 12.5);
  assert.equal(t.priceToUsd, 0.5);
  assert.equal(t.time.toISOString(), "2026-12-05T00:00:00.000Z");
});

test("rule hash is stable, matches sha256, and changes with the promise", async () => {
  const p = { version: 1 as const, rule: { id: "small-bets" as const, maxUsd: 50 }, watched: "W", startsAt: "a", deadline: "b" };
  // key order in the input doesn't change the canonical form
  const shuffled = { deadline: "b", rule: { maxUsd: 50, id: "small-bets" as const }, startsAt: "a", watched: "W", version: 1 as const };
  assert.equal(canonical(p), canonical(shuffled));
  const h = await ruleHash(p);
  assert.equal(h.length, 32);
  assert.equal(toHex(h), createHash("sha256").update(canonical(p)).digest("hex"));
  assert.notEqual(toHex(h), toHex(await ruleHash({ ...p, deadline: "c" })));
});
