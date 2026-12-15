"use client";
// Home: paste any address (or try the made-up sample wallet) -> receipt cards and a labelled replay
// -> make a promise -> a simulated jar with the program's rules; real devnet jars are listed read-only.
import { useRef, useState } from "react";
import { Attribution } from "@/components/Attribution";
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
      <h1>Promise Jar</h1>
      <p className="lede">
        A promise to a friend, enforced by your real trades. Lock a little SOL in a jar; CoinGecko checks your wallet.
        Break it, and your friend gets the jar.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          look(address);
        }}
      >
        <input
          placeholder="Paste any Solana wallet address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          aria-label="Solana wallet address"
        />
        <button disabled={loading || !address.trim()}>{loading ? "Reading…" : "Show my receipts"}</button>
      </form>
      <button className="secondary" disabled={loading} onClick={() => look(SAMPLE_WALLET)}>
        Try a sample wallet (made-up data)
      </button>

      {!result && !loading && (
        <ol className="how">
          <li>
            <b>Your receipts.</b> Paste a wallet. See your best early catch and the one habit behind most of your
            losing buys.
          </li>
          <li>
            <b>One promise.</b> Pick a rule your wallet can be checked on, put a small stake in a jar, and name a friend
            as witness.
          </li>
          <li>
            <b>The jar.</b> Break it and the keeper shows the exact trade: your friend gets the jar. Keep it and the stake
            comes back.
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
        Devnet only: stakes are test money. The jar program is live on devnet; promises made on this page are{" "}
        <b>simulated</b> with its exact rules, and any real jars on devnet are listed above.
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
