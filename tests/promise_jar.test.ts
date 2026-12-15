// Program tests for promise_jar, against a LOCAL validator (never devnet).
//
//   WSL:      bash scripts/wsl-deploy.sh --no-deploy   (build)
//             bash scripts/wsl-localnet.sh             (validator with the program loaded; leave it running)
//   Windows:  npm run test:program                     (this file)
//
// A real validator's clock can't be moved, so the time rules (deadline, 48 h -> 60 s demo window) are
// tested with short deadlines and the 60 s minimum window: those jars are created up front and checked
// after one wait of about 80 s. Every other case runs immediately.
// The same cases run against the TypeScript mirror in web/tests/jar.test.ts; keep the two in step.

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { AnchorProvider, BN, Program, Wallet } from "@coral-xyz/anchor";
import { ComputeBudgetProgram, Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import type { PromiseJar } from "../web/lib/idl/promise_jar";

const RPC = process.env.ANCHOR_PROVIDER_URL ?? "http://127.0.0.1:8899";
if (!/127\.0\.0\.1|localhost/.test(RPC)) throw new Error(`Program tests run on a local validator only, not ${RPC}`);

const H = 3600;
const WIN = 60; // the program's minimum dispute window
const STAKE = new BN(0.5 * LAMPORTS_PER_SOL);
const conn = new Connection(RPC, "confirmed");
const payer = Keypair.generate();
const promiser = Keypair.generate();
const witness = Keypair.generate();
const keeper = Keypair.generate();
const stranger = Keypair.generate();
const watched = Keypair.generate().publicKey; // stands in for the mainnet wallet
const ruleHash = [...createHash("sha256").update('{"version":1,"rule":{"id":"hold-sol"}}').digest()];
let program: Program<PromiseJar>;
let nextId = Date.now();
let nonce = 0;

async function airdrop(k: PublicKey, sol: number) {
  const sig = await conn.requestAirdrop(k, sol * LAMPORTS_PER_SOL);
  const bh = await conn.getLatestBlockhash();
  await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
}

before(async () => {
  // The IDL the deploy script copied back from the build (it carries the real program id).
  const idl = JSON.parse(readFileSync("web/lib/idl/promise_jar.json", "utf8")) as PromiseJar;
  if ((idl.address as string) === "11111111111111111111111111111111") throw new Error("Build first: bash scripts/wsl-deploy.sh --no-deploy");
  if (!(await conn.getAccountInfo(new PublicKey(idl.address)))?.executable) {
    throw new Error(`Program ${idl.address} isn't loaded on ${RPC}. Start it in WSL: bash scripts/wsl-localnet.sh`);
  }
  await airdrop(payer.publicKey, 100);
  for (const k of [promiser, witness, keeper, stranger]) await airdrop(k.publicKey, 10);
  program = new Program<PromiseJar>(idl, new AnchorProvider(conn, new Wallet(payer), { commitment: "confirmed" }));
});

/** Chain time (the program's Clock), not the laptop clock. */
const now = async () => (await conn.getBlockTime(await conn.getSlot("confirmed"))) ?? Math.floor(Date.now() / 1000);
const balance = (k: PublicKey) => conn.getBalance(k, "confirmed");
const closed = async (k: PublicKey) => (await conn.getAccountInfo(k, "confirmed")) === null;
/** A unique compute-limit instruction, so a retried call is never a duplicate transaction. */
const uniq = () => [ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 + nonce++ })];

async function expectError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    const logs = (e as { logs?: string[] }).logs ?? (e as { transactionLogs?: string[] }).transactionLogs ?? [];
    const text = String(e) + JSON.stringify(logs);
    assert.ok(text.includes(code), `expected ${code}, got: ${text.slice(0, 500)}`);
    return;
  }
  assert.fail(`expected ${code}, but the transaction succeeded`);
}

const jarPda = (id: number) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("jar"), promiser.publicKey.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)],
    program.programId,
  )[0];

