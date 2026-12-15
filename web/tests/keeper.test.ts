import { test } from "node:test";
import assert from "node:assert/strict";
import * as J from "../lib/jar";
import { decide } from "../lib/keeper";
import { trade, ts } from "./helpers";

const created = ts("2026-12-01T00:00:00Z");
const deadline = ts("2026-12-08T00:00:00Z");
const W = 48 * 3600;
const open = J.create(
  { promiser: "maya", witness: "sam", keeper: "keeper", jarId: 1, ruleHash: "00", watched: "W", deadline, disputeWindowSecs: W, stakeLamports: 1 },
  created,
);
const active = J.accept(open, "sam", created + 1);
const rule = { id: "small-bets" as const, maxUsd: 50 };
const none = new Map<string, Date | null>();

test("Open and Closed jars: nothing to do", () => {
  assert.equal(decide(open, rule, [], none, created + 10).action, "none");
});

test("kept so far: wait", () => {
  const d = decide(active, rule, [trade({ volumeUsd: 20, at: "2026-12-03T00:00:00Z" })], none, ts("2026-12-04T00:00:00Z"));
  assert.equal(d.action, "wait");
});

test("broken: reports the EARLIEST breaking trade inside the period", () => {
  const trades = [
    trade({ txHash: "late", volumeUsd: 90, at: "2026-12-06T00:00:00Z" }),
    trade({ txHash: "first", volumeUsd: 80, at: "2026-12-03T00:00:00Z" }),
    trade({ txHash: "before", volumeUsd: 999, at: "2026-11-30T00:00:00Z" }), // before the promise
  ];
  const d = decide(active, rule, trades, none, ts("2026-12-07T00:00:00Z"));
  assert.equal(d.action, "report_broken");
  if (d.action === "report_broken") {
    assert.equal(d.txSig, "first");
    assert.equal(d.tradeTs, ts("2026-12-03T00:00:00Z"));
    // the program would accept it
    assert.equal(J.reportBroken(active, "keeper", d.txSig, d.tradeTs, ts("2026-12-07T00:00:00Z")).state, "Broken");
  }
});

test("trades after the simulated clock or after the deadline are ignored", () => {
  const trades = [trade({ volumeUsd: 90, at: "2026-12-06T00:00:00Z" }), trade({ volumeUsd: 90, at: "2026-12-09T00:00:00Z" })];
  assert.equal(decide(active, rule, trades, none, ts("2026-12-05T00:00:00Z")).action, "wait");
  const d = decide(active, rule, [trades[1]], none, ts("2026-12-09T12:00:00Z"));
  assert.equal(d.action, "wait"); // after the deadline: late window, nothing inside the period
});

test("late breaking trade found inside deadline + window is still reported", () => {
  const d = decide(active, rule, [trade({ volumeUsd: 90, at: "2026-12-07T23:00:00Z" })], none, deadline + W - 10);
  assert.equal(d.action, "report_broken");
});

test("after deadline + window with no break: settle_kept, and the program agrees", () => {
  const now = deadline + W + 1;
  assert.equal(decide(active, rule, [], none, now).action, "settle_kept");
  assert.equal(J.settleKept(active, now).payout?.to, "promiser");
});

test("Broken: wait out the 48 h window, then settle_broken", () => {
  const b = J.reportBroken(active, "keeper", "sig", ts("2026-12-03T00:00:00Z"), ts("2026-12-04T00:00:00Z"));
  assert.equal(decide(b, rule, [], none, ts("2026-12-05T23:59:59Z")).action, "wait");
  assert.equal(decide(b, rule, [], none, ts("2026-12-06T00:00:00Z")).action, "settle_broken");
  assert.equal(decide(J.dispute(b, "maya", ts("2026-12-05T00:00:00Z")), rule, [], none, ts("2026-12-09T00:00:00Z")).action, "none");
});
