// Make the two devnet-only keypairs the live promise needs: a witness and a keeper.
//   npm run demo-keys                 (writes .data/keys/witness.json and .data/keys/keeper.json)
// Run it only with the owner's go-ahead. It never overwrites an existing file and never touches mainnet.
// .data/ is git-ignored; these keys hold devnet test money only.
import { Keypair } from "@solana/web3.js";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(__dirname, "..", ".data", "keys");
mkdirSync(dir, { recursive: true });
for (const name of ["witness", "keeper"]) {
  const f = path.join(dir, `${name}.json`);
  if (existsSync(f)) {
    console.log(`${name}: kept the existing ${path.relative(process.cwd(), f)}`);
    continue;
  }
  const kp = Keypair.generate();
  writeFileSync(f, JSON.stringify([...kp.secretKey]), { mode: 0o600 });
  console.log(`${name}: ${kp.publicKey.toBase58()}  (${path.relative(process.cwd(), f)})`);
}
