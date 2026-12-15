"use client";
// "Live jars on devnet": a read-only view of the real promise_jar program. Open jars are decoded from
// their accounts; settled jars close (their stake is paid out), so the program's recent transactions
// are listed too, each with an Explorer link. Nothing here signs or sends anything.
import { useEffect, useState } from "react";
import type { LiveJarsView, OnchainJar } from "@/lib/onchain";
import { fmtTime, short } from "./TradeLink";
import { JarArt } from "./JarArt";

const ex = (kind: "address" | "tx", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;
const sol = (l: number) => `${(l / 1e9).toLocaleString(undefined, { maximumFractionDigits: 4 })} SOL`;
const STATE_TEXT: Record<OnchainJar["state"], string> = {
  Open: "Waiting for the witness to accept",
  Active: "Promise running",
  Broken: "Reported broken: dispute window open",
  Disputed: "Disputed: waiting for the keeper's ruling",
};
const IX_TEXT: Record<string, string> = {
  create: "Promise made, stake locked",
  accept: "Witness accepted",
  cancel: "Cancelled, stake refunded",
  report_broken: "Keeper reported a breaking trade",
  dispute: "Promiser disputed",
  resolve_dispute: "Keeper resolved the dispute",
  settle_broken: "Jar paid to the witness",
  settle_kept: "Promise kept: stake refunded",
};

export function LiveJars() {
  const [view, setView] = useState<LiveJarsView | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/jars");
      const j = await r.json();
      if (j.error) throw new Error(j.error);
      setView(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <section className="card live">
      <div className="live-head">
        <h2>
          Live jars on devnet <span className="label live-dot">real, read-only</span>
        </h2>
        <button className="secondary small" onClick={load} disabled={loading}>
          {loading ? "Reading…" : "Refresh"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {view && (
        <>
          <p className="note">
            Read straight from the <code>promise_jar</code> program on Solana devnet{" "}
            <a href={ex("address", view.programId)} target="_blank" rel="noreferrer">
              ({short(view.programId)} on Explorer)
            </a>
            . Stakes are devnet test money.
          </p>
          {view.jars.length === 0 ? (
            <div className="empty">
              <JarArt state="Empty" small />
              <div>
                <b>No jar is open right now.</b>
                <p className="note">
                  A jar only exists while a promise is running. When it settles, the program pays the stake out and
                  closes the account, so a finished promise lives on in the transactions below.
                  {view.recent.every((t) => t.instructions.length === 0) &&
                    " No promise has been made on devnet yet: the program's only transactions so far are its deploy. Promises made on this page are simulated."}
                </p>
              </div>
            </div>
          ) : (
            <ul className="live-jars">
              {view.jars.map((j) => (
                <li key={j.address}>
                  <JarArt state={j.state} small />
                  <div>
                    <b>{STATE_TEXT[j.state]}</b>
                    <div className="note">
                      {sol(j.stakeLamports)} staked · deadline {fmtTime(j.deadline)} · witness {short(j.witness)} ·
                      watching {short(j.watched)}
                    </div>
                    <div className="note">
                      <a href={ex("address", j.address)} target="_blank" rel="noreferrer">
                        jar account
                      </a>{" "}
                      · promise hash <code>{j.ruleHash.slice(0, 12)}…</code>
                      {j.brokenTx && (
                        <>
                          {" "}
                          ·{" "}
                          <a href={`https://solscan.io/tx/${j.brokenTx}`} target="_blank" rel="noreferrer">
                            the breaking trade (mainnet)
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h3>Recent program transactions</h3>
          {view.recent.length === 0 ? (
            <p className="note">None yet.</p>
          ) : (
            <ol className="log">
              {view.recent.map((t) => (
                <li key={t.signature}>
                  <small>{t.time ? fmtTime(t.time) : "time unknown"}</small>{" "}
                  {t.instructions.length
                    ? t.instructions.map((i) => IX_TEXT[i] ?? i).join(", ")
                    : "Program deployed or upgraded"}
                  {!t.ok && " (failed)"} ·{" "}
                  <a href={ex("tx", t.signature)} target="_blank" rel="noreferrer">
                    {short(t.signature)}
                  </a>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
