// The promise record and its hash. The hash is stored on-chain in the jar (`rule_hash`),
// so the promise text can't be changed after the stake is locked.
// Uses Web Crypto, so the same code runs in the browser (promise form) and on the server (keeper).

import type { PromiseRule } from "./rules";

export type PromiseRecord = {
  version: 1;
  rule: PromiseRule;
  watched: string; // mainnet wallet the promise is about
  startsAt: string; // ISO
  deadline: string; // ISO
};

/** Canonical JSON: fixed key order, so the same promise always hashes the same. */
export function canonical(p: PromiseRecord): string {
  const rule =
    p.rule.id === "small-bets"
      ? { id: p.rule.id, maxUsd: p.rule.maxUsd }
      : p.rule.id === "no-newborns"
        ? { id: p.rule.id, minAgeHours: p.rule.minAgeHours }
        : { id: p.rule.id };
  return JSON.stringify({ version: p.version, rule, watched: p.watched, startsAt: p.startsAt, deadline: p.deadline });
}

/** sha256 of the canonical JSON: 32 bytes, the program's `rule_hash`. */
export async function ruleHash(p: PromiseRecord): Promise<Uint8Array> {
  return new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(p))));
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
