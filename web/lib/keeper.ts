// The keeper's decision, as a pure function: given a jar, its promise and the watched wallet's
// trades, what should the keeper send next? The script (scripts/keeper.ts) and the API route
// (/api/keeper) both call this; the tests (tests/keeper.test.ts) pin the cases down.
//
// Rules it follows (same as the program, programs/promise_jar/src/lib.rs):
// - only trades inside [createdAt, deadline] count, and never one in the future of `now`
// - a breaking trade can be reported until deadline + dispute window (indexing lag)
// - Broken + window over -> settle_broken; Active + deadline + window over -> settle_kept

import type { Jar } from "./jar";
import { checkRule, type PromiseRule, type Trade, type Violation } from "./rules";

export type KeeperDecision =
  | { action: "report_broken"; txSig: string; tradeTs: number; violation: Violation; checked: number }
  | { action: "settle_broken"; reason: string }
  | { action: "settle_kept"; reason: string }
  | { action: "wait"; reason: string; checked?: number }
  | { action: "none"; reason: string };

export function decide(
  jar: Jar,
  rule: PromiseRule,
  trades: Trade[],
  poolCreatedAt: Map<string, Date | null>,
  now: number,
): KeeperDecision {
  switch (jar.state) {
    case "Open":
      return { action: "none", reason: "Waiting for the witness to accept." };
    case "Closed":
      return { action: "none", reason: "The jar is closed." };
    case "Disputed":
      return { action: "none", reason: "Disputed: the keeper re-checks the receipt and calls resolve_dispute." };
    case "Broken":
      return now >= jar.brokenAt + jar.disputeWindowSecs
        ? { action: "settle_broken", reason: "The dispute window is over." }
        : { action: "wait", reason: "Broken; the promiser can still dispute." };
    case "Active": {
      const until = Math.min(jar.deadline, now);
      const inside = trades.filter((t) => {
        const ts = Math.floor(t.time.getTime() / 1000);
        return ts >= jar.createdAt && ts <= until;
      });
      const v = checkRule(rule, inside, poolCreatedAt);
      if (v.length && now <= jar.deadline + jar.disputeWindowSecs) {
        // The earliest breaking trade is the receipt.
        const first = v.reduce((a, b) => (a.trade.time <= b.trade.time ? a : b));
        return {
          action: "report_broken",
          txSig: first.trade.txHash,
          tradeTs: Math.floor(first.trade.time.getTime() / 1000),
          violation: first,
          checked: inside.length,
        };
      }
      if (now > jar.deadline + jar.disputeWindowSecs) {
        return { action: "settle_kept", reason: "Deadline and dispute window are over with no broken trade." };
      }
      return {
        action: "wait",
        reason: now <= jar.deadline ? "Kept so far." : "Deadline passed; waiting out the window for late trades.",
        checked: inside.length,
      };
    }
  }
}
