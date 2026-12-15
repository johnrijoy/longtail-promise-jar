#!/usr/bin/env bash
# Promise Jar: one-command devnet deploy from WSL (Ubuntu). See docs/DEPLOY.md.
#
#   bash scripts/wsl-deploy.sh                 # check wallet, build, keys sync, deploy, .env, smoke check
#   bash scripts/wsl-deploy.sh --no-deploy     # build only (needs no SOL); then run the program tests (below)
#   bash scripts/wsl-deploy.sh --wallet-only   # just show (or create) the deploy wallet and its balance
#
# Program tests: Node isn't in WSL, so they run from Windows against a local validator in WSL:
#   WSL:      bash scripts/wsl-localnet.sh     (leave it running)
#   Windows:  npm run test:program             (in the repo folder)
#
# Build recipe (2026-12-12, same as Knife Guard): Anchor 0.31.1 pins Solana 2.1.0 (Anchor.toml
# [toolchain] solana_version), whose platform tools (cargo 1.79) can't parse a dependency that needs
# edition2024. What works: the cargo-build-sbf from the Solana 4.1.2 release, called directly, then
# the IDL built separately with `anchor idl build`. Override the release with PJ_SBF_RELEASE.
# Never run this while another chat is building in WSL: the toolchain is shared.
#
# Run it from the repo folder inside WSL:
#   cd "/mnt/c/Users/<you>/.../projects/promise-jar" && bash scripts/wsl-deploy.sh
#
# The Windows path has spaces, which break Rust builds, so it builds in ~/promise-jar-build and copies
# back: lib.rs + Anchor.toml (real program id), web/lib/idl/ (real IDL + types),
# .data/deploy/promise_jar-keypair.json (program keypair, git-ignored; keeps the program id stable).
# Devnet only. Never mainnet. Safe to re-run.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$HOME/promise-jar-build"
WALLET="$HOME/.config/solana/id.json"
MIN_SOL=2  # rough; the build step prints the exact rent for this program size
SBF_RELEASE="${PJ_SBF_RELEASE:-4.1.2}"
# Devnet has SIMD-0500 active: only SBPF v3 programs deploy (older ones fail with
# "sbpf_version required by the executable which are not enabled").
SBF_ARCH="${PJ_SBF_ARCH:-v3}"
SBF_BIN="$HOME/.local/share/solana/install/releases/$SBF_RELEASE/solana-release/bin/cargo-build-sbf"
WALLET_ONLY=0
NO_DEPLOY=0
for a in "$@"; do
  case "$a" in
    --no-deploy) NO_DEPLOY=1 ;;
    --skip-tests) ;; # kept for compatibility: tests run separately (see above)
    --wallet-only) WALLET_ONLY=1 ;;
    *) echo "unknown option $a"; exit 1 ;;
  esac
done

step() { printf '\n==> %s\n' "$*"; }
# Non-login shells (e.g. `wsl -- bash script`) may not have the toolchain on PATH.
export PATH="$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$HOME/.avm/bin:$PATH"
need() { command -v "$1" >/dev/null 2>&1 || { echo "Missing '$1'. $2"; exit 1; }; }

need solana "Install the Solana toolchain first: docs/DEPLOY.md, step 1."
need solana-keygen "Install the Solana toolchain first: docs/DEPLOY.md, step 1."

step "Devnet wallet"
solana config set --url devnet >/dev/null
if [ ! -f "$WALLET" ]; then
  # Only reached when YOU run this script: it makes a devnet-only deploy wallet (no real money).
  solana-keygen new --no-bip39-passphrase --silent --outfile "$WALLET"
  echo "Created a new DEVNET-ONLY deploy wallet at $WALLET"
fi
ADDR="$(solana address)"
echo "Deploy wallet: $ADDR (the same wallet can deploy Knife Guard too)"
bal() { solana balance --lamports 2>/dev/null | awk '{print int($1/1000000000)}'; }
BAL="$(bal)"
echo "Balance: ${BAL} SOL (need about ${MIN_SOL})"
if [ "$BAL" -lt "$MIN_SOL" ] && [ "$NO_DEPLOY" = 0 ]; then
  echo "Trying the devnet airdrop (rate-limited; may fail)..."
  for _ in 1 2; do solana airdrop 2 >/dev/null 2>&1 || true; sleep 2; done
  BAL="$(bal)"
  echo "Balance now: ${BAL} SOL"
