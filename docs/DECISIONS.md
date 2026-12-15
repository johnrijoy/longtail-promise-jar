# Decisions: Promise Jar

Format: date, decision, why, and the alternatives considered.

## 2026-12-12 (later): program tests on a local validator, not LiteSVM
- **Decision:** the tests run from Windows Node (`npm run test:program`) against `solana-test-validator` in WSL (`scripts/wsl-localnet.sh`). This is Knife Guard's setup.
- **Why:**
  - `litesvm` 0.3 ships no Windows binary.
  - WSL has no Node.
  - The shared toolchain owner asked for this setup.
- **Cost:** a real validator's clock can't be moved. The time rules use short deadlines and the 60 s minimum window, so the run takes one wait of about 100 s (about 2 min in total).
- **Build recipe:**
  - `solana_version = "2.1.0"` is pinned in Anchor.toml.
  - `cargo-build-sbf` comes from the Solana 4.1.2 release, because 2.1.0's tools fail on `edition2024`.
  - `anchor idl build` runs separately.
  - The build runs in `~/promise-jar-build`.

## 2026-12-12: program tests on LiteSVM, not bankrun (superseded the same day; see above)
- **Decision:** `anchor-litesvm` (with `litesvm` 0.3), under Node's test runner. The 13 cases are in `tests/promise_jar.test.ts`.
- **Why:** `anchor-bankrun` 0.5 declares support for Anchor 0.30 only (`^0.30.0`), and it's no longer updated. `anchor-litesvm` declares 0.31.1. Both can set the clock.
- **Hardening:** every test transaction expires the blockhash and adds a unique compute-limit instruction, so a retried call is never rejected as "already processed".

## 2026-12-12: an expected IDL, committed before the first build
- **Decision:** `web/lib/idl/promise_jar.json` and `.ts` were written from `lib.rs`, with discriminators from sha256 and camelCase types as `anchor build` writes them.
- **Checks:** the tests and the CLI type-check against it, and Anchor's coder encodes every instruction and decodes the account.
- **After building:** the deploy script compares it with the real IDL and replaces it.
- **Why:**
  - Type errors show up before the toolchain exists.
  - The CLI works against a Playground deploy without a Playground IDL; only the address differs.

## 2026-12-12: the live promise uses a 1 h dispute window
- **Decision:** deadline Dec 14, 12:00 UTC, window 3600 s, labelled "demo setting". The product default stays 48 h.
- **Why:** a 48 h window would push `settle_kept` past the video deadline.
- **Fallbacks:**
  - Plan B: a short live promise on Dec 14.
  - Plan C: the promise hash is published, and the keeper runs live on a simulated jar, labelled as simulated.
  - See LIVE_PROMISE.md.

## 2026-12-12: the program moves lamports directly
- **Decision:** a `move_lamports` helper with checked maths replaces the `sub_lamports`/`add_lamports` helpers. Time sums use `saturating_add`.
- **Why:** fewer moving parts for a first compile, and no overflow on extreme deadlines.

## 2026-12-11: a made-up sample wallet for the "Try" button
- **Decision:** "Try a sample wallet" loads a **made-up** wallet (`lib/sample.ts`). Its data comes from `npm run make-sample-data` into `web/data/demo/`. Every screen showing it carries "Sample data (made up)", its trades get no explorer links, and "Show the API" says "sample file, made up".
- **Why:**
  - It never features a private person's wallet.
  - It works with no API key, so a clean clone and the post-Dec-31 demo still run.
  - It shows both cards and a broken promise every time.
- **Still allowed:** the real-data path is paste-any-address, plus later the author's own wallet as a real sample.

