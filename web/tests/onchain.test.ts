import { test } from "node:test";
import assert from "node:assert/strict";
import { base58, decodeJar, instructionNames, JAR_DISCRIMINATOR, JAR_SIZE } from "../lib/onchain";

test("base58 matches known encodings", () => {
  assert.equal(base58(new Uint8Array(32)), "11111111111111111111111111111111");
  assert.equal(base58(Uint8Array.from([0, 0, 1])), "112");
  assert.equal(base58(Buffer.from("hello world")), "StV1DL6CwTryKyV");
});

test("decodeJar reads the Borsh layout of the program's Jar account", () => {
  const b = Buffer.alloc(JAR_SIZE);
  let o = 0;
  JAR_DISCRIMINATOR.copy(b, o); o += 8;
  b.fill(1, o, o + 32); o += 32; // promiser
  b.fill(2, o, o + 32); o += 32; // witness
  b.fill(3, o, o + 32); o += 32; // keeper
  b.writeBigUInt64LE(42n, o); o += 8;
  b.fill(0xab, o, o + 32); o += 32; // rule hash
  b.fill(4, o, o + 32); o += 32; // watched
  b.writeBigUInt64LE(50_000_000n, o); o += 8;
  b.writeBigInt64LE(1_765_600_000n, o); o += 8;
  b.writeBigInt64LE(1_765_700_000n, o); o += 8;
  b.writeBigInt64LE(3600n, o); o += 8;
  b[o++] = 2; // Broken
  b.writeBigInt64LE(1_765_650_000n, o); o += 8;
  b.writeBigInt64LE(1_765_640_000n, o); o += 8;
  b.fill(9, o, o + 64); o += 64;
  b[o++] = 254;
  assert.equal(o, JAR_SIZE);
  const j = decodeJar("JarAddr", b);
  assert.equal(j.promiser, base58(Buffer.alloc(32, 1)));
  assert.equal(j.witness, base58(Buffer.alloc(32, 2)));
  assert.equal(j.jarId, "42");
  assert.equal(j.ruleHash, "ab".repeat(32));
  assert.equal(j.stakeLamports, 50_000_000);
  assert.equal(j.deadline, 1_765_700_000);
  assert.equal(j.disputeWindowSecs, 3600);
  assert.equal(j.state, "Broken");
  assert.equal(j.brokenTradeTs, 1_765_640_000);
  assert.equal(j.brokenTx, base58(Buffer.alloc(64, 9)));
  b[8 + 96 + 8 + 32 + 32 + 8 + 24] = 1; // Active
  b.fill(0, JAR_SIZE - 65, JAR_SIZE - 1);
  assert.equal(decodeJar("x", b).brokenTx, null);
  assert.throws(() => decodeJar("x", Buffer.alloc(JAR_SIZE)), /Not a Jar/);
});

test("instructionNames reads Anchor logs for our program only", () => {
  const P = "Prog111";
  const logs = [
    "Program ComputeBudget111111111111111111111111111111 invoke [1]",
    "Program log: Instruction: Unrelated",
    "Program ComputeBudget111111111111111111111111111111 success",
    `Program ${P} invoke [1]`,
    "Program log: Instruction: SettleKept",
    `Program ${P} success`,
  ];
  assert.deepEqual(instructionNames(logs, P), ["settle_kept"]);
});
