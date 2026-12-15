import type { TradeView } from "@/lib/api-types";

export const fmtTime = (iso: string | number) =>
  new Date(typeof iso === "number" ? iso * 1000 : iso).toUTCString().replace(/:\d\d GMT$/, " UTC");

export const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

/** Link to the trade on Solscan. Sample trades are made up, so they get no link. */
export function TradeLink({ trade, sample }: { trade: TradeView; sample: boolean }) {
  if (sample) return <span className="label">sample trade, not on-chain</span>;
  return (
    <a href={`https://solscan.io/tx/${trade.txHash}`} target="_blank" rel="noreferrer">
      see the trade
    </a>
  );
}
