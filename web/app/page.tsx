"use client";
// Home: paste any address (or try the made-up sample wallet) -> receipt cards and a labelled replay
// -> make a promise -> a simulated jar with the program's rules; real devnet jars are listed read-only.
import { useRef, useState } from "react";
import { Attribution } from "@/components/Attribution";
import { JarArt } from "@/components/JarArt";
import { JarView } from "@/components/JarView";
import { LiveJars } from "@/components/LiveJars";
import { PromiseForm, type Made } from "@/components/PromiseForm";
import { ReceiptCards } from "@/components/ReceiptCards";
import type { ReceiptsResponse } from "@/lib/api-types";
import { DEFAULT_RULES, type PromiseRule } from "@/lib/rules";
import { SAMPLE_WALLET } from "@/lib/sample";

const PROGRAM_ID = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(process.env.NEXT_PUBLIC_PROGRAM_ID ?? "")
  ? process.env.NEXT_PUBLIC_PROGRAM_ID
  : undefined;

export default function Home() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReceiptsResponse | null>(null);
  const [rule, setRule] = useState<PromiseRule | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const promiseRef = useRef<HTMLDivElement>(null);

  async function look(addr: string) {
    setAddress(addr);
    setLoading(true);
    setResult(null);
    setRule(null);
    setMade(null);
    try {
      const res = await fetch(`/api/receipts?address=${encodeURIComponent(addr.trim())}`);
      setResult(await res.json());
    } catch {
      setResult({ error: "Couldn't reach the server." } as ReceiptsResponse);
    } finally {
      setLoading(false);
    }
  }

  function startPromise(r: PromiseRule) {
    setRule(r);
    setMade(null);
    setTimeout(() => promiseRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <main>
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Promise Jar · Solana devnet</p>
          <h1>
            Break a promise,
            <br />
            <span className="hl">lose the jar.</span>
          </h1>
          <p className="lede">Your real trades are the referee. Your friend gets the jar.</p>
          <button className="big" disabled={loading} onClick={() => look(SAMPLE_WALLET)}>
            Try a sample wallet (made-up data)
          </button>
          <form
            className="addr"
            onSubmit={(e) => {
              e.preventDefault();
              look(address);
            }}
          >
            <input
              placeholder="…or paste any Solana wallet"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              aria-label="Solana wallet address"
            />
            <button className="secondary" disabled={loading || !address.trim()}>
              {loading ? "Reading…" : "Show my receipts"}
            </button>
          </form>
        </div>
        <div className="hero-jar" aria-hidden="true">
          <JarArt state="Active" />
          <span className="tag tag-a">your stake</span>
          <span className="tag tag-b">your friend</span>
        </div>
      </header>

      {!result && !loading && (
        <ol className="how">
          <li>
            <span className="ico">🧾</span>
            <b>Receipts</b>
            <small>your worst habit, from your trades</small>
          </li>
          <li>
            <span className="ico">🤝</span>
            <b>Promise</b>
            <small>one rule, a stake, a friend</small>
          </li>
          <li>
            <span className="ico">🫙</span>
            <b>Jar</b>
            <small>break it and it tips to them</small>
          </li>
        </ol>
      )}

      {result?.error && <p className="error">{result.error}</p>}
      {result && !result.error && <ReceiptCards r={result} onPromise={startPromise} />}

      {result && !result.error && (
        <div ref={promiseRef}>
          {made ? (
            <JarView key={made.jar.jarId} made={made} onReset={() => setMade(null)} />
          ) : (
            <PromiseForm
              key={JSON.stringify(rule)}
              watched={result.address}
              window={result.window}
              initialRule={rule ?? result.pattern?.rule ?? DEFAULT_RULES["no-newborns"]}
              onMade={setMade}
            />
          )}
        </div>
      )}

      {PROGRAM_ID && <LiveJars />}

      <footer className="foot">
        Devnet only · stakes are test money · jars made on this page are <b>simulated</b> with the program&apos;s exact
        rules.
        {PROGRAM_ID && (
          <>
            {" "}Program:{" "}
            <a href={`https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`} target="_blank" rel="noreferrer">
              {PROGRAM_ID.slice(0, 4)}…{PROGRAM_ID.slice(-4)}
            </a>
          </>
        )}
      </footer>
      <Attribution />
    </main>
  );
}