fi
[ "$WALLET_ONLY" = 1 ] && exit 0

need cargo "Install Rust: docs/DEPLOY.md, step 1."
need anchor "Install Anchor 0.31.1 with avm: docs/DEPLOY.md, step 1."
anchor --version | grep -q "0.31" || echo "WARNING: $(anchor --version) is not 0.31.x; Anchor.toml pins 0.31.1 (avm install 0.31.1 && avm use 0.31.1)."

step "Copy sources to $WORK"
mkdir -p "$WORK"
rsync -a --delete \
  --exclude node_modules --exclude .next --exclude target --exclude .anchor --exclude test-ledger \
  --exclude .env --exclude .data --exclude web/data/cache \
  "$SRC/" "$WORK/"
if [ -f "$SRC/.data/deploy/promise_jar-keypair.json" ]; then
  mkdir -p "$WORK/target/deploy"
  cp "$SRC/.data/deploy/promise_jar-keypair.json" "$WORK/target/deploy/"
fi
cd "$WORK"

step "anchor keys sync + build with cargo-build-sbf from Solana $SBF_RELEASE, then the IDL"
if [ ! -f target/deploy/promise_jar-keypair.json ]; then
  # The PROGRAM keypair (decides the program id; not a wallet, holds no funds). Kept in .data/deploy/.
  mkdir -p target/deploy
  solana-keygen new --no-bip39-passphrase --silent --outfile target/deploy/promise_jar-keypair.json
fi
anchor keys sync
[ -x "$SBF_BIN" ] || { echo "No cargo-build-sbf at $SBF_BIN (Solana $SBF_RELEASE release). See docs/DEPLOY.md."; exit 1; }
"$SBF_BIN" --manifest-path programs/promise_jar/Cargo.toml --sbf-out-dir target/deploy --arch "$SBF_ARCH"
mkdir -p target/idl target/types
anchor idl build -o target/idl/promise_jar.json -t target/types/promise_jar.ts
PROGRAM_ID="$(solana address -k target/deploy/promise_jar-keypair.json)"
SO_SIZE="$(stat -c %s target/deploy/promise_jar.so)"
MAX_LEN="$((SO_SIZE * 11 / 10))"
# Rent-exempt minimum: (bytes + 128) * 6960 lamports. Program data account = max_len + 45 bytes.
RENT_SOL="$(awk -v b="$((MAX_LEN + 45))" 'BEGIN{printf "%.3f", (b+128)*6960/1e9}')"
echo "Program id: $PROGRAM_ID"
echo "Program size: $SO_SIZE bytes (SBPF $SBF_ARCH); deploy with --max-len $MAX_LEN locks about $RENT_SOL SOL in rent,"
echo "The upload buffer (about the .so size in rent) is drained back to the wallet when the deploy runs, so the total need is that rent plus a few thousandths of a SOL in fees."
# Belt and braces: every cluster entry carries the real id.
sed -i -E "s|^promise_jar = \".*\"|promise_jar = \"$PROGRAM_ID\"|" Anchor.toml
grep -q "declare_id!(\"$PROGRAM_ID\")" programs/promise_jar/src/lib.rs || { echo "declare_id! was not synced"; exit 1; }

step "Compare the real IDL with the expected one (web/lib/idl/promise_jar.json)"
if command -v node >/dev/null 2>&1; then
  node -e '
    const fs=require("fs");
    const strip=(f)=>{const j=JSON.parse(fs.readFileSync(f,"utf8"));delete j.address;delete j.metadata;
      const walk=(o)=>Array.isArray(o)?o.map(walk):o&&typeof o==="object"?Object.fromEntries(Object.entries(o).filter(([k])=>k!=="docs").map(([k,v])=>[k,walk(v)])):o;
      const w=walk(j);for(const k of ["instructions","accounts","events","errors","types"])(w[k]||[]).sort((a,b)=>String(a.name).localeCompare(b.name));return JSON.stringify(w);};
    const same=strip("target/idl/promise_jar.json")===strip("web/lib/idl/promise_jar.json");
    console.log(same?"IDL matches the expected one.":"IDL differs from the expected one: the real one replaces it (fine; tell the Promise Jar session if the CLI or tests break).");'