async function create(o: { deadline?: number; window?: number; stake?: BN; witnessKey?: PublicKey } = {}) {
  const id = nextId++;
  const t = await now();
  await program.methods
    .create(new BN(id), ruleHash, watched, new BN(o.deadline ?? t + 72 * H), new BN(o.window ?? 48 * H), o.stake ?? STAKE)
    .accountsPartial({ promiser: promiser.publicKey, witness: o.witnessKey ?? witness.publicKey, keeper: keeper.publicKey, jar: jarPda(id) })
    .preInstructions(uniq())
    .signers([promiser])
    .rpc();
  return jarPda(id);
}
const fetchJar = (jar: PublicKey) => program.account.jar.fetch(jar, "confirmed");
const accept = (jar: PublicKey, signer = witness) =>
  program.methods.accept().accountsPartial({ witness: signer.publicKey, jar }).preInstructions(uniq()).signers([signer]).rpc();
const report = (jar: PublicKey, tradeTs: number, signer = keeper) =>
  program.methods
    .reportBroken([...Buffer.alloc(64, 7)], new BN(tradeTs))
    .accountsPartial({ keeper: signer.publicKey, jar })
    .preInstructions(uniq())
    .signers([signer])
    .rpc();
const dispute = (jar: PublicKey, signer = promiser) =>
  program.methods.dispute().accountsPartial({ promiser: signer.publicKey, jar }).preInstructions(uniq()).signers([signer]).rpc();
const payees = (jar: PublicKey, w = witness.publicKey) => ({ jar, promiser: promiser.publicKey, witness: w });
const settleBroken = (jar: PublicKey) => program.methods.settleBroken().accountsPartial(payees(jar)).preInstructions(uniq()).rpc();
const settleKept = (jar: PublicKey, w?: PublicKey) =>
  program.methods.settleKept().accountsPartial(payees(jar, w)).preInstructions(uniq()).rpc();
const resolve = (jar: PublicKey, uphold: boolean, signer = keeper) =>
  program.methods
    .resolveDispute(uphold)
    .accountsPartial({ keeper: signer.publicKey, ...payees(jar) })
    .preInstructions(uniq())
    .signers([signer])
    .rpc();
async function activeJar(o: { deadline?: number; window?: number } = {}) {
  const jar = await create(o);
  await accept(jar);
  return { jar, a: await fetchJar(jar) };
}

// ---------- immediate cases ----------

test("create locks the stake in the jar PDA, state Open", async () => {
  const jar = await create();
  const a = await fetchJar(jar);
  assert.deepEqual(a.state, { open: {} });
  assert.ok(a.witness.equals(witness.publicKey));
  assert.ok(a.keeper.equals(keeper.publicKey));
  assert.ok(a.watched.equals(watched));
  assert.deepEqual([...a.ruleHash], ruleHash);
  assert.ok((await balance(jar)) >= STAKE.toNumber());
});

test("create rejects a past deadline, a bad window, a zero stake and self-witnessing", async () => {
  await expectError(create({ deadline: (await now()) - 10 }), "DeadlineInPast");
  await expectError(create({ window: 59 }), "BadDisputeWindow");
  await expectError(create({ window: 7 * 24 * H + 1 }), "BadDisputeWindow");
  await expectError(create({ stake: new BN(0) }), "ZeroStake");
  await expectError(create({ witnessKey: promiser.publicKey }), "SelfWitness");
});

test("only the named witness can accept; Open -> Active, once", async () => {
  const jar = await create();
  await expectError(accept(jar, stranger), "ConstraintHasOne");
  await accept(jar);
  assert.deepEqual((await fetchJar(jar)).state, { active: {} });
  await expectError(accept(jar), "WrongState");
});

test("cancel refunds the promiser while Open and closes the jar; not once Active", async () => {
  const jar = await create();
  const before = await balance(promiser.publicKey);
  await program.methods.cancel().accountsPartial({ promiser: promiser.publicKey, jar }).preInstructions(uniq()).signers([promiser]).rpc();
  assert.ok(await closed(jar));
  assert.ok((await balance(promiser.publicKey)) > before + STAKE.toNumber() - 20_000); // minus fees
  const { jar: j2 } = await activeJar();
  await expectError(
    program.methods.cancel().accountsPartial({ promiser: promiser.publicKey, jar: j2 }).preInstructions(uniq()).signers([promiser]).rpc(),
    "WrongState",
  );
});

