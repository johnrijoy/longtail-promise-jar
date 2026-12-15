// The data layer offline: with no key, the client serves the committed sample data and refuses
// anything else. No network calls are made in this file.
import { test } from "node:test";
import assert from "node:assert/strict";

import { mode, NotCachedError, walletTrades } from "../lib/coingecko-core";
import { loadWallet } from "../lib/wallet-data";
import { SAMPLE_WALLET } from "../lib/sample";
import { bestEarlyCatch, costliestPattern } from "../lib/receipts";

// mode() reads the environment on every call, so clearing it here is enough.
delete process.env.COINGECKO_API_KEY;
delete process.env.DEMO_MODE;

test("no key -> cached mode", () => {
  assert.equal(mode(), "cached");
});

test("sample wallet loads from web/data/demo with sources marked sample", async () => {
  const w = await loadWallet(SAMPLE_WALLET);
  assert.equal(w.trades.length, 12);
  assert.equal(w.poolsTotal, 7);
  assert.equal(w.pools.size, 7);
  assert.ok(w.sources.every((s) => s.cached && s.sample));
  assert.match(w.sources[0].endpoint, /\/wallets\/.+\/trades$/);
  // the cards the demo script promises
  const c = bestEarlyCatch(w.trades, w.pools)!;
  assert.equal(c.poolName, "GLOW / SOL");
  assert.equal(Math.round(c.changePct), 140);
  assert.ok(Math.abs(c.ageHoursAtBuy! - 2) < 0.1);
  const p = costliestPattern(w.trades, w.pools)!;
  assert.equal(p.rule.id, "no-newborns");
  assert.equal(`${p.caughtByRule} of ${p.losingBuys}`, "4 of 5");
});

test("an unknown wallet without a key gives a clear error, not a crash", async () => {
  await assert.rejects(walletTrades("11111111111111111111111111111111"), NotCachedError);
});
