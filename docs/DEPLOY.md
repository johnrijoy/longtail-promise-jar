# Deploying Promise Jar to devnet

**Milestone:** program on devnet by **Dec 12, 23:59 UTC**. If it misses that, the plan's switch rule applies (PLAN.md §9). Devnet only; never mainnet.

**Budget:**
- Installing the toolchain: 20–30 min. It's shared with Knife Guard, so install once and both projects use it.
- Build and first-build fixes: up to 1 h.
- Deploy: 10 min.

**Latest safe start:** Dec 12, **18:00 UTC**. Start earlier if you can.

## Status (2026-12-12)
- **Toolchain:** installed in WSL (shared with Knife Guard): Rust, Anchor 0.31.1 (avm), Solana 2.1.0 active, plus releases 2.3.0 and 4.1.2. **WSL has no Node.**
- **Build recipe** (the same as Knife Guard; the script does all of it):
  - `Anchor.toml` pins `solana_version = "2.1.0"`, so Anchor never switches the active release mid-build.
  - The program is built with **`cargo-build-sbf --arch v3` from the Solana 4.1.2 release**, called directly. Devnet has SIMD-0500 active, so only SBPF v3 programs deploy; older ones fail with "sbpf_version required by the executable which are not enabled". Solana 2.1.0's platform tools (cargo 1.79) fail on a dependency that needs `edition2024`.
  - The IDL is built separately with `anchor idl build`.
  - The build happens in `~/promise-jar-build`, because the repo path has spaces.
  - **Only one WSL build at a time:** the toolchain is shared with the Knife Guard chat. Don't run `avm use`, `agave-install` or `solana-install`.
- **Program tests:** they run from Windows Node against a local validator in WSL (steps 3–4 below).
- **Deploy wallet:** `FVNm2FZQNgF8JA8wQfAgvMwpXQikBdnwVcV7Vw3f8X1G` (`~/.config/solana/id.json`, devnet-only), shared with Knife Guard and still unfunded. Knife Guard deploys first.

## Route A: WSL (recommended)

### Step 1. Install the toolchain (once)
Skip this if you already did it for Knife Guard. Open PowerShell, run `wsl -d Ubuntu`, then:

```bash
sudo apt-get update && sudo apt-get install -y build-essential pkg-config libudev-dev libssl-dev llvm libclang-dev protobuf-compiler curl git rsync
curl --proto '=https' --tlsv1.2 -sSfL https://solana-install.solana.workers.dev | bash
source ~/.bashrc
avm install 0.31.1 && avm use 0.31.1
rustc --version && solana --version && anchor --version      # expect anchor-cli 0.31.1
command -v node || (curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && source ~/.bashrc && nvm install 22)
```

The installer is the one on the Solana docs' Installation page. It installs Rust, the Solana CLI and Anchor. Node is needed for the program tests and the jar CLI.

### Step 2. The deploy wallet
```bash
cd "/mnt/c/path/to/promise-jar"
bash scripts/wsl-deploy.sh --wallet-only
```

- **If you already made the Knife Guard wallet** (`~/.config/solana/id.json`), this reuses it. It prints the address and balance.
- **Otherwise** it creates a **devnet-only** wallet there.

Promise Jar needs about **1.8 devnet SOL** for the deploy (about 1.75 SOL of program rent, from the 228,592-byte v3 build), plus about 0.1 SOL for the live promise (a 0.05 stake and fees). If the airdrop is rate-limited, paste the address into https://faucet.solana.com, choose devnet, and sign in with GitHub to get 5 SOL. Devnet SOL is free and has no value.

**If both projects deploy from the same wallet,** it needs about 7 SOL in total. Use the faucet twice: it allows several requests a day.

### Step 3. Build (no SOL needed)
```bash
bash scripts/wsl-deploy.sh --no-deploy
```

In order, the script:
1. Copies the repo to `~/promise-jar-build`.
2. Makes the program keypair, which sets the program ID. It isn't a wallet and holds no funds. The script keeps it in `.data/deploy/` (git-ignored), so the ID stays the same.
3. Runs `anchor keys sync`, then builds with `cargo-build-sbf` 4.1.2, then runs `anchor idl build`.
4. Compares the real IDL with the expected one, and copies the IDL, types, `lib.rs` and `Anchor.toml` back to the repo.

### Step 4. Program tests (local validator; no SOL)
```bash
bash scripts/wsl-localnet.sh        # WSL: 4.1.2 validator (it runs v3 programs) with the program loaded; leave it running
```
Then on Windows, in `projects/promise-jar/`, run `npm install` once, then `npm run test:program`.
- There are 10 tests, about 35 checks in all. They passed on Dec 12. The time rules (deadline, dispute window, late reports, settles) use the 60 s minimum window, so they finish after one wait of about 100 s.
- Afterwards, stop the validator with Ctrl+C.

### Step 5. Deploy (once the wallet is funded)
```bash
bash scripts/wsl-deploy.sh
```
- The script stops before deploying unless the wallet has at least 3 SOL.
- It then deploys with the **4.1.2 `solana` CLI** (`solana program deploy --max-len` at size + 10%); the 2.1.0 CLI can't read v3 ELFs ("ELF error: Offset or value is out of bounds"). It writes `NEXT_PUBLIC_PROGRAM_ID` into `.env`.
- **Cost:** the v3 `.so` is 228,592 bytes; `--max-len` 251,451 locks about **1.75 SOL** in rent. The upload buffer is drained back to the wallet during the deploy, so about **1.8 SOL** covers it with fees.
- Smoke check: Node isn't in WSL, so run `npm run jar -- status` from Windows. It should say "0 open jar(s)".
- It is safe to re-run: the build is cached and the program ID stays the same.

**If the build fails,** paste the first error into the Promise Jar session.

## Route B: Solana Playground fallback (if WSL fails or takes more than 1 h)
It needs only a browser.

1. Open https://beta.solpg.io and create a new **Anchor** project.
2. Replace `src/lib.rs` with `programs/promise_jar/src/lib.rs`. Playground fills in `declare_id!` on build.
3. Bottom left, click **Not connected** to create the Playground wallet. Fund it with `solana airdrop 2` in the Playground terminal, or at https://faucet.solana.com.
4. In the Playground terminal, run `build`, then `deploy`. Note the program ID it prints.
5. On Windows, put `NEXT_PUBLIC_PROGRAM_ID=<that id>` in `projects/promise-jar/.env`.

**The CLI and the web app work against the Playground deploy without its IDL.**
- The committed IDL in `web/lib/idl/` matches the program, and only the address differs.
- The CLI takes the address from `NEXT_PUBLIC_PROGRAM_ID`.
- Instruction and account discriminators are the same in every Anchor version.

To use the Playground wallet as the promiser, export its keypair (wallet menu → Export) to a file outside the repo, and pass that path to `--wallet`.

**Known differences:**
- Playground may build with an older Anchor. The program uses only `ctx.bumps.jar`, `InitSpace` and `require_keys_neq!`, which have all been in Anchor since 0.29.
- The program tests don't run in Playground. Run them against a local validator (steps 3–4); the mirror tests (`cd web && npm test`) cover the same rules.

## After deploy (either route)
- Put the program ID and its explorer link in the README (the "Program (devnet)" line at the top).
- Make the live promise: [LIVE_PROMISE.md](LIVE_PROMISE.md).
- Next build step: replace the simulated jar in the web app with wallet-adapter transactions (TASKS.md).
