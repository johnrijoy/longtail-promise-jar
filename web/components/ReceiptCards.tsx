"use client";
// The two receipt cards plus the labelled replay of all three rules.
import type { ReceiptsResponse } from "@/lib/api-types";
import type { PromiseRule } from "@/lib/rules";
import { ShowApi } from "./ShowApi";
import { fmtTime, TradeLink } from "./TradeLink";

export function ReceiptCards({ r, onPromise }: { r: ReceiptsResponse; onPromise: (rule: PromiseRule) => void }) {
  const tradesSrc = r.sources.filter((s) => s.endpoint.includes("/trades"));
  const poolSrc = (addr: string) => r.sources.filter((s) => s.endpoint.endsWith(`/pools/${addr}`));
  const ec = r.earlyCatch;
  const p = r.pattern;

  return (
    <section>
      <p>
        {r.sample && <span className="label sample">Sample data (made up)</span>} {r.tradeCount} recent trades
        {r.window && (
          <>
            {" "}from {fmtTime(r.window.from)} to {fmtTime(r.window.to)}
          </>
        )}
        .
      </p>

      <div className="cards">
        <div className="card good">
          <h3>Best early catch</h3>
          {ec ? (
            <p>
              You bought <b>{ec.poolName}</b>
              {ec.ageHoursAtBuy !== null && <> {ec.ageHoursAtBuy.toFixed(1)} h after its pool opened</>}. It&apos;s{" "}
              <b>up {Math.round(ec.changePct)}%</b> since. <small>{fmtTime(ec.trade.time)}</small>{" "}
              <TradeLink trade={ec.trade} sample={r.sample} />
            </p>
          ) : (
            <p>No buy in this window is up since (for the pools we checked).</p>
          )}
          <ShowApi sources={ec ? [...tradesSrc, ...poolSrc(ec.trade.poolAddress)] : tradesSrc} />
        </div>

        <div className="card bad-card">
          <h3>Costliest pattern</h3>
          {p ? (
            <>
              <p>
                <b>
                  {p.caughtByRule} of your {p.losingBuys} losing buys
                </b>{" "}
                would have been stopped by one promise: <b>&ldquo;{p.ruleText}&rdquo;</b>. Roughly $
                {p.estLossUsd.toFixed(0)} lost on them so far.
              </p>
              <button onClick={() => onPromise(p.rule)}>Promise it: {p.ruleText}</button>
            </>
          ) : (
            <p>No losing buys found in this window (for the pools we checked).</p>
          )}
          <ShowApi sources={p ? [...tradesSrc, ...p.examples.flatMap((v) => poolSrc(v.trade.poolAddress))] : tradesSrc} />
        </div>
      </div>

      <h2>
        <span className="label">Replay</span> If you had promised this before these trades…
      </h2>
      {r.replay.map(({ rule, text, violations }) => {
        const first = violations.reduce<(typeof violations)[number] | null>(
          (a, b) => (!a || b.trade.time < a.trade.time ? b : a),
          null,
        );
        return (
          <div className="card replay" key={rule.id}>
            <h3>&ldquo;{text}&rdquo;</h3>
            {first ? (
              <p className="bad">
                Broken {violations.length} time{violations.length > 1 ? "s" : ""}. First: {fmtTime(first.trade.time)},{" "}
                {first.detail}. <TradeLink trade={first.trade} sample={r.sample} />
              </p>
            ) : (
              <p className="ok">Kept. No trade broke it.</p>
            )}
            <button className="secondary small" onClick={() => onPromise(rule)}>
              Make this promise
            </button>
          </div>
        );
      })}
      {r.poolsChecked < r.poolsTotal && (
        <p className="label">
          Pool data checked for {r.poolsChecked} of {r.poolsTotal} pools (credit budget); the rest are never counted
          against you.
        </p>
      )}
      <ShowApi sources={r.sources} title="Show all API calls" />
    </section>
  );
}
