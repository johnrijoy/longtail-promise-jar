# Promise Jar

> Make a crypto promise to a friend. Your wallet keeps the receipts. Break it, and your friend gets the jar.

**Track:** Consumer Apps · **Hackathon:** Long Tail (CoinGecko × Superteam, Solana) · **Live demo:** https://longtail-promise-jar.vercel.app · **Demo video:** _TBD_ · **Program (devnet):** [`7GZuaH…`](https://explorer.solana.com/address/7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1?cluster=devnet)

## Judges: 90 seconds
| | |
|---|---|
| **Try it, no key or wallet** | `cd web && npm install && npm run build && npm start` → http://localhost:3000 → **Try a sample wallet** (made-up data, labelled) |
| **Your own wallet** | paste any Solana address (needs a CoinGecko key in `.env`) |
| **The escrow program** | [`programs/promise_jar/src/lib.rs`](programs/promise_jar/src/lib.rs): 8 instructions, stake in a PDA, 48 h dispute window |
| **Tests** | `cd web && npm test` (30 tests: rules, jar, keeper, cards, data, devnet decoding); program tests in [`tests/promise_jar.test.ts`](tests/promise_jar.test.ts) (10 tests on a local validator: **pass**) |
| **Devnet program** | Program [`7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1`](https://explorer.solana.com/address/7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1?cluster=devnet) (10 program tests pass on a local validator). The app's **Live jars on devnet** panel reads it directly. **No real jar has been made on devnet yet**: the program's only transaction is its deploy, so the panel shows an empty jar list. Every jar a judge makes in the app is simulated (labelled). |

> **Status at submission (Dec 15):** the receipts, the rules, the keeper and the whole promise flow run in the browser against a **simulated jar** that applies the deployed program's exact rules. The program itself is deployed on devnet and tested; the jar CLI (`npm run jar`) talks to it. The web app does **not** sign wallet transactions yet, and no live promise was made before the deadline. The plan is in [docs/PLAN.md](docs/PLAN.md).

**Try it with no API key:** `cd web && npm install && npm run build && npm start`, open http://localhost:3000, then click **Try a sample wallet**. The sample wallet is **made up**: its trades and pools don't exist, and every screen says so.

## What it does
1. **Your receipts.** Paste any Solana wallet. Promise Jar reads its recent trades through CoinGecko and shows, in plain English, the habit behind its losses. For example: "4 of your 6 losing buys were coins under a day old."
2. **One promise.** Pick a rule you can actually be checked on:
   - **Small bets:** no single buy over $X.
   - **No newborns:** no coins younger than 24 hours.
   - **Hold:** no swapping my SOL.
3. **The jar.** Put a small stake in a jar on Solana and name a friend as witness. If a trade breaks the promise, the app shows that exact trade and the jar pays your friend. If you keep the promise, you get the stake back.

Every replay of past trades is labelled **Replay**. No private person's wallet is featured.

## Screenshots
The receipts, promise and jar screens use the **made-up** sample wallet and the simulated jar, both labelled in the app. The dark "Live jars on devnet" panel is real: it reads the program on devnet. (UI redesigned on Dec 15: same logic, fewer words.)

| Home | Receipts (paper receipts) and the replay scoreboard |
|---|---|
| ![Home, with the live devnet panel](docs/screenshots/1-home.jpg) | ![Receipt cards](docs/screenshots/2-receipts.jpg) |
| **The promise** | **The jar tips (Replay, simulated jar)** |
| ![Promise form](docs/screenshots/3-promise.jpg) | ![Jar tipped](docs/screenshots/4-jar-tipped.jpg) |

## How CoinGecko API is used
All calls run on the server (`web/lib/coingecko-core.ts`). The key never reaches the browser. The "Show the API" toggle names the endpoint behind each number.

| Feature | Endpoint | Why |
|---|---|---|
| Receipts and rule checks | `/onchain/networks/solana/wallets/{address}/trades` | Each trade's time, pool, DEX (including pump.fun), tokens and USD value |
| No newborns; the receipt cards | `/onchain/networks/solana/pools/{address}` | `pool_created_at` (how old the coin was when it was bought), the pool name, and the current token prices for "up 140% since" |
| Keeper check | `/onchain/networks/solana/wallets/{address}/trades` | Did a trade inside the promise period break the rule? The earliest one becomes the on-chain receipt |
| Planned | `/pools/{address}/ohlcv/{timeframe}`, `/onchain/wallets/{address}/pnl?networks=solana` | "No chasing" rule (stretch) and an all-time PnL line |

Responses are cached so the demo keeps working after the hackathon's API key expires:
- `DEMO_MODE=live` writes every response to `web/data/cache/`, which is git-ignored.
- `DEMO_MODE=cached`, or no key set, serves saved responses only.
- `web/data/demo/` (committed) holds the made-up sample wallet, written by `npm run make-sample-data`.

## How Solana is used
- **The `promise_jar` Anchor program on devnet** (`programs/promise_jar`) holds each promise's stake in a PDA. The flow:
  - `create`: the promiser locks the stake.
  - `accept`: the witness signs.
  - `report_broken`: the keeper attests the breaking trade's signature and time.
  - `dispute`: the promiser can contest, inside a dispute window.
  - `resolve_dispute`: **the keeper** decides a dispute: uphold (pay the witness) or reject (refund).
  - `settle_broken` / `settle_kept`: pay the witness, or refund the promiser. Anyone can send these once the time rules allow.
- **Where it runs today:** the program is live on devnet and the jar CLI (`npm run jar`) sends every instruction to it. The web app shows real jars read-only ("Live jars on devnet"); its own promise flow runs a **simulated jar** with the program's exact rules, because browser wallet transactions aren't built yet.
- **The watched wallet is mainnet.** Trades are read through CoinGecko. *Planned, not built:* proving you own the watched wallet by signing a free message. Today nothing stops someone from promising about a wallet they don't control, or from trading from a second wallet.
- **Trust model:** a Solana program can't read mainnet trades, so the keeper (our server) attests them. The trade's signature is stored on-chain so anyone can check it on an explorer. The promiser can dispute, but **the same keeper resolves the dispute**: the dispute window makes a wrong report visible and reversible, not independent. A neutral resolver (for example, the witness and promiser agreeing) is future work.

## Setup
**Web app (Node 22+):**
```bash
cp .env.example .env        # add your CoinGecko API key (Analyst plan for the wallet endpoints)
cd web
npm install
npm run dev                 # http://localhost:3000
```
With no key (or `DEMO_MODE=cached`), the app serves saved responses only. **Try a sample wallet** always works, and pasting other wallets returns a clear "no saved data" message.

**Other scripts (in `web/`):**
- `npm run build`: production build
- `npm run typecheck`
- `npm test`: unit tests (rules, mock jar, keeper, receipt cards, offline data layer). No network, no key.
- `npm run keeper -- sample`: dry-run keeper on the made-up sample wallet. Or `npm run keeper -- <wallet> '{"id":"hold-sol"}' <startISO> <deadlineISO> [nowISO]`. It signs nothing.
- `npm run make-sample-data`: rewrites the made-up sample wallet in `web/data/demo/`
- `npm run check-rules -- <saved-wallet-trades.json>`: offline rule check

**Program: live on devnet** (deployed Dec 12): [`7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1`](https://explorer.solana.com/address/7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1?cluster=devnet) · [deploy transaction](https://explorer.solana.com/tx/2mx3ShJLA8gFQo4XUxPBu2ELnq1hLTGWDXPWP8uDj5WkJLA83dKJyCtPwJbx86jH9eDy8CbAXg9X2CMC6qSB343R?cluster=devnet). SBPF v3, built with Solana 4.1.2 tools. The full recipe is in [docs/DEPLOY.md](docs/DEPLOY.md), with a Solana Playground fallback.
```bash
# WSL (Rust, Solana CLI, Anchor 0.31.1 installed; see docs/DEPLOY.md)
bash scripts/wsl-deploy.sh --no-deploy   # keys sync, cargo-build-sbf (Solana 4.1.2 tools, --arch v3), anchor idl build
bash scripts/wsl-localnet.sh             # local validator with the program loaded
# Windows, in this folder
npm install && npm run test:program      # 10 program tests (about 35 checks) on the local validator
# WSL, once the deploy wallet holds about 1.8 devnet SOL (SBPF v3, 228,592-byte .so)
bash scripts/wsl-deploy.sh               # deploy to devnet; writes NEXT_PUBLIC_PROGRAM_ID to .env
```

**Devnet jar CLI** (`npm run jar -- …` from the project root): `promise`, `create`, `accept`, `status`, `check` (the keeper; `--send` to act), `settle-kept`, `settle-broken`, `dispute`, `cancel`. Also `fund` (at most 0.1 devnet SOL, for a witness's fees). It runs on devnet only, never creates keys, and checks the promise record against the on-chain `rule_hash`. Keys for a live promise (none made yet) come from a separate script, `npm run demo-keys`, which makes devnet-only witness and keeper keys in `.data/keys/` (git-ignored) and never overwrites them. See [docs/LIVE_PROMISE.md](docs/LIVE_PROMISE.md).

## Project tracking
- [Plan](docs/PLAN.md)
- [Devlog](docs/DEVLOG.md)
- [Tasks](docs/TASKS.md)
- [Decisions](docs/DECISIONS.md)
- [Deploy](docs/DEPLOY.md) · [Live promise](docs/LIVE_PROMISE.md) · [Hosting](docs/HOSTING.md) · [Video script](docs/VIDEO_SCRIPT.md)

## License
MIT. See [LICENSE](LICENSE).

---
Data by [CoinGecko](https://www.coingecko.com/en/api)
