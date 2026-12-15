"use client";
// Make a promise: rule, deadline, stake, witness, dispute window.
// Creates a SIMULATED jar (lib/jar.ts, same rules as the program). The program is live on devnet, but
// browser wallet transactions aren't built yet: real jars are made with the jar CLI and shown in LiveJars.
import { useState } from "react";
import { SOLANA_ADDRESS } from "@/lib/address";
import * as J from "@/lib/jar";
import { ruleHash, toHex, type PromiseRecord } from "@/lib/promise";
import { ruleText, type PromiseRule } from "@/lib/rules";

export type Mode = "replay" | "live";
export type Made = { jar: J.Jar; promise: PromiseRecord; rule: PromiseRule; mode: Mode };

/** The keeper's address in the simulation. On devnet: the keeper keypair's public key. */
export const SIM_KEEPER = "keeper";
export const SIM_PROMISER = "you";
/** A made-up witness address for trying the flow alone. */
export const DEMO_WITNESS = "Fr1endWitnessMadeUp1111111111111111111111";

const dtLocal = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 16);

export function PromiseForm({
  watched,
  window,
  initialRule,
  onMade,
}: {
  watched: string;
  window: { from: string; to: string } | null;
  initialRule: PromiseRule;
  onMade: (m: Made) => void;
}) {
  const now = Math.floor(Date.now() / 1000);
  const [rule, setRule] = useState<PromiseRule>(initialRule);
  const [mode, setMode] = useState<Mode>(window ? "replay" : "live");
  const [deadline, setDeadline] = useState(dtLocal(now + 3 * 86400));
  const [stake, setStake] = useState("0.05");
  const [witness, setWitness] = useState("");
  const [windowSecs, setWindowSecs] = useState(J.DEFAULT_DISPUTE_WINDOW_SECS);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!SOLANA_ADDRESS.test(witness.trim())) return setError("The witness needs a Solana address.");
    if (witness.trim() === watched) return setError("You can't be your own witness.");
    const sol = Number(stake);
    if (!(sol >= 0.01)) return setError("Stake at least 0.01 devnet SOL, so the witness payout clears rent.");

    // Replay: the jar opens just before the first trade in the window and ends just after the last.
    const createdAt = mode === "replay" && window ? Math.floor(new Date(window.from).getTime() / 1000) - 60 : now;
    const end =
      mode === "replay" && window
        ? Math.floor(new Date(window.to).getTime() / 1000) + 60
        : Math.floor(new Date(deadline + "Z").getTime() / 1000);
    const promise: PromiseRecord = {
      version: 1,
      rule,
      watched,
      startsAt: new Date(createdAt * 1000).toISOString(),
      deadline: new Date(end * 1000).toISOString(),
    };
    try {
      const jar = J.create(
        {
          promiser: SIM_PROMISER,
          witness: witness.trim(),
          keeper: SIM_KEEPER,
          jarId: Date.now(),
          ruleHash: toHex(await ruleHash(promise)),
          watched,
          deadline: end,
          disputeWindowSecs: windowSecs,
          stakeLamports: Math.round(sol * J.LAMPORTS_PER_SOL),
        },
        createdAt,
      );
      onMade({ jar, promise, rule, mode });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="card promise-form" onSubmit={submit}>
      <h2>Make a promise</h2>
      <label>
        I promise:
        <select
          value={rule.id}
          onChange={(e) => {
            const id = e.target.value as PromiseRule["id"];
            setRule(id === "small-bets" ? { id, maxUsd: 50 } : id === "no-newborns" ? { id, minAgeHours: 24 } : { id });
          }}
        >
          <option value="small-bets">Small bets: no single buy over $X</option>
          <option value="no-newborns">No newborns: no coins younger than X hours</option>
          <option value="hold-sol">Hold: no swapping my SOL</option>
        </select>
      </label>
      {rule.id === "small-bets" && (
        <label>
          Max buy (USD)
          <input type="number" min={1} value={rule.maxUsd} onChange={(e) => setRule({ id: "small-bets", maxUsd: Number(e.target.value) })} />
        </label>
      )}
      {rule.id === "no-newborns" && (
        <label>
          Minimum pool age (hours)
          <input type="number" min={1} value={rule.minAgeHours} onChange={(e) => setRule({ id: "no-newborns", minAgeHours: Number(e.target.value) })} />
        </label>
      )}
      <p className="promise-text">&ldquo;{ruleText(rule)}&rdquo;</p>

      <fieldset>
        <legend>When</legend>
        <label className="inline">
          <input type="radio" checked={mode === "replay"} disabled={!window} onChange={() => setMode("replay")} />
          <span className="label">Replay</span> over the trades above (past dates, simulated clock)
        </label>
        <label className="inline">
          <input type="radio" checked={mode === "live"} onChange={() => setMode("live")} /> From now until
          <input type="datetime-local" value={deadline} disabled={mode !== "live"} onChange={(e) => setDeadline(e.target.value)} /> UTC
        </label>
      </fieldset>

      <label>
        Stake (devnet SOL, test money)
        <input type="number" step="0.01" min="0.01" value={stake} onChange={(e) => setStake(e.target.value)} />
      </label>
      <label>
        Witness: your friend&apos;s Solana address (they get the jar if you break it)
        <input value={witness} placeholder="Friend's address" onChange={(e) => setWitness(e.target.value)} />
      </label>
      <button type="button" className="secondary small" onClick={() => setWitness(DEMO_WITNESS)}>
        Use a made-up witness
      </button>
      <label>
        Dispute window
        <select value={windowSecs} onChange={(e) => setWindowSecs(Number(e.target.value))}>
          <option value={J.DEFAULT_DISPUTE_WINDOW_SECS}>48 hours (default)</option>
          <option value={J.MIN_DISPUTE_WINDOW_SECS}>60 seconds (demo setting)</option>
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      <button>Lock the stake in the jar</button>
      <p className="note">
        This makes a <b>simulated jar</b> in your browser that follows the devnet program&apos;s exact rules. No wallet
        is needed and no money moves. Real jars on devnet are listed under &ldquo;Live jars on devnet&rdquo;.
      </p>
    </form>
  );
}