## 2026-12-11: simulate the jar until the program is deployed
- **Decision:** `web/lib/jar.ts` copies the program's state machine: same states, checks, error names and payouts. Time is passed in, so the UI runs a replay on a simulated clock. The UI labels it "Simulated jar: same rules as the devnet program".
- **Why:** the toolchain isn't installed yet, and the whole flow (receipts → promise → keeper → dispute → payout) can be built and tested now. When the program is live, the buttons send transactions instead.
- **Kept in step by:** `web/tests/jar.test.ts` and `tests/promise_jar.ts` cover the same cases.

## 2026-12-11: no reports of trades from the future
- **Decision:** `report_broken` also requires `trade_ts <= now` (program and mock).
- **Why:** found while writing tests. Before this, a keeper could attest a trade timestamped later than the current time.

## 2026-12-11: program tests use bankrun
- **Decision:** `anchor-bankrun`, with clock warping.
- **Why:** the 48 h window and deadlines can be tested in seconds, without a local validator.

## 2026-12-10: scope
- **Decision:** three rules only: Small bets, No newborns, and Hold (worded "no swapping SOL").
- **Why:** these are the only rules CoinGecko wallet trades can check reliably. pump.fun buys appear (`pool_dex = pump-fun`), and `pool_created_at` is present.
- **Alternatives:**
  - "Liquidity at time of buy": cut, because liquidity history covers only two DEXes.
  - "No chasing": kept as a stretch goal.

## 2026-12-10: Hold is "no swapping", not "no selling"
- **Why:** CoinGecko transfers don't include native SOL, so a SOL send to an exchange can't be seen.
- **Alternatives:** check native SOL with Solana RPC signatures. Possible later; skipped to save time.

## 2026-12-10: the jar lives on devnet, in its own Anchor program
- **Why:** a strict $0 budget. A real escrow is the Solana action judges value most in this track.
- **Alternatives:**
  - a memo-only record: rejected, because judges docked memo-only ideas 3–4 points
  - mainnet: rejected, because of cost

## 2026-12-10: the keeper is trusted, made checkable
- **Decision:** the keeper (our server) attests the breaking trade. The program stores the trade's signature and time, and checks that the time is inside the promise period. The promiser can dispute within the window (48 h by default; at least 60 s, as a labelled demo setting). For the MVP, the keeper resolves disputes.
- **Why:** a Solana program can't read mainnet or CoinGecko data.
- **Alternatives:** an oracle network (too slow to build), or letting the witness decide (a conflict of interest).

## 2026-12-10: the stake sits in the jar PDA itself
- **Decision:** lamports are held in the jar account. Payouts use `sub_lamports`/`add_lamports`. Closing the jar returns rent to the promiser.
- **Why:** the simplest correct design, with no extra vault account.

## 2026-12-10: the API key stays on the server
- **Decision:** `web/lib/coingecko.ts` imports `server-only`, so the build fails if a client component imports it. The keeper uses `coingecko-core.ts` directly. The single `.env` sits at the project root and is loaded by `next.config.mjs` and the keeper.

## 2026-12-10: a cached demo mode
- **Decision:** `DEMO_MODE=live` writes responses to `web/data/cache/`, which is git-ignored because it may hold real wallets' data. `DEMO_MODE=cached` serves from the cache with no key. Curated demo data goes in `web/data/demo/` (committed), from allowed wallets only.
- **Why:** the Analyst key expires Dec 31, and judging and later visits may come after that.

## 2026-12-10: honesty rules
- **Decision:**
  - every replay is labelled
  - no private person's wallet appears in the demo, the README or committed data
  - a paste-any-address path is always available
  - one live *kept* promise appears on camera
- **Why:** the hackathon disqualifies fabricated results. Live breaking would need a mainnet swap, and the budget is strictly $0.
- **Resolved on Dec 11:** the sample button uses a made-up wallet (see above).

## 2026-12-10: stack
- **Decision:** Next.js 15, React 19, TypeScript 5 (pinned; TS 6 drops `baseUrl`, which Next 15 still needs), Anchor 0.31.1, and `@solana/web3.js` 1.x.
- **Why:** the fastest path solo, and Vercel's free tier.
