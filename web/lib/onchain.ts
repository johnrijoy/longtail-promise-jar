// Read-only view of the promise_jar program on devnet: open jars (decoded from the account bytes) and
// the program's recent transactions (instruction names from the logs). Pure decoding is exported for tests.
// No wallet, no keys, no API key: plain JSON-RPC reads against a devnet endpoint.
import { createHash } from "node:crypto";

export const DEVNET_RPC = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

export const JAR_DISCRIMINATOR = createHash("sha256").update("account:Jar").digest().subarray(0, 8);
/** 8 discriminator + 3 keys + jar_id + rule_hash + watched + stake + 3 times + state + 2 times + tx + bump. */
export const JAR_SIZE = 8 + 32 * 3 + 8 + 32 + 32 + 8 + 8 * 3 + 1 + 8 + 8 + 64 + 1;
export const STATES = ["Open", "Active", "Broken", "Disputed"] as const;

export type OnchainJar = {
  address: string;
  promiser: string;
  witness: string;
  keeper: string;
  jarId: string;
  ruleHash: string;
  watched: string;
  stakeLamports: number;
  createdAt: number;
  deadline: number;
  disputeWindowSecs: number;
  state: (typeof STATES)[number];
  brokenAt: number;
  brokenTradeTs: number;
  brokenTx: string | null;
};

/** Decode a Jar account (Anchor/Borsh layout of `pub struct Jar` in programs/promise_jar/src/lib.rs). */
export function decodeJar(address: string, data: Uint8Array): OnchainJar {
  if (data.length < JAR_SIZE) throw new Error("Not a Jar account: too short");
  for (let i = 0; i < 8; i++) if (data[i] !== JAR_DISCRIMINATOR[i]) throw new Error("Not a Jar account");
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let o = 8;
  const key = () => base58(data.subarray(o, (o += 32)));
  const u64 = () => ((o += 8), v.getBigUint64(o - 8, true));
  const i64 = () => ((o += 8), Number(v.getBigInt64(o - 8, true)));
  const promiser = key();
  const witness = key();
  const keeper = key();
  const jarId = u64().toString();
  const ruleHash = Buffer.from(data.subarray(o, (o += 32))).toString("hex");
  const watched = key();
  const stakeLamports = Number(u64());
  const createdAt = i64();
  const deadline = i64();
  const disputeWindowSecs = i64();
  const state = STATES[data[o++]] ?? "Open";
  const brokenAt = i64();
  const brokenTradeTs = i64();
  const tx = data.subarray(o, (o += 64));
  return {
    address,
    promiser,
    witness,
    keeper,
    jarId,
    ruleHash,
    watched,
    stakeLamports,
    createdAt,
    deadline,
    disputeWindowSecs,
    state,
    brokenAt,
    brokenTradeTs,
    brokenTx: tx.some((b) => b !== 0) ? base58(tx) : null,
  };
}

/** "Program log: Instruction: SettleKept" -> "settle_kept". */
export function instructionNames(logs: string[], programId: string): string[] {
  const names: string[] = [];
  let depth = 0;
  for (const l of logs) {
    if (l.startsWith(`Program ${programId} invoke`)) depth++;
    else if (l.startsWith(`Program ${programId} success`) || l.startsWith(`Program ${programId} failed`)) depth--;
    const m = depth > 0 ? /^Program log: Instruction: (\w+)$/.exec(l) : null;
    if (m) names.push(m[1].replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase());
  }
  return names;
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(DEVNET_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result as T;
}

export type ProgramTx = { signature: string; time: number | null; ok: boolean; instructions: string[] };
export type LiveJarsView = {
  programId: string;
  cluster: "devnet";
  deployed: boolean;
  jars: OnchainJar[];
  recent: ProgramTx[];
  readAt: string;
};

export async function readProgram(programId: string, recentLimit = 12): Promise<LiveJarsView> {
  const info = await rpc<{ value: { executable: boolean } | null }>("getAccountInfo", [programId, { encoding: "base64" }]);
  const deployed = !!info.value?.executable;
  const accounts = deployed
    ? await rpc<{ pubkey: string; account: { data: [string, string] } }[]>("getProgramAccounts", [
        programId,
        { encoding: "base64", filters: [{ memcmp: { offset: 0, bytes: base58(JAR_DISCRIMINATOR) } }] },
      ])
    : [];
  const jars = accounts.map((a) => decodeJar(a.pubkey, Buffer.from(a.account.data[0], "base64")));
  jars.sort((a, b) => b.createdAt - a.createdAt);

  const sigs = deployed
    ? await rpc<{ signature: string; blockTime: number | null; err: unknown }[]>("getSignaturesForAddress", [
        programId,
        { limit: recentLimit },
      ])
    : [];
  const recent = await Promise.all(
    sigs.map(async (s) => {
      let instructions: string[] = [];
      try {
        const tx = await rpc<{ meta: { logMessages: string[] | null } | null } | null>("getTransaction", [
          s.signature,
          { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
        ]);
        instructions = instructionNames(tx?.meta?.logMessages ?? [], programId);
      } catch {
        // a missing transaction just shows without names
      }
      return { signature: s.signature, time: s.blockTime, ok: s.err === null, instructions };
    }),
  );
  return { programId, cluster: "devnet", deployed, jars, recent, readAt: new Date().toISOString() };
}
