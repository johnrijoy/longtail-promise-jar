"use client";
// The jar: witness view, status, keeper check, dispute and settle, on a simulated clock.
// Every action goes through lib/jar.ts, which applies the program's checks, so a wrong move shows the
// same error the program would return. The program is live on devnet; browser transactions aren't built yet.
import { useState } from "react";
import type { KeeperDecisionView, KeeperResponse, SourceView } from "@/lib/api-types";
import * as J from "@/lib/jar";
import { ruleText } from "@/lib/rules";
import type { Made } from "./PromiseForm";
import { SIM_KEEPER, SIM_PROMISER } from "./PromiseForm";
import { JarArt, type ArtState } from "./JarArt";
import { ShowApi } from "./ShowApi";
import { fmtTime, short, TradeLink } from "./TradeLink";

const H = 3600;
const sol = (l: number) => `${(l / J.LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: 4 })} devnet SOL`;
const dur = (s: number) =>
  s >= 2 * H ? `${Math.round(s / H)} h` : s >= 120 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`;

export function JarView({ made, onReset }: { made: Made; onReset: () => void }) {
  const [jar, setJar] = useState(made.jar);
  const [clock, setClock] = useState(made.jar.createdAt);
  const [decision, setDecision] = useState<KeeperDecisionView | null>(null);
  const [sources, setSources] = useState<SourceView[]>([]);
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const text = ruleText(made.rule);

  function act(fn: () => J.Jar) {
    setError("");
    try {
      setJar(fn());
      setDecision(null);
    } catch (e) {
      setError(e instanceof J.JarError ? `${e.code}: ${e.message}` : (e as Error).message);
    }
  }
  const advance = (to: number) => {
    setClock(Math.max(clock, to));
    setDecision(null);
  };

  async function runKeeper() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/keeper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jar, rule: made.rule, now: clock }),
      });
      const r = (await res.json()) as KeeperResponse;
      if (r.error) throw new Error(r.error);
      setDecision(r.decision);
      setSources(r.sources);
      setSample(r.sample);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const windowLeft = J.disputeSecondsLeft(jar, clock);
  const settleKeptAt = jar.deadline + jar.disputeWindowSecs + 1;
  const art: ArtState =
    jar.state === "Closed" ? (jar.payout?.to === "witness" ? "Paid" : "Refunded") : jar.state;
  const step =
    jar.state === "Open" ? 1 : jar.state === "Active" ? 2 : jar.state === "Closed" ? 4 : 3;
  const headline = {
    Open: "Waiting for your friend to accept",
    Active: clock < jar.deadline ? "Your promise is running" : "Deadline passed: waiting out the dispute window",
    Broken: "The keeper caught a breaking trade",
    Disputed: "You disputed it: the keeper decides",
    Closed: jar.payout?.to === "witness" ? "The jar tipped" : "Promise kept",
  }[jar.state];

  return (
    <section className="card jar">
      <p className="jar-labels">
        {made.mode === "replay" && <span className="label">Replay</span>}{" "}
        <span className="label">Simulated jar: same rules as the devnet program</span>
      </p>

      <ol className="stepper" aria-label="Progress">
        {["Promise made", "Friend accepts", "Promise period", jar.payout?.to === "witness" ? "Paid to friend" : "Settled"].map(
          (t, i) => (
            <li key={t} className={i + 1 < step ? "done" : i + 1 === step ? "now" : ""}>
              {t}
            </li>
          ),
        )}
      </ol>

      <div className="jar-hero">
        <JarArt state={art} />
        <div>
          <h2 className={jar.state === "Closed" ? (jar.payout?.to === "witness" ? "bad" : "ok") : ""}>{headline}</h2>
          <p className="promise-line">&ldquo;{text}&rdquo;</p>
          <p className="note">
            {sol(jar.stakeLamports)} in the jar · until {fmtTime(jar.deadline)} · witness {short(jar.witness)}
          </p>
          {jar.payout && (
            <p className={jar.payout.to === "witness" ? "tip bad" : "tip ok"}>
              {jar.payout.to === "witness"
                ? `${sol(jar.payout.lamports)} went to your friend (${short(jar.witness)}).`
                : `${sol(jar.payout.lamports)} came back to you: ${jar.payout.reason}.`}
            </p>
          )}
          {jar.state === "Broken" && (
            <p className="note">
              {dur(windowLeft)} left to dispute before the jar can be paid to your friend.
            </p>
          )}
        </div>
      </div>

      {jar.state === "Open" && (
        <div className="witness-view">
          <small>What your friend sees</small>
          <p>
            <b>{short(made.promise.watched)}</b> promised <b>&ldquo;{text}&rdquo;</b> until {fmtTime(jar.deadline)}. If
            they break it, the jar is yours: <b>{sol(jar.stakeLamports)}</b>.
          </p>
          <div className="row">
            <button onClick={() => act(() => J.accept(jar, jar.witness, clock))}>Accept as witness</button>
            <button className="secondary" onClick={() => act(() => J.cancel(jar, SIM_PROMISER, clock))}>
              Take it back (cancel and refund)
            </button>
          </div>
        </div>
      )}

      {jar.state !== "Closed" && jar.state !== "Open" && (
        <div className="keeper">
          <button disabled={busy} onClick={runKeeper}>
            {busy ? "Checking your trades…" : "Check my trades now"}
          </button>{" "}
          <small>The keeper reads the watched wallet&apos;s trades from CoinGecko.</small>
          {decision && (
            <div className="decision">
              {decision.action === "report_broken" ? (
                <>
                  <p className="bad">
                    <b>Broken.</b> {fmtTime(decision.violation.trade.time)}: {decision.violation.detail}.{" "}
                    <TradeLink trade={decision.violation.trade} sample={sample} />
                  </p>
                  <button
                    onClick={() => act(() => J.reportBroken(jar, SIM_KEEPER, decision.txSig, decision.tradeTs, clock))}
                  >
                    Report it on the jar <Ix name="report_broken" />
                  </button>
                </>
              ) : decision.action === "settle_kept" ? (
                <>
                  <p className="ok">{decision.reason}</p>
                  <button onClick={() => act(() => J.settleKept(jar, clock))}>
                    Return my stake <Ix name="settle_kept" />
                  </button>
                </>
              ) : decision.action === "settle_broken" ? (
                <>
                  <p>{decision.reason}</p>
                  <button onClick={() => act(() => J.settleBroken(jar, clock))}>
                    Pay my friend <Ix name="settle_broken" />
                  </button>
                </>
              ) : (
                <p>
                  {decision.reason}
                  {"checked" in decision && decision.checked !== undefined && ` (${decision.checked} trades in the period so far)`}
                </p>
              )}
            </div>
          )}
          <ShowApi sources={sources} />
        </div>
      )}

      {jar.state === "Broken" && (
        <div className="row">
          <button className="secondary" onClick={() => act(() => J.dispute(jar, SIM_PROMISER, clock))}>
            That&apos;s wrong: dispute it <Ix name="dispute" />
          </button>
          <button className="secondary" onClick={() => act(() => J.settleBroken(jar, clock))}>
            Pay my friend <Ix name="settle_broken" />
          </button>
        </div>
      )}
      {jar.state === "Disputed" && (
        <div className="row">
          <button onClick={() => act(() => J.resolveDispute(jar, SIM_KEEPER, true, clock))}>
            Keeper upholds: pay the friend <Ix name="resolve_dispute" />
          </button>
          <button className="secondary" onClick={() => act(() => J.resolveDispute(jar, SIM_KEEPER, false, clock))}>
            Keeper rejects: refund <Ix name="resolve_dispute" />
          </button>
        </div>
      )}
      {jar.state === "Active" && clock > jar.deadline && (
        <div className="row">
          <button className="secondary" onClick={() => act(() => J.settleKept(jar, clock))}>
            Return my stake <Ix name="settle_kept" />
          </button>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <details className="demo-clock">
        <summary>
          Demo clock: {fmtTime(clock)} <small>(simulated time, so you can see the whole promise in a minute)</small>
        </summary>
        <div className="row">
          <button className="secondary small" onClick={() => advance(clock + 86400)}>
            +1 day
          </button>
          <button className="secondary small" onClick={() => advance(jar.deadline)}>
            Jump to the deadline
          </button>
          {jar.state === "Broken" && (
            <button className="secondary small" onClick={() => advance(jar.brokenAt + jar.disputeWindowSecs)}>
              Jump to the end of the dispute window
            </button>
          )}
          {jar.state === "Active" && (
            <button className="secondary small" onClick={() => advance(settleKeptAt)}>
              Jump past deadline + dispute window
            </button>
          )}
        </div>
        <dl className="status">
          <dt>Dispute window</dt>
          <dd>
            {dur(jar.disputeWindowSecs)}
            {jar.disputeWindowSecs < H && " (demo setting)"}
          </dd>
          <dt>Promise hash</dt>
          <dd>
            <code>{jar.ruleHash.slice(0, 16)}…</code>
          </dd>
        </dl>
      </details>

      <details className="jar-log">
        <summary>What happened (jar log)</summary>
        <ol className="log">
          {jar.log.map((l, i) => (
            <li key={i}>
              <small>{fmtTime(l.at)}</small> {l.event}
            </li>
          ))}
        </ol>
      </details>
      <button className="secondary small" onClick={onReset}>
        Make another promise
      </button>
    </section>
  );
}

/** The program instruction a button corresponds to, shown small for the technically curious. */
function Ix({ name }: { name: string }) {
  return <code className="ix">{name}</code>;
}
