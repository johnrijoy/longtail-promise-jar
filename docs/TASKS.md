# Tasks: Promise Jar

Submission deadline: **Dec 15, 23:59:59 UTC**. The schedule and details are in [PLAN.md](PLAN.md).

## Setup
- [x] CoinGecko Analyst key claimed and in `.env` (git-ignored)
- [x] Data feasibility checked: trades have `pool_address`; pump.fun buys appear; `pool_created_at` is present
- [x] Scaffold: Anchor workspace, web app (builds), server-only CoinGecko client, rules, receipts API, keeper stub
- [ ] **User:** install Rust, the Solana CLI and Anchor 0.31.1 in WSL Ubuntu (see the README)
- [ ] **User:** fund the deploy, promiser and witness devnet wallets at https://faucet.solana.com (CAPTCHA)
- [x] "Try a sample wallet" button: a **made-up** sample wallet, labelled everywhere (decided Dec 11; see DECISIONS)
- [ ] Optional: the author's own wallet as a second, real sample

## Next cycle (review 2026-12-13: 38/70, gates FAIL today; see ../../judging/review-2026-12-13-promise-jar.md)
- [x] Fix copy and claims (Dec 13): the stale "not deployed" text is gone; the README marks the signed-message ownership proof Planned and says the keeper resolves disputes and a second wallet can dodge a promise
- [ ] **Live promise, Plan B** (Dec 13 cutoff for Plan A missed): runbook ready in `docs/LIVE_PROMISE.md`. **User approvals needed:** (a) `npm run demo-keys` (witness and keeper keys, devnet-only); (b) about 0.063 SOL peak and 0.010 net from the deploy wallet; (c) reading the deploy keypair via `\\wsl.localhost`. Plus B1 (the user's own wallet address) or B2 (the deploy wallet's empty address). Create by Dec 14, 09:00 UTC (latest Dec 15, 10:00)
- [x] Read-only "Live jars on devnet" panel (`/api/jars`, `web/lib/onchain.ts`): open jars decoded from their accounts, recent program transactions named from the logs, Explorer links, and a clear empty state
- [x] Clean-clone test passes (77 shippable files, `npm ci`, 30 tests, `next build`, routes OK with no `.env`); Vercel steps in `docs/HOSTING.md`
- [ ] **User:** approve the push (public repo) and the Vercel deploy (one step, `docs/HOSTING.md`); put the URL in the README
- [x] Improve the moment: an SVG jar that fills, tilts, pours to the friend or floats coins back; a 4-step progress bar; plain-language buttons, with the instruction name shown small; the demo clock and jar log folded away; the new lead line. Screenshots 1 and 4 retaken
- [x] Video script of 3 minutes or less: `docs/VIDEO_SCRIPT.md`
- [ ] Dec 14 (3 h): film `check` and `settle_kept` after 13:00 UTC, then record a video of 3 minutes or less. Wallet-adapter `create` and `accept` (5–6 h) only if the tasks above are done by Dec 14, 12:00 UTC

## Build
### Program (by end of Dec 12, or switch to Gecko Advent)
- [x] Hardened for a first-time compile: direct lamport moves, saturating time maths, expected IDL checked by encoding every instruction with Anchor's coder
- [x] One-command WSL deploy (`scripts/wsl-deploy.sh`) + `docs/DEPLOY.md` with a Solana Playground fallback
- [x] Built in WSL (Dec 12) with Knife Guard's recipe: compiled first time, no code changes. Program ID `7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1`; the real IDL matches the expected one
- [x] Program tests: 10 tests (about 35 checks) on a local validator, run from Windows: **all pass**
- [x] Rebuilt as SBPF v3 (devnet requires it since SIMD-0500): 228,592 bytes; tests pass again on the 4.1.2 validator
- [ ] **User:** make sure the deploy wallet `FVNm2FZQNgF8JA8wQfAgvMwpXQikBdnwVcV7Vw3f8X1G` holds about 1.8 SOL for Promise Jar on top of what Knife Guard's keeper needs
- [x] Deployed to devnet Dec 12: `7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1` (upgradeable; deploy wallet is the upgrade authority). It cost about 0.65 SOL in rent, less than the estimate, because devnet's rent is lower now. `npm run jar -- status` prints "0 open jar(s)". Explorer link is in the README
- [ ] **User:** the live promise needs your mainnet wallet address (the one to watch) and a yes to creating the witness and keeper keypairs (docs/LIVE_PROMISE.md). Latest safe time: Dec 13 12:00 UTC

