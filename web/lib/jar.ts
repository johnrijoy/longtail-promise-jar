// Mock jar: a TypeScript copy of the on-chain program's state machine
// (programs/promise_jar/src/lib.rs). Same states, same checks, same error names, same money moves.
// It lets the app and the keeper run end to end before the program is deployed to devnet.
// When the program is live, the UI swaps these calls for real transactions; the tests in
// tests/jar.test.ts and tests/promise_jar.ts (Anchor) check the same cases on both sides.
//
// Times are unix seconds, like Solana's Clock. Nothing here reads the real clock: `now` is passed in,
// so a replay can run on a simulated clock.

export const MIN_DISPUTE_WINDOW_SECS = 60;
export const MAX_DISPUTE_WINDOW_SECS = 7 * 24 * 60 * 60;
export const DEFAULT_DISPUTE_WINDOW_SECS = 48 * 60 * 60;

export type JarState = "Open" | "Active" | "Broken" | "Disputed" | "Closed";

/** Where the stake ended up once the jar closed. */
export type Payout = { to: "promiser" | "witness"; lamports: number; reason: string };

export type Jar = {
  promiser: string;
  witness: string;
  keeper: string;
  jarId: number;
  ruleHash: string; // hex sha256 of the canonical promise
  watched: string;
  stakeLamports: number;
  createdAt: number;
  deadline: number;
  disputeWindowSecs: number;
  state: JarState;
  brokenAt: number;
  brokenTradeTs: number;
  brokenTx: string;
  payout: Payout | null;
  log: { at: number; event: string }[];
};

export type JarErrorCode =
  | "DeadlineInPast"
  | "DeadlinePassed"
  | "BadDisputeWindow"
  | "ZeroStake"
  | "SelfWitness"
  | "WrongState"
  | "TradeOutsidePeriod"
  | "ReportTooLate"
  | "WindowClosed"
  | "WindowOpen"
  | "NotYetDue"
  | "WrongSigner";

export const JAR_ERROR_TEXT: Record<JarErrorCode, string> = {
  DeadlineInPast: "The deadline must be in the future",
  DeadlinePassed: "The deadline has passed",
  BadDisputeWindow: "Dispute window must be between 60 seconds and 7 days",
  ZeroStake: "The stake must be more than zero",
  SelfWitness: "You can't be your own witness",
  WrongState: "The jar is not in the right state for this action",
  TradeOutsidePeriod: "The reported trade is outside the promise period",
  ReportTooLate: "Too late to report: the deadline plus the dispute window has passed",
  WindowClosed: "The dispute window has closed",
  WindowOpen: "The dispute window is still open",
  NotYetDue: "The promise period and dispute window are not over yet",
  WrongSigner: "This account can't sign this action (Anchor: has_one / ConstraintHasOne)",
};

export class JarError extends Error {
  constructor(public code: JarErrorCode) {
    super(JAR_ERROR_TEXT[code]);
    this.name = "JarError";
  }
}

function require_(ok: boolean, code: JarErrorCode) {
  if (!ok) throw new JarError(code);
}

export type CreateArgs = {
  promiser: string;
  witness: string;
  keeper: string;
  jarId: number;
  ruleHash: string;
  watched: string;
  deadline: number;
  disputeWindowSecs: number;
  stakeLamports: number;
};

// Every action returns a new Jar (no mutation), so React state and tests stay simple.

export function create(a: CreateArgs, now: number): Jar {
  require_(a.deadline > now, "DeadlineInPast");
  require_(
    a.disputeWindowSecs >= MIN_DISPUTE_WINDOW_SECS && a.disputeWindowSecs <= MAX_DISPUTE_WINDOW_SECS,
    "BadDisputeWindow",
  );
  require_(a.stakeLamports > 0, "ZeroStake");
  require_(a.witness !== a.promiser, "SelfWitness");
  return {
    ...a,
    createdAt: now,
    state: "Open",
    brokenAt: 0,
    brokenTradeTs: 0,
    brokenTx: "",
    payout: null,
    log: [{ at: now, event: "create: stake locked in the jar" }],
  };
}

const with_ = (j: Jar, now: number, event: string, patch: Partial<Jar>): Jar => ({
  ...j,
  ...patch,
  log: [...j.log, { at: now, event }],
});

export function accept(j: Jar, signer: string, now: number): Jar {
  require_(signer === j.witness, "WrongSigner");
  require_(j.state === "Open", "WrongState");
  require_(now < j.deadline, "DeadlinePassed");
  return with_(j, now, "accept: the witness is watching", { state: "Active" });
}

export function cancel(j: Jar, signer: string, now: number): Jar {
  require_(signer === j.promiser, "WrongSigner");
  require_(j.state === "Open", "WrongState");
  return with_(j, now, "cancel: refunded (the witness never accepted)", {
    state: "Closed",
    payout: { to: "promiser", lamports: j.stakeLamports, reason: "cancelled" },
  });
}

export function reportBroken(j: Jar, signer: string, txSig: string, tradeTs: number, now: number): Jar {
  require_(signer === j.keeper, "WrongSigner");
  require_(j.state === "Active", "WrongState");
  require_(tradeTs >= j.createdAt && tradeTs <= j.deadline, "TradeOutsidePeriod");
  require_(tradeTs <= now, "TradeOutsidePeriod"); // no trades from the future
  require_(now <= j.deadline + j.disputeWindowSecs, "ReportTooLate");
  return with_(j, now, "report_broken: the keeper attached the receipt", {
    state: "Broken",
    brokenAt: now,
    brokenTradeTs: tradeTs,
    brokenTx: txSig,
  });
}

export function dispute(j: Jar, signer: string, now: number): Jar {
  require_(signer === j.promiser, "WrongSigner");
  require_(j.state === "Broken", "WrongState");
  require_(now < j.brokenAt + j.disputeWindowSecs, "WindowClosed");
  return with_(j, now, "dispute: the promiser disagrees", { state: "Disputed" });
}

export function resolveDispute(j: Jar, signer: string, uphold: boolean, now: number): Jar {
  require_(signer === j.keeper, "WrongSigner");
  require_(j.state === "Disputed", "WrongState");
  return with_(j, now, uphold ? "resolve_dispute: upheld, the jar goes to the witness" : "resolve_dispute: rejected, refunded", {
    state: "Closed",
    payout: uphold
      ? { to: "witness", lamports: j.stakeLamports, reason: "dispute upheld" }
      : { to: "promiser", lamports: j.stakeLamports, reason: "dispute accepted" },
  });
}

export function settleBroken(j: Jar, now: number): Jar {
  require_(j.state === "Broken", "WrongState");
  require_(now >= j.brokenAt + j.disputeWindowSecs, "WindowOpen");
  return with_(j, now, "settle_broken: the jar tipped into the witness's wallet", {
    state: "Closed",
    payout: { to: "witness", lamports: j.stakeLamports, reason: "promise broken" },
  });
}

export function settleKept(j: Jar, now: number): Jar {
  require_(j.state === "Active", "WrongState");
  require_(now > j.deadline + j.disputeWindowSecs, "NotYetDue");
  return with_(j, now, "settle_kept: promise kept, stake refunded", {
    state: "Closed",
    payout: { to: "promiser", lamports: j.stakeLamports, reason: "promise kept" },
  });
}

/** Seconds left in the dispute window of a Broken jar (0 if closed or not Broken). */
export function disputeSecondsLeft(j: Jar, now: number) {
  if (j.state !== "Broken") return 0;
  return Math.max(0, j.brokenAt + j.disputeWindowSecs - now);
}

export const LAMPORTS_PER_SOL = 1_000_000_000;
