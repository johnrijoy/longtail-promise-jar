#!/usr/bin/env bash
# Starts a local validator in WSL with the built promise_jar program preloaded, so the program tests
# can run from Windows Node (npm run test:program). Needs a build first:
#   bash scripts/wsl-deploy.sh --no-deploy
# Costs no SOL (localnet only). Stop with Ctrl+C.
set -euo pipefail
export PATH="$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$HOME/.avm/bin:$PATH"
WORK="$HOME/promise-jar-build"
SO="$WORK/target/deploy/promise_jar.so"
KP="$WORK/target/deploy/promise_jar-keypair.json"
[ -f "$SO" ] || { echo "No build at $SO. Run: bash scripts/wsl-deploy.sh --no-deploy"; exit 1; }
PROGRAM_ID="$(solana address -k "$KP")"
echo "Local validator with program $PROGRAM_ID on http://127.0.0.1:8899"
# The program is SBPF v3 (devnet requires it), so use the validator from the release that built it.
VALIDATOR="$HOME/.local/share/solana/install/releases/${PJ_SBF_RELEASE:-4.1.2}/solana-release/bin/solana-test-validator"
[ -x "$VALIDATOR" ] || VALIDATOR=solana-test-validator
exec "$VALIDATOR" --reset --quiet --ledger "$WORK/test-ledger" --bpf-program "$PROGRAM_ID" "$SO"