### App
- [x] Data layer: wallet trades + pool data (`pool_created_at`, current prices), cache, "Show the API" metadata (`lib/wallet-data.ts`)
- [x] Rules engine with unit tests (`web/tests/`), replay of all three rules labelled "Replay"
- [x] Mock jar with the program's exact rules, including the 48 h dispute window (`lib/jar.ts`)
- [x] Receipt card 1: best early catch (pool age at buy, move since, from the pool's current price)
- [x] Receipt card 2: costliest pattern (the rule that would have stopped most losing buys; suggests that promise)
- [x] Promise form: rule, params, deadline, stake, witness, window; canonical JSON with `rule_hash` (simulated jar)
- [x] Jar view: witness view and accept, keeper check, report, dispute, resolve, settle, on a simulated clock
- [x] Made-up sample wallet in `web/data/demo/`; the app runs with no key
- [ ] Signed-message proof of the watched wallet
- [ ] Wallet adapter (Phantom, Solflare, burner for judges) and the `create` transaction
- [ ] Witness page on its own URL (the witness view exists inside the jar view; needs on-chain state to share a link)
- [x] Replay mode: labelled "Replay"; 60 s demo dispute window option; jar tip (simple CSS)
- [x] "Show the API" on every card; "Data by CoinGecko" on every data screen
- [ ] Swap the simulated jar for real devnet transactions
- [ ] Confirm the trades pagination parameter (`cursor`?) for more than 100 trades

### Keeper
- [x] Decision logic (`lib/keeper.ts`): earliest breaking trade inside the period, late reports, settle cranks; tested
- [x] `/api/keeper` and `npm run keeper` dry run against the mock jar
- [x] List jars (`npm run jar -- status`, `program.account.jar.all()`)
- [x] Check the rule over the promise period and send `report_broken` / settle cranks (`npm run jar -- check --send`); verifies the record against `rule_hash`
- [ ] Run it on a schedule (a loop or cron) once more than one jar exists

### Demo
- [x] Devnet jar CLI (`scripts/jar-cli.ts`) and runbook (`docs/LIVE_PROMISE.md`), with Plan B/C fallbacks
- [ ] **User:** create + accept the live promise (Hold, deadline Dec 14 12:00 UTC, 1 h window). Latest safe Dec 13 12:00 UTC
- [ ] Dec 14 after 13:00 UTC: `check` then `check --send` (settle_kept) on camera
- [ ] Cache the demo responses into `web/data/demo/` (allowed wallets only); test `DEMO_MODE=cached`
- [ ] Deploy to Vercel

### Stretch
- [ ] No chasing rule (OHLCV before the trade)
- [ ] Paper-hands card
- [ ] Dispute UI

## Submission checklist (from the hackathon rules)
- [ ] Public GitHub repo, MIT LICENSE
- [ ] Live app or demo link
- [ ] README: setup steps, `.env.example`, "How CoinGecko API is used", "How Solana is used"
- [x] 2–4 screenshots (4, sample wallet; replace or add real-jar shots after deploy)
- [ ] "Data by CoinGecko" attribution wherever data is shown
- [ ] Demo video of 3 minutes or less (YouTube, Loom or X), viewable by anyone with the link
- [ ] No secrets in git history (`git grep -iE "api[_-]?key|secret|private"`; `.env` ignored)
- [ ] Clean-clone test: a judge can run it from the README alone
- [ ] Submitted on Superteam Earn (name, pitch, CoinGecko role, Solana use, X handles)
