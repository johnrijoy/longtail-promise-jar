// Writes the MADE-UP sample wallet into web/data/demo/ (committed), in the exact shape of the
// CoinGecko responses, so the app runs with no API key and a judge can click "Try a sample wallet".
//
// Honesty rules (docs/PLAN.md §6): this wallet, its pools, coins and transactions do not exist.
// Every screen that shows it says "Sample data (made up)". No real person's wallet is used.
//
// Run: npm run make-sample-data   (deterministic: same output every time)

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { cacheKey } from "../lib/coingecko-core";
import { SAMPLE_WALLET } from "../lib/sample";
import { WSOL } from "../lib/rules";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_USD = 180;
const FETCHED_AT = "2026-12-11T09:00:00.000Z";

// Seeded base58 strings, so fake addresses look like Solana ones but are reproducible.
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
let seed = 20261211;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const fake = (n: number) => Array.from({ length: n }, () => B58[Math.floor(rand() * 58)]).join("");

type PoolSpec = { name: string; createdAt: string; dex: string; buyPrice: number; nowPrice: number };
const POOLS: PoolSpec[] = [
  // the best early catch: bought 2 h after the pool opened, up 140%
  { name: "GLOW / SOL", createdAt: "2026-11-18T10:00:00Z", dex: "pump-fun", buyPrice: 0.0005, nowPrice: 0.0012 },
  // newborn losers (the costliest pattern)
  { name: "ZAPP / SOL", createdAt: "2026-11-20T21:30:00Z", dex: "pump-fun", buyPrice: 0.002, nowPrice: 0.0003 },
  { name: "MOTH / SOL", createdAt: "2026-11-24T03:10:00Z", dex: "pumpswap", buyPrice: 0.01, nowPrice: 0.0021 },
  { name: "RAFT / SOL", createdAt: "2026-11-29T14:00:00Z", dex: "pump-fun", buyPrice: 0.0007, nowPrice: 0.0001 },
  { name: "KIWI / USDC", createdAt: "2026-12-03T18:45:00Z", dex: "meteora", buyPrice: 0.05, nowPrice: 0.031 },
  // older pools
  { name: "BOLT / USDC", createdAt: "2026-06-02T00:00:00Z", dex: "raydium", buyPrice: 1.2, nowPrice: 0.95 },
  { name: "TIDE / SOL", createdAt: "2026-03-15T00:00:00Z", dex: "orca", buyPrice: 0.4, nowPrice: 0.46 },
];

const pools = POOLS.map((p) => ({ ...p, address: fake(44), mint: fake(44) }));

type T = { pool: number; at: string; kind: "buy" | "sell"; usd: number; via?: "USDC" };
const TRADES: T[] = [
  { pool: 0, at: "2026-11-18T12:02:00Z", kind: "buy", usd: 40 },
  { pool: 1, at: "2026-11-20T23:15:00Z", kind: "buy", usd: 120 },
  { pool: 6, at: "2026-11-22T09:00:00Z", kind: "buy", usd: 30 },
  { pool: 2, at: "2026-11-24T05:40:00Z", kind: "buy", usd: 45 },
  { pool: 1, at: "2026-11-25T16:20:00Z", kind: "sell", usd: 22 },
  { pool: 5, at: "2026-11-27T11:00:00Z", kind: "buy", usd: 45, via: "USDC" },
  { pool: 3, at: "2026-11-29T15:05:00Z", kind: "buy", usd: 90 },
  { pool: 0, at: "2026-12-01T08:30:00Z", kind: "sell", usd: 35 },
  { pool: 4, at: "2026-12-04T02:15:00Z", kind: "buy", usd: 45, via: "USDC" },
  { pool: 6, at: "2026-12-06T19:00:00Z", kind: "buy", usd: 25 },
  { pool: 3, at: "2026-12-07T02:14:00Z", kind: "sell", usd: 12 },
  { pool: 2, at: "2026-12-09T13:30:00Z", kind: "sell", usd: 16 },
];

function tradeRow(t: T) {
  const p = pools[t.pool];
  const quote = t.via === "USDC" ? USDC : WSOL;
  const quoteUsd = t.via === "USDC" ? 1 : SOL_USD;
  const coinAmt = t.usd / p.buyPrice;
  const quoteAmt = t.usd / quoteUsd;
  const [from, to, fromAmt, toAmt, pFrom, pTo] =
    t.kind === "buy"
      ? [quote, p.mint, quoteAmt, coinAmt, quoteUsd, p.buyPrice]
      : [p.mint, quote, coinAmt, quoteAmt, p.buyPrice, quoteUsd];
  const tx = fake(88);
  return {
    id: `solana_${tx}`,
    type: "trade" as const,
    attributes: {
      pool_address: p.address,
      pool_dex: p.dex,
      block_number: 380_000_000 + Math.floor(new Date(t.at).getTime() / 400 / 1000) % 10_000_000,
      block_timestamp: t.at,
      tx_hash: tx,
      tx_from_address: SAMPLE_WALLET,
      kind: t.kind,
      from_token_address: from,
      to_token_address: to,
      from_token_amount: String(fromAmt),
      to_token_amount: String(toAmt),
      price_from_in_usd: String(pFrom),
      price_to_in_usd: String(pTo),
      volume_in_usd: String(t.usd),
      is_anomalous: false,
    },
  };
}

async function save(dir: string, endpoint: string, data: unknown) {
  await writeFile(
    path.join(dir, cacheKey(endpoint)),
    JSON.stringify({ endpoint, fetchedAt: FETCHED_AT, sample: true, note: "MADE-UP sample data", data }, null, 1) + "\n",
  );
}

async function main() {
  const dir = path.join(process.cwd(), "data", "demo");
  await mkdir(dir, { recursive: true });
  const rows = TRADES.map(tradeRow).sort((a, b) => b.attributes.block_timestamp.localeCompare(a.attributes.block_timestamp));
  await save(dir, `/onchain/networks/solana/wallets/${SAMPLE_WALLET}/trades`, { data: rows, meta: {} });
  for (const p of pools) {
    const usdc = p.name.endsWith("USDC");
    await save(dir, `/onchain/networks/solana/pools/${p.address}`, {
      data: {
        id: `solana_${p.address}`,
        type: "pool",
        attributes: {
          address: p.address,
          name: p.name,
          pool_created_at: p.createdAt,
          reserve_in_usd: "25000",
          base_token_price_usd: String(p.nowPrice),
          quote_token_price_usd: String(usdc ? 1 : SOL_USD),
        },
        relationships: {
          base_token: { data: { id: `solana_${p.mint}`, type: "token" } },
          quote_token: { data: { id: `solana_${usdc ? USDC : WSOL}`, type: "token" } },
          dex: { data: { id: p.dex, type: "dex" } },
        },
      },
    });
  }
  console.log(`wrote ${1 + pools.length} sample responses to ${dir}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
