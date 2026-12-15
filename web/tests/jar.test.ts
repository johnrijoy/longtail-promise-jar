// The mock jar must behave like the program (programs/promise_jar/src/lib.rs).
// The Anchor tests (../../tests/promise_jar.ts) check the same cases on-chain once it compiles.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as J from "../lib/jar";

const H = 3600;
const T0 = 1_765_000_000;
const base: J.CreateArgs = {
  promiser: "maya",
  witness: "sam",
  keeper: "keeper",
  jarId: 1,
  ruleHash: "00",
  watched: "W",
  deadline: T0 + 72 * H,
  disputeWindowSecs: J.DEFAULT_DISPUTE_WINDOW_SECS,
  stakeLamports: 500_000_000,
};
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as J.JarError).code;
  }
  return "no error";
};
const active = () => J.accept(J.create(base, T0), "sam", T0 + 1);

test("create checks deadline, window, stake and self-witness", () => {
  assert.equal(J.create(base, T0).state, "Open");
  assert.equal(code(() => J.create({ ...base, deadline: T0 }, T0)), "DeadlineInPast");
  assert.equal(code(() => J.create({ ...base, disputeWindowSecs: 59 }, T0)), "BadDisputeWindow");
  assert.equal(code(() => J.create({ ...base, disputeWindowSecs: 7 * 24 * H + 1 }, T0)), "BadDisputeWindow");
  assert.equal(code(() => J.create({ ...base, stakeLamports: 0 }, T0)), "ZeroStake");
  assert.equal(code(() => J.create({ ...base, witness: "maya" }, T0)), "SelfWitness");
});

test("accept: witness only, Open only, before the deadline", () => {
  const j = J.create(base, T0);
  assert.equal(code(() => J.accept(j, "maya", T0)), "WrongSigner");
  assert.equal(code(() => J.accept(j, "sam", base.deadline)), "DeadlinePassed");
  const a = J.accept(j, "sam", T0);
  assert.equal(a.state, "Active");
  assert.equal(code(() => J.accept(a, "sam", T0)), "WrongState");
});

test("cancel refunds only while Open", () => {
  const c = J.cancel(J.create(base, T0), "maya", T0 + 5);
  assert.deepEqual(c.payout, { to: "promiser", lamports: base.stakeLamports, reason: "cancelled" });
  assert.equal(code(() => J.cancel(active(), "maya", T0 + 5)), "WrongState");
  assert.equal(code(() => J.cancel(J.create(base, T0), "sam", T0 + 5)), "WrongSigner");
});

test("report_broken: keeper only, trade inside the period, late reports until deadline + window", () => {
  const a = active();
  assert.equal(code(() => J.reportBroken(a, "maya", "sig", T0 + H, T0 + 2 * H)), "WrongSigner");
  assert.equal(code(() => J.reportBroken(a, "keeper", "sig", T0 - 1, T0 + 2 * H)), "TradeOutsidePeriod");
  assert.equal(code(() => J.reportBroken(a, "keeper", "sig", T0 + 3 * H, T0 + 2 * H)), "TradeOutsidePeriod"); // future
  assert.equal(code(() => J.reportBroken(a, "keeper", "sig", base.deadline + 1, base.deadline + 2)), "TradeOutsidePeriod");
  const late = base.deadline + base.disputeWindowSecs;
  assert.equal(J.reportBroken(a, "keeper", "sig", base.deadline, late).state, "Broken"); // last moment is fine
  assert.equal(code(() => J.reportBroken(a, "keeper", "sig", base.deadline, late + 1)), "ReportTooLate");
  const b = J.reportBroken(a, "keeper", "sig", T0 + H, T0 + 2 * H);
  assert.equal(b.brokenTx, "sig");
  assert.equal(b.brokenTradeTs, T0 + H);
  assert.equal(code(() => J.reportBroken(b, "keeper", "sig", T0 + H, T0 + 2 * H)), "WrongState");
});

test("48 h dispute window: dispute inside it, settle_broken only after it", () => {
  const b = J.reportBroken(active(), "keeper", "sig", T0 + H, T0 + 2 * H);
  const end = T0 + 2 * H + 48 * H;
  assert.equal(J.disputeSecondsLeft(b, T0 + 2 * H), 48 * H);
  assert.equal(code(() => J.settleBroken(b, end - 1)), "WindowOpen");
  assert.equal(J.dispute(b, "maya", end - 1).state, "Disputed");
  assert.equal(code(() => J.dispute(b, "maya", end)), "WindowClosed");
  assert.equal(code(() => J.dispute(b, "sam", end - 1)), "WrongSigner");
  const s = J.settleBroken(b, end);
  assert.deepEqual(s.payout, { to: "witness", lamports: base.stakeLamports, reason: "promise broken" });
});

test("resolve_dispute: keeper decides, uphold pays the witness", () => {
  const d = J.dispute(J.reportBroken(active(), "keeper", "sig", T0 + H, T0 + 2 * H), "maya", T0 + 3 * H);
  assert.equal(code(() => J.resolveDispute(d, "sam", true, T0 + 4 * H)), "WrongSigner");
  assert.equal(J.resolveDispute(d, "keeper", true, T0 + 4 * H).payout?.to, "witness");
  assert.equal(J.resolveDispute(d, "keeper", false, T0 + 4 * H).payout?.to, "promiser");
});

test("settle_kept: Active, only after deadline + window", () => {
  const a = active();
  const due = base.deadline + base.disputeWindowSecs;
  assert.equal(code(() => J.settleKept(a, due)), "NotYetDue");
  assert.equal(J.settleKept(a, due + 1).payout?.to, "promiser");
  assert.equal(code(() => J.settleKept(J.create(base, T0), due + 1)), "WrongState");
});
