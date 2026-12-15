import { WSOL, type Trade } from "../lib/rules";

let n = 0;
/** A trade with sensible defaults: a $10 buy of COIN with SOL, in pool P1. */
export function trade(p: Partial<Trade> & { at?: string } = {}): Trade {
  const { at, ...rest } = p;
  return {
    txHash: `tx${++n}`,
    time: new Date(at ?? "2026-12-05T12:00:00Z"),
    kind: "buy",
    poolAddress: "P1",
    poolDex: "raydium",
    fromToken: WSOL,
    toToken: "COIN",
    volumeUsd: 10,
    priceToUsd: 1,
    anomalous: false,
    ...rest,
  };
}

export const ts = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);
