// Promise Jar devnet CLI: make, watch and settle real jars on the deployed program.
// Used for the live promise (docs/LIVE_PROMISE.md) and as the first real keeper.
//
//   npm run jar -- promise  --rule '{"id":"hold-sol"}' --watched <mainnet wallet> --deadline 2026-12-14T12:00:00Z
//   npm run jar -- create   --promise .data/promises/<hash>.json --witness <pubkey> --keeper <pubkey> --stake 0.05 --window 3600 --wallet <promiser keypair>
//   npm run jar -- accept   --jar <jar address> --wallet <witness keypair>
//   npm run jar -- status   [--jar <jar address>]          (no jar: list every jar of the program)
//   npm run jar -- check    --jar <jar address> [--send --wallet <keeper keypair>]
//   npm run jar -- settle-kept | settle-broken --jar <jar address> --wallet <any funded keypair>
//   npm run jar -- dispute | cancel --jar <jar address> --wallet <promiser keypair>
//   npm run jar -- fund     --to <pubkey> --sol 0.01 --wallet <payer keypair>   (devnet SOL for a witness's fee)
//
// Devnet only: it refuses any RPC URL that isn't devnet or localhost. It never creates keys or wallets;
// pass paths to keypairs you made yourself (solana-keygen). The promise record (canonical JSON) is
// saved in .data/promises/ (git-ignored) and checked against the jar's on-chain rule_hash before
// the keeper acts on it.

import { AnchorProvider, BN, Program, utils, Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PromiseJar } from "../web/lib/idl/promise_jar";
import type { Jar as MockJar, JarState as MockState } from "../web/lib/jar";
import { decide } from "../web/lib/keeper";
import { canonical, ruleHash, toHex, type PromiseRecord } from "../web/lib/promise";
import { ruleText, type PromiseRule } from "../web/lib/rules";
import { loadWallet, poolAges } from "../web/lib/wallet-data";

const ROOT = path.resolve(__dirname, "..");
try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch {
  /* no .env: defaults below; CoinGecko falls back to cached mode */
}
const DATA = path.join(ROOT, ".data");
const RPC = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
if (!/devnet|localhost|127\.0\.0\.1/.test(RPC)) {
  console.error(`Refusing ${RPC}: Promise Jar runs on devnet only.`);
  process.exit(2);
}
// The CoinGecko client keeps its cache in web/data (git-ignored).
process.chdir(path.join(ROOT, "web"));

// ---------- args ----------
const [cmd, ...rest] = process.argv.slice(2);
const args: Record<string, string | true> = {};
for (let i = 0; i < rest.length; i++) {
  const k = rest[i];
  if (!k.startsWith("--")) continue;
  const v = rest[i + 1];
  if (v === undefined || v.startsWith("--")) args[k.slice(2)] = true;
  else {
    args[k.slice(2)] = v;
    i++;
  }
}
const arg = (k: string, fallback?: string) => {
  const v = args[k];
  if (typeof v === "string") return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`missing --${k}`);
};

// ---------- program ----------
function loadKeypair(p: string) {
  const file = p.replace(/^~(?=\/)/, process.env.HOME ?? "~");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}