test("report_broken: keeper only, trade inside the period and not in the future", async () => {
  const { jar, a } = await activeJar();
  const created = a.createdAt.toNumber();
  await expectError(report(jar, created, stranger), "ConstraintHasOne");
  await expectError(report(jar, created - 1), "TradeOutsidePeriod");
  await expectError(report(jar, a.deadline.toNumber() + 1), "TradeOutsidePeriod");
  await expectError(report(jar, (await now()) + 3600), "TradeOutsidePeriod");
  await report(jar, created);
  const b = await fetchJar(jar);
  assert.deepEqual(b.state, { broken: {} });
  assert.equal(b.brokenTradeTs.toNumber(), created);
  assert.deepEqual([...b.brokenTx], [...Buffer.alloc(64, 7)]);
  await expectError(report(jar, created), "WrongState");
});

test("inside the window: settle_broken refused, settle_kept refused on a Broken jar", async () => {
  const { jar, a } = await activeJar();
  await report(jar, a.createdAt.toNumber());
  await expectError(settleBroken(jar), "WindowOpen");
  await expectError(settleKept(jar), "WrongState");
});

test("settle_kept before deadline + window is refused", async () => {
  const { jar } = await activeJar();
  await expectError(settleKept(jar), "NotYetDue");
});

for (const uphold of [true, false]) {
  test(`dispute, then resolve_dispute(${uphold}) ${uphold ? "pays the witness" : "refunds the promiser"} and closes the jar`, async () => {
    const { jar, a } = await activeJar();
    await report(jar, a.createdAt.toNumber());
    await expectError(dispute(jar, stranger), "ConstraintHasOne");
    await dispute(jar);
    assert.deepEqual((await fetchJar(jar)).state, { disputed: {} });
    await expectError(settleBroken(jar), "WrongState");
    await expectError(resolve(jar, uphold, stranger), "ConstraintHasOne");
    const w0 = await balance(witness.publicKey);
    const p0 = await balance(promiser.publicKey);
    await resolve(jar, uphold);
    assert.equal(await balance(witness.publicKey), uphold ? w0 + STAKE.toNumber() : w0);
    if (!uphold) assert.ok((await balance(promiser.publicKey)) >= p0 + STAKE.toNumber());
    assert.ok(await closed(jar));
  });
}

// ---------- time rules: set up now, check after one wait ----------

test("time rules: deadline, the dispute window, late reports, both settles", { timeout: 240_000 }, async () => {
  const t0 = await now();
  const deadline = t0 + 40; // room to create and accept four jars first
  const lateAccept = await create({ deadline, window: WIN }); // stays Open
  const late = await activeJar({ deadline, window: WIN }); // report after deadline + window
  const lastMoment = await activeJar({ deadline, window: WIN }); // report after the deadline, inside the window
  const kept = await activeJar({ deadline, window: WIN });
  const broken = await activeJar({ deadline: t0 + 72 * H, window: WIN });
  await report(broken.jar, broken.a.createdAt.toNumber());
  const brokenAt = (await fetchJar(broken.jar)).brokenAt.toNumber();

  // 1. Just after the deadline: late accept refused; a late report inside the window still works.
  while ((await now()) <= deadline + 1) await new Promise((r) => setTimeout(r, 2000));
  await expectError(accept(lateAccept), "DeadlinePassed");
  await report(lastMoment.jar, deadline);
  assert.deepEqual((await fetchJar(lastMoment.jar)).state, { broken: {} });

  // 2. After the windows: no more disputes or reports; settles pay out.
  const until = Math.max(deadline + WIN, brokenAt + WIN) + 2;
  while ((await now()) <= until) await new Promise((r) => setTimeout(r, 2000));

  await expectError(dispute(broken.jar), "WindowClosed");
  const w0 = await balance(witness.publicKey);
  await settleBroken(broken.jar); // anyone can crank: the fee payer is the provider wallet
  assert.equal(await balance(witness.publicKey), w0 + STAKE.toNumber());
  assert.ok(await closed(broken.jar));

  await expectError(report(late.jar, deadline), "ReportTooLate");

  await expectError(settleKept(kept.jar, stranger.publicKey), "ConstraintHasOne");
  const p0 = await balance(promiser.publicKey);
  await settleKept(kept.jar);
  assert.ok((await balance(promiser.publicKey)) >= p0 + STAKE.toNumber());
  assert.ok(await closed(kept.jar));
});
