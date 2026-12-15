# Devlog: Promise Jar

Add a new entry at the top after every work session.

## 2026-12-13: judge fixes, live panel, hosting prep
- **Done:**
  - **Copy and claims:** the stale "program isn't deployed" text is gone from the app. The README marks the signed-message proof *Planned*, and says plainly that the keeper resolves disputes and that a second wallet can dodge a promise.
  - **Live jars on devnet panel:** a read-only `/api/jars` route plus `web/lib/onchain.ts`.
    - It reads the program over plain devnet RPC (no wallet, no key) and decodes open Jar accounts with a hand-written Borsh decoder (tested).
    - It lists recent program transactions, with names taken from the Anchor logs, and Explorer links.
    - Its empty state explains that settled jars close, so their history lives in the transactions.
    - Checked against the real program: deployed, 0 jars, 1 transaction (the deploy).
  - **Jar view redesign:**
    - an SVG jar (fills, tilts when broken, pours to the friend, coins float back when kept)
    - a 4-step progress bar and plain-language buttons, with the instruction name shown small
    - the demo clock and jar log folded into `<details>`
    - new lead line: "A promise to a friend, enforced by your real trades"
    - times now show without seconds
    - checked in the browser through the whole broken path; no console errors
  - **Clean-clone test:** the 77 files git would ship, `npm ci`, 30/30 tests, `next build`, and `next start` with no `.env`. All routes behave, including the clear message for an unknown wallet in cached mode. `docs/HOSTING.md` has one-step Vercel options, and `web/.vercelignore` keeps the cache out of a CLI upload.
  - **Live promise Plan B** (Plan A's cutoff was missed): a full runbook in `docs/LIVE_PROMISE.md` with the cost (about 0.063 SOL peak, 0.010 net) and the timing.
    - Added `npm run jar -- fund` (capped at 0.1 SOL) and `npm run demo-keys` (never overwrites). **Neither has been run.**
    - Checked that CoinGecko returns 0 trades for the deploy wallet's address (1 API credit), so B2 is viable.
  - `docs/VIDEO_SCRIPT.md` (2:50).
- **Blocked on the user:**
  - Plan B approvals: keys, SOL, reading the WSL keypair file, and a B1 or B2 wallet choice.
  - Push to a public repo, and the Vercel deploy.
- **Not started:** wallet-adapter transactions in the browser (5–6 h). Deferred until the live jar and hosting are done; see the report.

## 2026-12-12 (evening): deployed to devnet
- **Done:**
  - `bash scripts/wsl-deploy.sh` deployed program `7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1` ([explorer](https://explorer.solana.com/address/7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1?cluster=devnet), [tx](https://explorer.solana.com/tx/2mx3ShJLA8gFQo4XUxPBu2ELnq1hLTGWDXPWP8uDj5WkJLA83dKJyCtPwJbx86jH9eDy8CbAXg9X2CMC6qSB343R?cluster=devnet)).
  - The program data account is 251,496 bytes and holds 0.648 SOL of rent. Devnet rent now comes out lower than the classic estimate of 1.75 SOL.
  - The deploy wallet went from about 2.85 SOL to 2.20 SOL.
  - Smoke check from Windows: `npm run jar -- status` prints "0 open jar(s)".
- **Blocked:** the live promise needs the user's mainnet wallet address and a yes to creating the witness and keeper keypairs.
- **Next:**
  1. Live promise, by Dec 13 12:00 UTC.
  2. Wallet-adapter transactions in the web app.

## 2026-12-12 (afternoon): SBPF v3 rebuild
- **Done:**
  - Rebuilt with `cargo-build-sbf --arch v3` from Solana 4.1.2, because devnet's SIMD-0500 refuses older SBPF versions. The ELF flags confirm v3.
  - The deploy step now uses the 4.1.2 `solana program deploy --max-len` (size + 10%). The 2.1.0 CLI can't read v3 ELFs.
  - `wsl-localnet.sh` now uses the 4.1.2 validator.
  - **Tests:** 10 of 10 pass again (120 s). The validator was stopped afterwards.
  - **Size:** the `.so` is 228,592 bytes, so the deploy locks about 1.75 SOL in rent and needs about 1.8 SOL in total.
- **Next:** funding, then deploy (not started, as asked).

## 2026-12-12 (later): program built and tested
- **Done:**
  - Moved the deploy script to the shared WSL recipe:
    - PATH for non-login shells
    - `solana_version = "2.1.0"` pinned in Anchor.toml
    - keys sync, then `cargo-build-sbf` from the Solana 4.1.2 release, then `anchor idl build`
    - a `--no-deploy` option, and a funding check before deploying
  - Added `scripts/wsl-localnet.sh`.
  - **Build:** compiled **first time with no source changes**. Program ID `7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1`; the program keypair is in `.data/deploy/` (git-ignored). The only warnings are Anchor's usual `unexpected cfg` ones.
  - **IDL:** the real one matches the expected one exactly: instructions, accounts, relations, args, discriminators, 12 errors and types.
  - **Program tests:** rewritten for a local validator. LiteSVM has no Windows binary and WSL has no Node, so the time rules now use short deadlines and the 60 s window.
    - **10 of 10 pass** (about 35 checks, 118 s): create checks, accept, cancel, report_broken (signer, period, future trade), the window rules, dispute and resolve both ways, late accept, a late report inside the window, ReportTooLate, WindowClosed, settle_broken paying the exact stake, and settle_kept refunding.
    - The validator was stopped afterwards.
  - Updated DEPLOY.md, LIVE_PROMISE.md (run the CLI from Windows; WSL keypairs via `\\wsl.localhost`), README, TASKS and DECISIONS.
- **Blocked:** deploying needs about 1.8 devnet SOL in `FVNm2FZQNgF8JA8wQfAgvMwpXQikBdnwVcV7Vw3f8X1G`, after Knife Guard deploys from the same wallet.
- **Next:**
  1. Fund the wallet, then run `bash scripts/wsl-deploy.sh` and `npm run jar -- status`.
  2. Make the live promise.
  3. Add wallet-adapter transactions to the web app.

## 2026-12-12: deploy-ready (toolchain still missing), live-promise tooling, polish
- **Done:**
  - **Program hardened:**
    - direct lamport moves with checked maths
    - saturating time sums
    - a new `Overflow` error
    - the crate is renamed `promise_jar`, to match its folder
  - **Expected IDL** in `web/lib/idl/`: discriminators from sha256, camelCase types. An offline check with Anchor's coder encodes all instructions (create = 104 bytes), decodes the jar account and resolves the jar PDA.
  - **Program tests moved to LiteSVM.** `anchor-bankrun` only declares support for Anchor 0.30. The 13 cases type-check (`npm run typecheck` at the root). They haven't run yet, because they need the `.so` from `anchor build`.
  - **`scripts/wsl-deploy.sh`:** one command for wallet check, build, keys sync, IDL diff, tests, deploy, `.env` program ID and a smoke check. It runs in WSL and stops cleanly at the toolchain check.
  - **`docs/DEPLOY.md`:** two routes, WSL and Playground, with timings.
  - **`scripts/jar-cli.ts`:** the devnet jar CLI and first real keeper. It covers promise, create, accept, status, check `--send`, the settles, dispute and cancel. It refuses non-devnet RPCs, never creates keys, and checks the promise record against `rule_hash`.
  - **`docs/LIVE_PROMISE.md`:**
    - the exact commands
    - deadline Dec 14 12:00 UTC with a 1 h window
    - latest safe create time Dec 13 12:00 UTC
    - Plan B and Plan C fallbacks
  - **UI:** a "how it works" strip, a devnet/simulated status footer (it shows the program link once `NEXT_PUBLIC_PROGRAM_ID` is set), and a fix for the radio-button alignment.
  - **Next config:** silenced the two-lockfile warning.
  - **Screenshots:** 4 in `docs/screenshots/`, all of the made-up sample wallet.
  - **README:** a "Judges: 90 seconds" table, the screenshots, and the deploy and CLI sections.
- **Checks:**
  - web: 27 of 27 tests pass; `tsc` and `next build` pass
  - root: `tsc` passes
  - the deploy script passes `bash -n`
  - secret scan clean (below)
  - dev servers stopped. `TaskStop` left an orphaned `next start` process twice, so it was killed by PID.
- **Blocked:** the user needs to install the toolchain, fund the deploy wallet, run the deploy script, and create the witness and keeper keypairs for the live promise.
- **Next:**
  1. The user runs `wsl-deploy.sh`.
  2. Fix any first-build errors.
  3. Create and accept the live promise.
  4. Wallet-adapter transactions in the web app.

## 2026-12-11: first milestone without Anchor (data, rules, keeper, UI, sample data)
- **Done:**
  - **Data layer:**
    - `lib/wallet-data.ts` loads the trades plus pool data (`pool_created_at` and current prices from the pool's base and quote tokens).
    - The client falls back to cached mode when no key is set.
    - Committed demo files are served before the network is tried.
  - **Receipt cards** (`lib/receipts.ts`): best early catch and costliest pattern. The second card suggests the promise.
  - **Mock jar** (`lib/jar.ts`): the program's state machine, including the 48 h dispute window.
  - **Keeper decision** (`lib/keeper.ts`): uses the earliest breaking trade in the period, allows late reports until deadline + window, and cranks the settles. Wired into `/api/keeper` and `npm run keeper` (dry run).
  - **UI:**
    - receipt cards, each with its own "Show the API"
    - a labelled replay of all three rules
    - the promise form (replay or live, stake, witness, 48 h or 60 s demo window)
    - the jar view (witness view, accept, keeper check, report, dispute, resolve, settle, simulated clock, log, payout)
  - **Made-up sample wallet** (`npm run make-sample-data` → `web/data/demo/`): 12 trades and 7 pools. It produces "GLOW up 140%, bought 2 h after launch" and "4 of 5 losing buys were newborns".
  - **Program:**
    - `report_broken` now refuses trades from the future.
    - Wrote bankrun tests in `tests/promise_jar.ts`. They haven't run yet.
  - **Tests:** `npm test` passes 27 of 27 (rules, hash, mock jar, keeper, receipts, offline data). `tsc` and `next build` pass.
  - **Browser check (no key, `DEMO_MODE=cached`):** sample wallet → cards → "Promise it" → create → accept → keeper finds the break → `report_broken` → early `settle_broken` refused with `WindowOpen` → jump past the window → the jar pays the witness. No console errors.
- **Blocked:**
  - Toolchain: the user needs to install Rust, the Solana CLI and Anchor in WSL.
  - Devnet funding: needs the user to pass the faucet CAPTCHA.
  - Until both are done: no `anchor build`, no program test run, no deploy.
- **Next:**
  1. `anchor build`, run the program tests, deploy (by the end of Dec 12, or switch to Gecko Advent).
  2. Replace the simulated jar with wallet-adapter transactions, and give the witness page its own URL.
  3. Create the live promise on the author's wallet, and confirm the trades pagination parameter.

## 2026-12-11: plan and docs finished
- **Done:**
  - Wrote [PLAN.md](PLAN.md): rules, program, endpoints, honesty rules, demo script, checklist, risks, switch rule and schedule.
  - Filled in TASKS and DECISIONS.
  - Finished the README sections and the `.env.example` placeholders (`DEMO_MODE`, `NEXT_PUBLIC_PROGRAM_ID`, `KEEPER_KEYPAIR_PATH`).
  - Re-ran the secret scan.
- **Blocked:**
  - The user needs to install Rust, the Solana CLI and Anchor 0.31.1 in WSL (commands in the README).
  - The user needs to fund devnet wallets at faucet.solana.com, which requires a CAPTCHA.
  - The rule for the sample-wallet button is still open.
- **Next:** `anchor build` plus program tests, deploy to devnet by the end of Dec 12 (or switch to Gecko Advent), then the receipt cards.

## 2026-12-10: scaffold (session cut short by the usage limit)

**Done**
- **Anchor workspace:** `Anchor.toml`, `Cargo.toml` and `programs/promise_jar/src/lib.rs`.
  - Instructions: create, accept, cancel, report_broken, dispute, resolve_dispute, settle_broken, settle_kept.
  - The stake sits in the jar's PDA, with a 60 s–7 day dispute window (48 h by default).
  - Not compiled yet: Rust, Solana CLI and Anchor are missing in both Windows and WSL.
- **Web app in `web/`:** Next.js 15 and TypeScript 5. `next build` and `tsc --noEmit` both pass.
  - `lib/coingecko-core.ts` is the server-only client, with a disk cache and `DEMO_MODE=cached`. `lib/coingecko.ts` adds `server-only`.
  - Field names were checked against a live wallet-trades response.
  - `lib/rules.ts` holds Small bets, No newborns and Hold ("no swapping SOL"). `lib/promise.ts` holds the rule hash.
  - `/api/receipts?address=` returns all three rules' violations plus the endpoints used.
  - The home page has a paste-any-address form, a "Replay" label, a "Show the API" toggle and the "Data by CoinGecko" attribution.
  - `scripts/keeper.ts` is a dry-run keeper; `scripts/check-rules.ts` checks rules offline.
- **Smoke test** (`next start`, one public wallet, cache deleted afterwards): 100 trades and 26 endpoint calls.
  - Violations found: Small bets 9, No newborns 20, Hold 34.
  - A bad address returns a 400.
  - The attribution renders.
- **Secrets:** `.env` is git-ignored (`git check-ignore` confirms). The response cache is git-ignored. No real wallet's data is saved in the repo.

**Not done yet**
- `docs/PLAN.md`
- the full `docs/TASKS.md` and `docs/DECISIONS.md`
- `.env.example` additions: `DEMO_MODE`, `KEEPER_KEYPAIR_PATH`, `NEXT_PUBLIC_PROGRAM_ID`
- the README sections

**Blocked**
- **Toolchain (user installs, in WSL Ubuntu):**
  - Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
  - Solana CLI: `sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"`
  - Anchor: `cargo install --git https://github.com/coral-xyz/anchor avm --force && avm install 0.31.1 && avm use 0.31.1`
- **Sample wallet:** which wallet the "Try a sample wallet" button uses is still open. It must never be a private person's wallet.

**Next**
1. Write `docs/PLAN.md`, `TASKS.md` and `DECISIONS.md`, and finish the README and `.env.example`.
2. Run `anchor build` and `anchor keys sync`, deploy to devnet, and write one test per instruction.
3. Build the receipt cards ("best early catch" and "costliest pattern") and the promise form with wallet connect.