function program(walletPath?: string) {
  const idl = JSON.parse(readFileSync(path.join(ROOT, "web/lib/idl/promise_jar.json"), "utf8")) as PromiseJar;
  const id = process.env.NEXT_PUBLIC_PROGRAM_ID;
  if (id && !id.startsWith("your_")) (idl as { address: string }).address = id;
  if ((idl.address as string) === "11111111111111111111111111111111") {
    throw new Error("No program id yet: deploy first (docs/DEPLOY.md), or set NEXT_PUBLIC_PROGRAM_ID in .env.");
  }
  const kp = walletPath ? loadKeypair(walletPath) : Keypair.generate(); // read-only commands need no wallet
  const provider = new AnchorProvider(new Connection(RPC, "confirmed"), new Wallet(kp), { commitment: "confirmed" });
  return { p: new Program<PromiseJar>(idl, provider), kp, conn: provider.connection };
}
const explorer = (kind: "tx" | "address", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;
const iso = (s: number) => new Date(s * 1000).toISOString();

type OnChainJar = Awaited<ReturnType<Program<PromiseJar>["account"]["jar"]["fetch"]>>;
const stateName = (s: OnChainJar["state"]) => Object.keys(s)[0].replace(/^./, (c) => c.toUpperCase()) as MockState;

/** The on-chain jar in the shape lib/keeper.ts expects (same fields as the mock jar). */
function toMock(a: OnChainJar): MockJar {
  return {
    promiser: a.promiser.toBase58(),
    witness: a.witness.toBase58(),
    keeper: a.keeper.toBase58(),
    jarId: a.jarId.toNumber(),
    ruleHash: Buffer.from(a.ruleHash).toString("hex"),
    watched: a.watched.toBase58(),
    stakeLamports: a.stakeLamports.toNumber(),
    createdAt: a.createdAt.toNumber(),
    deadline: a.deadline.toNumber(),
    disputeWindowSecs: a.disputeWindowSecs.toNumber(),
    state: stateName(a.state),
    brokenAt: a.brokenAt.toNumber(),
    brokenTradeTs: a.brokenTradeTs.toNumber(),
    brokenTx: utils.bytes.bs58.encode(Buffer.from(a.brokenTx)),
    payout: null,
    log: [],
  };
}

function savedPromise(hashHex: string): PromiseRecord | null {
  const f = path.join(DATA, "promises", `${hashHex}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as PromiseRecord) : null;
}

function printJar(addr: PublicKey, a: OnChainJar) {
  const m = toMock(a);
  const pr = savedPromise(m.ruleHash);
  console.log(`jar ${addr.toBase58()}  ${explorer("address", addr.toBase58())}`);
  console.log(`  state ${m.state}, stake ${m.stakeLamports / LAMPORTS_PER_SOL} devnet SOL`);
  console.log(`  promise: ${pr ? `"${ruleText(pr.rule)}"` : "(record not in .data/promises)"} on ${m.watched}`);
  console.log(`  period ${iso(m.createdAt)} -> ${iso(m.deadline)}, dispute window ${m.disputeWindowSecs / 3600} h`);
  console.log(`  settle_kept possible after ${iso(m.deadline + m.disputeWindowSecs + 1)}`);
  if (m.state === "Broken") console.log(`  broken by ${m.brokenTx} at ${iso(m.brokenTradeTs)}`);
}

// ---------- commands ----------
async function main() {
  switch (cmd) {
    case "promise": {
      const rule = JSON.parse(arg("rule")) as PromiseRule;
      const rec: PromiseRecord = {
        version: 1,
        rule,
        watched: new PublicKey(arg("watched")).toBase58(),
        startsAt: arg("start", new Date().toISOString().replace(/\.\d+Z$/, "Z")),
        deadline: new Date(arg("deadline")).toISOString().replace(/\.\d+Z$/, "Z"),
      };
      const h = toHex(await ruleHash(rec));
      mkdirSync(path.join(DATA, "promises"), { recursive: true });
      const f = path.join(DATA, "promises", `${h}.json`);
      writeFileSync(f, canonical(rec) + "\n");
      console.log(`promise: "${ruleText(rule)}" on ${rec.watched}, until ${rec.deadline}`);
      console.log(`canonical JSON: ${canonical(rec)}`);
      console.log(`sha256 (rule_hash): ${h}`);
      console.log(`saved ${path.relative(ROOT, f)}`);
      return;
    }
    case "create": {
      const rec = JSON.parse(readFileSync(path.resolve(ROOT, arg("promise")), "utf8")) as PromiseRecord;
      const hash = await ruleHash(rec);
      const { p, kp } = program(arg("wallet"));
      const jarId = new BN(Date.now());
      const deadline = Math.floor(new Date(rec.deadline).getTime() / 1000);
      const stake = Math.round(Number(arg("stake", "0.05")) * LAMPORTS_PER_SOL);
      const window = Number(arg("window", String(48 * 3600)));
      const sig = await p.methods
        .create(jarId, [...hash], new PublicKey(rec.watched), new BN(deadline), new BN(window), new BN(stake))
        .accountsPartial({ promiser: kp.publicKey, witness: new PublicKey(arg("witness")), keeper: new PublicKey(arg("keeper")) })
        .rpc();
      const [jar] = PublicKey.findProgramAddressSync(
        [Buffer.from("jar"), kp.publicKey.toBuffer(), jarId.toArrayLike(Buffer, "le", 8)],
        p.programId,
      );
      mkdirSync(path.join(DATA, "jars"), { recursive: true });
      writeFileSync(path.join(DATA, "jars", `${jar.toBase58()}.json`), JSON.stringify({ jar: jar.toBase58(), jarId: jarId.toString(), ruleHash: toHex(hash), createTx: sig }, null, 2));
      console.log(`created: ${explorer("tx", sig)}`);
      printJar(jar, await p.account.jar.fetch(jar));
      console.log(`next: the witness runs  npm run jar -- accept --jar ${jar.toBase58()} --wallet <witness keypair>`);
      return;
    }
    case "accept": {
      const { p, kp } = program(arg("wallet"));
      const jar = new PublicKey(arg("jar"));
      const sig = await p.methods.accept().accountsPartial({ witness: kp.publicKey, jar }).rpc();
      console.log(`accepted: ${explorer("tx", sig)}`);
      printJar(jar, await p.account.jar.fetch(jar));
      return;
    }
    case "status": {
      const { p } = program();
      if (typeof args.jar === "string") {
        const jar = new PublicKey(args.jar);
        printJar(jar, await p.account.jar.fetch(jar));
      } else {
        const all = await p.account.jar.all();
        console.log(`${all.length} open jar(s) on ${p.programId.toBase58()}`);
        for (const j of all) printJar(j.publicKey, j.account);
      }
      return;
    }
    case "check": {
      // The keeper: verify the promise record against rule_hash, read CoinGecko, decide, optionally send.
      const send = args.send === true;
      const { p, kp, conn } = program(send ? arg("wallet") : undefined);
      const jar = new PublicKey(arg("jar"));
      const a = await p.account.jar.fetch(jar);
      const m = toMock(a);
      const rec = savedPromise(m.ruleHash);
      if (!rec) throw new Error(`No promise record for rule_hash ${m.ruleHash} in .data/promises/`);
      if (toHex(await ruleHash(rec)) !== m.ruleHash) throw new Error("Promise record doesn't match the on-chain rule_hash.");
      const chainNow = (await conn.getBlockTime(await conn.getSlot())) ?? Math.floor(Date.now() / 1000);
      const w = await loadWallet(m.watched, rec.rule.id === "no-newborns" ? undefined : 0);
      const d = decide(m, rec.rule, w.trades, poolAges(w.pools), chainNow);
      console.log(`"${ruleText(rec.rule)}" on ${m.watched}: ${w.trades.length} recent trades (${w.sources[0].endpoint}${w.sources[0].cached ? ", cached" : ", live"})`);
      console.log(`chain time ${iso(chainNow)}; decision: ${d.action}${"reason" in d ? ` (${d.reason})` : ""}`);
      if (d.action === "report_broken") console.log(`  breaking trade ${d.txSig} at ${iso(d.tradeTs)}: ${d.violation.detail}`);
      if (!send) return console.log("(dry run: add --send --wallet <keeper keypair> to act)");
      const accts = { jar, promiser: a.promiser, witness: a.witness };
      let sig: string | undefined;
      if (d.action === "report_broken") {
        sig = await p.methods
          .reportBroken([...utils.bytes.bs58.decode(d.txSig)], new BN(d.tradeTs))
          .accountsPartial({ keeper: kp.publicKey, jar })
          .rpc();
      } else if (d.action === "settle_kept") sig = await p.methods.settleKept().accountsPartial(accts).rpc();
      else if (d.action === "settle_broken") sig = await p.methods.settleBroken().accountsPartial(accts).rpc();
      console.log(sig ? `sent ${d.action}: ${explorer("tx", sig)}` : "nothing to send");
      return;
    }
    case "settle-kept":
    case "settle-broken":
    case "dispute":
    case "cancel": {
      const { p, kp } = program(arg("wallet"));
      const jar = new PublicKey(arg("jar"));
      const a = await p.account.jar.fetch(jar);
      const accts = { jar, promiser: a.promiser, witness: a.witness };
      const sig =
        cmd === "settle-kept"
          ? await p.methods.settleKept().accountsPartial(accts).rpc()
          : cmd === "settle-broken"
            ? await p.methods.settleBroken().accountsPartial(accts).rpc()
            : cmd === "dispute"
              ? await p.methods.dispute().accountsPartial({ promiser: kp.publicKey, jar }).rpc()
              : await p.methods.cancel().accountsPartial({ promiser: kp.publicKey, jar }).rpc();
      console.log(`${cmd}: ${explorer("tx", sig)}`);
      return;
    }
    case "fund": {
      const { kp, conn } = program(arg("wallet"));
      const sol = Number(arg("sol"));
      if (!(sol > 0 && sol <= 0.1)) throw new Error("--sol must be between 0 and 0.1 (fees only; this is devnet)");
      const { SystemProgram, Transaction, sendAndConfirmTransaction } = await import("@solana/web3.js");
      const tx = new Transaction().add(
        SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: new PublicKey(arg("to")), lamports: Math.round(sol * LAMPORTS_PER_SOL) }),
      );
      const sig = await sendAndConfirmTransaction(conn, tx, [kp]);
      console.log(`funded ${arg("to")} with ${sol} devnet SOL: ${explorer("tx", sig)}`);
      return;
    }
    case "saved": {
      const dir = path.join(DATA, "jars");
      for (const f of existsSync(dir) ? readdirSync(dir) : []) console.log(readFileSync(path.join(dir, f), "utf8"));
      return;
    }
    default:
      console.log(readFileSync(__filename, "utf8").split("\n").slice(0, 13).join("\n"));
      process.exit(cmd ? 2 : 0);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  if ((e as { logs?: string[] }).logs) console.error((e as { logs: string[] }).logs.join("\n"));
  process.exit(1);
});
