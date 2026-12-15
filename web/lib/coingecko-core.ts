// CoinGecko client. SERVER-SIDE ONLY: it reads COINGECKO_API_KEY from the environment.
// The Next.js app imports it through lib/coingecko.ts (which adds `server-only`);
// the keeper script imports this file directly.
//
// Every call returns the data plus a `source` record, which feeds the "Show the API" toggle.
// Responses can be cached to disk so the demo runs after the Analyst key expires (Dec 31).

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
/** Responses saved by live mode. Git-ignored: it may hold real wallets' data. */
const CACHE_DIR = () => path.join(process.cwd(), "data", "cache"); // run from web/ (the CLIs chdir there)
/** Committed demo data: only the made-up sample wallet (scripts/make-sample-data.ts) or allowed wallets. */
const DEMO_DIR = () => path.join(process.cwd(), "data", "demo");

/**
 * live: call the API and write the cache. cached: read saved responses only (no key needed).
 * With no key set, the client falls back to cached, so a fresh clone runs on the sample data.
 */
export type Mode = "live" | "cached";
export const mode = (): Mode =>
  process.env.DEMO_MODE === "cached" || !process.env.COINGECKO_API_KEY ? "cached" : "live";

export type Source = { endpoint: string; cached: boolean; fetchedAt: string; sample?: boolean };
export type CgResult<T> = { data: T; source: Source };

export class NotCachedError extends Error {
  constructor(public endpoint: string) {
    super(
      "No saved data for this wallet, and the app is running without a CoinGecko key (cached mode). Try the sample wallet.",
    );
    this.name = "NotCachedError";
  }
}

export function cacheKey(p: string) {
  return createHash("sha1").update(p).digest("hex") + ".json";
}

async function readSaved(p: string) {
  for (const dir of [CACHE_DIR(), DEMO_DIR()]) {
    try {
      return JSON.parse(await readFile(path.join(dir, cacheKey(p)), "utf8")) as {
        fetchedAt: string;
        sample?: boolean;
        data: unknown;
      };
    } catch {
      /* try the next folder */
    }
  }
  return null;
}

export async function cgGet<T>(p: string): Promise<CgResult<T>> {
  if (mode() === "cached") {
    const raw = await readSaved(p);
    if (!raw) throw new NotCachedError(p);
    return {
      data: raw.data as T,
      source: { endpoint: p, cached: true, fetchedAt: raw.fetchedAt, ...(raw.sample ? { sample: true } : {}) },
    };
  }
  // Demo files answer first even in live mode, so the made-up sample wallet never hits the API.
  const saved = await readSaved(p);
  if (saved?.sample) {
    return { data: saved.data as T, source: { endpoint: p, cached: true, fetchedAt: saved.fetchedAt, sample: true } };
  }
  const res = await fetch(BASE + p, {
    headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY!, accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} for ${p}`);
  const data = (await res.json()) as T;
  const fetchedAt = new Date().toISOString();
  await mkdir(CACHE_DIR(), { recursive: true });
  await writeFile(path.join(CACHE_DIR(), cacheKey(p)), JSON.stringify({ endpoint: p, fetchedAt, data }));
  return { data, source: { endpoint: p, cached: false, fetchedAt } };
}

// ---------- Typed endpoints (field names checked against a live response on 2026-12-10) ----------

export type WalletTradeAttrs = {
  pool_address: string;
  pool_dex: string; // e.g. "pump-fun", "pumpswap", "raydium", "meteora-dlmm-pro"
  block_number: number;
  block_timestamp: string; // ISO
  tx_hash: string;
  tx_from_address: string;
  kind: "buy" | "sell";
  from_token_address: string;
  to_token_address: string;
  from_token_amount: string;
  to_token_amount: string;
  price_from_in_usd: string;
  price_to_in_usd: string;
  volume_in_usd: string;
  is_anomalous: boolean;
};
export type WalletTrades = {
  data: { id: string; type: "trade"; attributes: WalletTradeAttrs }[];
  meta?: { next_cursor?: string };
};

/** Up to 100 trades per page, windows of 30 days or less. Pagination parameter: TODO confirm `cursor`. */
export function walletTrades(address: string, cursor?: string) {
  const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return cgGet<WalletTrades>(`/onchain/networks/solana/wallets/${address}/trades${q}`);
}

/** Token transfers. Note: no native SOL (docs, Dec 2026). */
export function walletTransfers(address: string) {
  return cgGet<unknown>(`/onchain/networks/solana/wallets/${address}/transfers`);
}

/** All-time PnL. This path form is the one that works; /onchain/networks/solana/wallets/{a}/pnl is 404. */
export function walletPnl(address: string) {
  return cgGet<unknown>(`/onchain/wallets/${address}/pnl?networks=solana`);
}

export type PoolAttrs = {
  address: string;
  name: string;
  pool_created_at: string | null;
  reserve_in_usd: string;
  base_token_price_usd: string;
  quote_token_price_usd: string;
};
type Rel = { data: { id: string; type: string } };
export type PoolResponse = {
  data: {
    attributes: PoolAttrs;
    /** Token ids look like "solana_<mint address>". */
    relationships?: { base_token?: Rel; quote_token?: Rel; dex?: Rel };
  };
};
export function pool(address: string) {
  return cgGet<PoolResponse>(`/onchain/networks/solana/pools/${address}`);
}

/** Candles before a timestamp, for the "No chasing" rule (stretch). */
export function poolOhlcv(address: string, timeframe: "minute" | "hour" | "day", beforeTs: number) {
  return cgGet<unknown>(
    `/onchain/networks/solana/pools/${address}/ohlcv/${timeframe}?before_timestamp=${beforeTs}&limit=100`,
  );
}
