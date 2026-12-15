// Shapes of the API responses as the browser sees them (dates arrive as ISO strings).
import type { PromiseRule, RuleId } from "./rules";

export type SourceView = { endpoint: string; cached: boolean; fetchedAt: string; sample?: boolean };

export type TradeView = {
  txHash: string;
  time: string;
  kind: "buy" | "sell";
  poolAddress: string;
  poolDex: string;
  volumeUsd: number;
};
export type ViolationView = { rule: RuleId; detail: string; trade: TradeView };

export type ReceiptsResponse = {
  address: string;
  sample: boolean;
  tradeCount: number;
  window: { from: string; to: string } | null;
  earlyCatch: { trade: TradeView; poolName: string; ageHoursAtBuy: number | null; changePct: number } | null;
  pattern: {
    rule: PromiseRule;
    ruleText: string;
    losingBuys: number;
    caughtByRule: number;
    estLossUsd: number;
    examples: ViolationView[];
  } | null;
  replay: { rule: PromiseRule; text: string; violations: ViolationView[] }[];
  poolsChecked: number;
  poolsTotal: number;
  sources: SourceView[];
  error?: string;
};

export type KeeperDecisionView =
  | { action: "report_broken"; txSig: string; tradeTs: number; violation: ViolationView; checked: number }
  | { action: "settle_broken" | "settle_kept" | "none"; reason: string }
  | { action: "wait"; reason: string; checked?: number };

export type KeeperResponse = { decision: KeeperDecisionView; sample: boolean; sources: SourceView[]; error?: string };