fi

step "Copy program id, IDL and program keypair back to the repo"
cp programs/promise_jar/src/lib.rs "$SRC/programs/promise_jar/src/lib.rs"
cp Anchor.toml "$SRC/Anchor.toml"
cp target/idl/promise_jar.json "$SRC/web/lib/idl/promise_jar.json"
cp target/types/promise_jar.ts "$SRC/web/lib/idl/promise_jar.ts"
mkdir -p "$SRC/.data/deploy"
cp target/deploy/promise_jar-keypair.json "$SRC/.data/deploy/promise_jar-keypair.json"

if [ "$NO_DEPLOY" = 1 ]; then
  step "Built; --no-deploy given, stopping before deploy."
  echo "Program id: $PROGRAM_ID"
  echo "Program tests: WSL  bash scripts/wsl-localnet.sh   then Windows  npm run test:program"
  exit 0
fi

step "Funding check before deploy"
BAL="$(bal)"
echo "Deploy wallet $ADDR has ${BAL} SOL (need ${MIN_SOL})."
if [ "$BAL" -lt "$MIN_SOL" ]; then
  echo "Not enough devnet SOL. Fund $ADDR at https://faucet.solana.com (devnet; sign in with GitHub for 5 SOL),"
  echo "then run this script again (the build is cached, so it is quick)."
  exit 2
fi

step "Deploy to devnet"
# The 2.1.0 CLI can't parse SBPF v3 ELFs ("ELF error: Offset or value is out of bounds"), so deploy
# with the release that built it. Explicit --max-len (size + 10%) keeps the rent near the minimum;
# an upgrade that grows the program needs `solana program extend` first.
export PATH="$(dirname "$SBF_BIN"):$PATH"
solana --version
if solana program show "$PROGRAM_ID" --url devnet >/dev/null 2>&1; then
  echo "Program already deployed; upgrading in place."
  solana program deploy target/deploy/promise_jar.so --program-id target/deploy/promise_jar-keypair.json --url devnet
else
  solana program deploy target/deploy/promise_jar.so --program-id target/deploy/promise_jar-keypair.json \
    --max-len "$MAX_LEN" --url devnet
fi
echo "Balance after deploy: $(solana balance --url devnet)"
echo "Explorer: https://explorer.solana.com/address/$PROGRAM_ID?cluster=devnet"

step "Write the program id into .env (git-ignored)"
ENVF="$SRC/.env"
[ -f "$ENVF" ] || cp "$SRC/.env.example" "$ENVF"
if grep -q '^NEXT_PUBLIC_PROGRAM_ID=' "$ENVF"; then
  sed -i "s|^NEXT_PUBLIC_PROGRAM_ID=.*|NEXT_PUBLIC_PROGRAM_ID=$PROGRAM_ID|" "$ENVF"
else
  echo "NEXT_PUBLIC_PROGRAM_ID=$PROGRAM_ID" >> "$ENVF"
fi
echo "NEXT_PUBLIC_PROGRAM_ID=$PROGRAM_ID"
# The jar CLI runs from this build copy in WSL (Linux packages); give it the same settings.
cp "$ENVF" "$WORK/.env"

step "Smoke check: read the program's jars from devnet"
if ! command -v node >/dev/null 2>&1; then
  echo "Node is not in WSL: run the smoke check from Windows in the repo folder:  npm run jar -- status"
else
  cp target/idl/promise_jar.json web/lib/idl/promise_jar.json
  cp target/types/promise_jar.ts web/lib/idl/promise_jar.ts
  [ -d node_modules/@coral-xyz/anchor ] || npm install --no-audit --no-fund >/dev/null
  NEXT_PUBLIC_PROGRAM_ID="$PROGRAM_ID" npx tsx scripts/jar-cli.ts status || echo "(smoke check failed; the deploy itself succeeded)"
fi

step "Done"
echo "Program id: $PROGRAM_ID"
echo "Next: docs/LIVE_PROMISE.md (jar CLI: from Windows in the repo folder, or from ~/promise-jar-build if WSL has Node)."
