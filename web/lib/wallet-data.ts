// Loads everything the app needs about one wallet: its recent trades and, for the pools it bought
// in, the pool's age and current prices. Used by the receipts route, the keeper route and the keeper
// script. Server-side only (it goes through the CoinGecko client); the Next.js routes import it
// after `import "server-only"`.

import { pool, walletTrades, type PoolResponse, type Source } from "./coingecko-core";
import { normalizeTrade, type Trade } from "./rules";

/** Credit budget per wallet: pool lookups beyond this are skipped (and the UI says so). */
export const MAX_POOL_LOOKUPS = 25;

export type PoolInfo = {
  address: string;
  name: string;
  createdAt: Date | null;
  /** token mint -> current USD price, for the pool's two tokens */
  priceUsd: Record<string, number>;
};

export type WalletData = {
  address: string;
  trades: Trade[]; // newest first, as CoinGecko returns them
  pools: Map<string, PoolInfo>;
  poolsTotal: number;
  sources: Source[];
};

const mintOf = (id?: string) => (id?.startsWith("solana_") ? id.slice("solana_".length) : id);

export function poolInfoFrom(r: PoolResponse): PoolInfo {
  const a = r.data.attributes;
  const rel = r.data.relationships ?? {};
  const priceUsd: Record<string, number> = {};
  const base = mintOf(rel.base_token?.data.id);
  const quote = mintOf(rel.quote_token?.data.id);
  if (base && a.base_token_price_usd) priceUsd[base] = Number(a.base_token_price_usd);
  if (quote && a.quote_token_price_usd) priceUsd[quote] = Number(a.quote_token_price_usd);
  return { address: a.address, name: a.name, createdAt: a.pool_created_at ? new Date(a.pool_created_at) : null, priceUsd };
}

export async function loadWallet(address: string, maxPools = MAX_POOL_LOOKUPS): Promise<WalletData> {
  const sources: Source[] = [];
  const tr = await walletTrades(address);
  sources.push(tr.source);
  const trades = tr.data.data.map((d) => normalizeTrade(d.attributes));

  const pools = new Map<string, PoolInfo>();
  const buyPools = [...new Set(trades.filter((t) => t.kind === "buy").map((t) => t.poolAddress))];
  for (const p of buyPools.slice(0, maxPools)) {
    const r = await pool(p);
    sources.push(r.source);
    pools.set(p, poolInfoFrom(r.data));
  }
  return { address, trades, pools, poolsTotal: buyPools.length, sources };
}

export function poolAges(pools: Map<string, PoolInfo>) {
  return new Map([...pools].map(([k, v]) => [k, v.createdAt] as const));
}
