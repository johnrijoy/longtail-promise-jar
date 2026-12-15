"use client";
// The two receipt cards plus the labelled replay of all three rules.
import type { ReceiptsResponse } from "@/lib/api-types";
import type { PromiseRule } from "@/lib/rules";
import { ShowApi } from "./ShowApi";
import { fmtTime, TradeLink } from "./TradeLink";

const fmtDay = (t: number | string) =>
  new Date(typeof t === "number" ? t * 1000 : t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function ReceiptCards({ r, onPromise }: { r: ReceiptsResponse; onPromise: (rule: PromiseRule) => void }) {
  const tradesSrc = r.sources.filter((s) => s.endpoint.includes("/trades"));
  const poolSrc = (addr: string) => r.sources.filter((s) => s.endpoint.endsWith(`/pools/${addr}`));
  const ec = r.earlyCatch;
  const p = r.pattern;

  return (
    <section>
      <p className="meta">
        {r.sample && <span className="label sample">Sample data (made up)</span>} {r.tradeCount} trades
        {r.window && (
          <>
            {" "}· {fmtDay(r.window.from)} – {fmtDay(r.window.to)}
          </>
        )}
      </p>

      <div className="cards">
        <div className="card receipt good">
          <h3>Best early catch</h3>
          {ec ? (
            <>
              <p className="big-num ok">+{Math.round(ec.changePct)}%</p>
              <p>
                <b>{ec.poolName}</b>
                {ec.ageHoursAtBuy !== null && <>, bought {ec.ageHoursAtBuy.toFixed(1)} h after launch</>}
              </p>
              <p className="small-line">
                {fmtTime(ec.trade.time)} <TradeLink trade={ec.trade} sample={r.sample} />
              </p>
            </>
          ) : (
            <p>No buy in this window is up since.</p>
          )}
          <ShowApi sources={ec ? [...tradesSrc, ...poolSrc(ec.trade.poolAddress)] : tradesSrc} />
        </div>

        <div className="card receipt bad-card">
          <h3>Costliest habit</h3>
          {p ? (
            <>
              <p className="big-num bad">
                {p.caughtByRule} of {p.losingBuys}
              </p>
              <p>
                losing buys broke <b>&ldquo;{p.ruleText}&rdquo;</b>
              </p>
              <p className="total">
                <span>Lost so far</span>
                <b>≈ ${p.estLossUsd.toFixed(0)}</b>
              </p>
              <button onClick={() => onPromise(p.rule)}>Promise it: {p.ruleText}</button>
            </>
          ) : (
            <p>No losing buys found in this window.</p>
          )}
          <ShowApi sources={p ? [...tradesSrc, ...p.examples.flatMap((v) => poolSrc(v.trade.poolAddress))] : tradesSrc} />
        </div>
      </div>

      <h2 className="replay-h">
        <span className="label">Replay</span> If you&apos;d promised before these trades…
      </h2>
      <div className="scoreboard">
        {r.replay.map(({ rule, text, violations }) => {
          const first = violations.reduce<(typeof violations)[number] | null>(
            (a, b) => (!a || b.trade.time < a.trade.time ? b : a),
            null,
          );
          return (
            <div className="score-row" key={rule.id}>
              <div className={`score ${first ? "bad" : "ok"}`}>{first ? `×${violations.length}` : "✓"}</div>
              <div className="score-text">
                <b>&ldquo;{text}&rdquo;</b>
                <small>
                  {first ? (
                    <>
                      broken · first {fmtDay(first.trade.time)} <TradeLink trade={first.trade} sample={r.sample} />
                    </>
                  ) : (
                    "kept: no trade broke it"
                  )}
                </small>
              </div>
              <button className="secondary small" onClick={() => onPromise(rule)}>
                Make this promise
              </button>
            </div>
          );
        })}
      </div>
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
