# Promise Jar: build plan

**Track:** Consumer Apps · **Deadline:** Dec 15, 23:59:59 UTC · **Budget:** $0 (devnet only) · **Build time:** about 14 h, plus 2–3 h for the video and submission.

Sources (research, kept outside this repo):
- the round-6 top-5 write-up
- the final independent judge's conditions
- the data checks run with the Analyst key on Dec 10

**Judged score:** 45/70 (N6 U5 C8 S7 E5 D7 K7). With a live promise and a no-wallet try path, the judge expects about 51, which would be top 5.

## 1. Goal and pitch

**Pitch:** "Make a crypto promise to a friend. Your wallet keeps the receipts. Break it, and your friend gets the jar."

**What it is:**
1. The app shows, in plain English, the pattern behind your recent losses.
2. You make one promise to fix it, put a small stake in a jar on Solana, and name a friend as witness.
3. If your wallet breaks the promise, the app shows the exact trade, and the jar pays your friend.
4. If you keep it, the stake comes back.

**Winning goal:** reach the top 5 of the Consumer field (rivals score 46–53). To get there we need:
- a real Solana escrow
- one live, honest moment
- a path a judge can try without help

## 2. User story

**Maya, 27, a nurse, started on Solana memecoins in 2026.**
1. She pastes her wallet address.
2. Card 1, her best early catch: she bought a coin 2 hours after its pool opened, and it's up 140%.
3. Card 2, her costliest pattern: 4 of her 6 losing buys were coins under a day old.
4. She promises "No newborns until Mar 1", stakes 0.5 devnet SOL, and sends the witness link to her brother Sam.
5. Sam's page says: "Maya promised… break it and the jar is yours."
6. **Why she returns:** the monthly check, and Sam watching.

## 3. Promise rules

Only rules that CoinGecko data can check are included.

| Rule | Wording | How it's checked | Data |
|---|---|---|---|
| **Small bets** | "No single buy over $X" | Each buy's USD value | wallet trades: `volume_in_usd` |
| **No newborns** | "No coins younger than 24 hours" | Trade time minus the pool's `pool_created_at` | wallet trades plus `/pools/{address}`. pump.fun buys appear as `pool_dex = pump-fun` (checked), so this rule stays |
| **Hold** | "No **swapping** my SOL" | Any trade whose from-token is wrapped SOL | wallet trades: `from_token_address`. Worded "swapping" because transfers don't include native SOL, so a SOL send to an exchange isn't visible |

**Cut:**
- **"Liquidity at time of buy":** the history exists only for PumpSwap and Meteora DAMM v2.
- **"No chasing"** (bought a coin already up 100%): kept as a stretch goal, via pool OHLCV before the trade.

**How a rule is applied:**
- Only trades inside the promise period count.
- Trades CoinGecko flags `is_anomalous` are ignored.
- A pool with no known age is never counted against the user.

## 4. The jar program (devnet)

Anchor 0.31 program `promise_jar`, in `programs/promise_jar/src/lib.rs`.

**The account.** One PDA per promise, with seeds `["jar", promiser, jar_id]`. It holds:
- the promiser, the witness and the keeper
- the `rule_hash`: sha256 of the canonical promise JSON
- the watched mainnet address
- the stake, the deadline and the dispute window
- the state
- the receipt: the breaking trade's signature and time

**The instructions:**

| Instruction | Who signs | Effect |
|---|---|---|
| `create` | promiser | Locks the stake in the PDA (state Open) |
| `accept` | witness | Open → Active |
| `cancel` | promiser | Refunds, if the witness never accepted |
| `report_broken(tx_sig, trade_ts)` | keeper | Active → Broken. The trade time must fall inside the promise period, and late reports are allowed until deadline + window |
| `dispute` | promiser | Broken → Disputed, inside the window |
| `resolve_dispute(uphold)` | keeper | Pays the witness or refunds the promiser |
| `settle_broken` | anyone | After the window: stake to the witness |
| `settle_kept` | anyone | After deadline + window: refund |

**Dispute window:** 48 h by default. The demo uses a short setting (minimum 60 s), always labelled "demo setting".

**Trust model, stated in the README:**
- The program can't see mainnet. The keeper (our server) attests a CoinGecko receipt.
- The receipt's tx signature is stored on-chain, so anyone can check it on Solscan.
- The promiser can dispute.

**Ownership of the watched wallet:** the promiser signs a free message with the mainnet wallet. No funds move.

**Witness payouts:** a witness wallet with no SOL can't receive less than rent-exempt minimum. Use stakes of at least 0.01 SOL, and have the UI warn about an empty witness wallet.

## 5. CoinGecko endpoints

All calls go through the server-only client `web/lib/coingecko-core.ts`. The key is never sent to the browser.

| Endpoint | Used for | Checked on Dec 10 |
|---|---|---|
| `GET /onchain/networks/solana/wallets/{address}/trades` | Receipts; rule checks; keeper | 200. Up to 100 rows. Fields used: `pool_address`, `pool_dex`, `block_timestamp`, `tx_hash`, `kind`, `from/to_token_address`, `volume_in_usd`, `is_anomalous`. Windows ≤30 days. Pagination via `meta.next_cursor` (parameter name to confirm) |
| `GET /onchain/networks/solana/pools/{address}` | `pool_created_at` for No newborns; pool name for the cards | 200, `pool_created_at` present |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{tf}` | "Since you bought" move on the cards; No chasing (stretch) | 200 |
| `GET /onchain/networks/solana/wallets/{address}/transfers` | Context only (no native SOL) | 200 |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Context line on the cards | 200 (the `/networks/solana/...` form returns 404) |

**Quota:** the receipts route checks the ages of up to 25 pools, about 26 calls per wallet. The limit is 500 per minute and 500,000 per month, so there's plenty of room.

**The key expires Dec 31, so demo data is cached:**
- `DEMO_MODE=live` writes every response to `web/data/cache/`, which is git-ignored.
- `DEMO_MODE=cached` serves only from the cache and needs no key.
- Before submitting, copy the curated demo responses into `web/data/demo/` (committed). Only wallets allowed by §6 go there.

Every number on screen gets a "Show the API" toggle naming its endpoint, and "Data by CoinGecko" appears wherever data is shown.

## 6. Honesty rules

These are hard rules.
1. **Label every replay "Replay".** A replay asks: "if you had promised this before these trades, here is what would have broken it".
2. **Never feature a private person's wallet:**
   - in the demo, the video, the README or the committed data
   - in the "Try a sample wallet" button: it uses the author's own wallet, or a wallet chosen by a stated public rule (still to be decided; see DECISIONS).
3. **A paste-any-address path:** judges can try any wallet, including their own.
4. **One live promise.** It's made on Dec 12 on the author's own wallet ("No swapping my SOL", deadline Dec 14) and resolves on camera with `settle_kept`. Budget is strictly $0, so **there is no live broken promise**.
5. **No simulated numbers presented as real.** The devnet stake is labelled "devnet SOL (test money)".

## 7. Demo script (3 minutes)

| Time | Screen |
|---|---|
| 0:00–0:20 | The problem: "We all know our bad habit. We never keep the promise." |
| 0:20–0:50 | Paste a wallet. Receipt cards appear (best early catch, costliest pattern), and "Show the API" opens. |
| 0:50–1:20 | The app suggests a promise from the worst pattern. Pick a deadline and stake, then sign `create` (devnet). |
| 1:20–1:40 | The witness opens the link and signs `accept`. Their page shows live status. |
| 1:40–2:20 | **Moment (labelled "Replay"):** "you'd have broken it on Dec 7 at 02:14, here's the trade". The keeper sends `report_broken`; after the demo window, `settle_broken` tips the jar into the friend's wallet. Explorer link. |
| 2:20–2:45 | **Live:** the Dec 12 promise resolves, `settle_kept`, and the stake comes back. |
| 2:45–3:00 | "Kept 1, broken 1. Your friend is watching." Data by CoinGecko. |

**Replay vs reality:** the devnet jar in the replay is real, but the breaking trade it cites is a past trade. Say so out loud and on screen.

## 8. README and submission checklist

**Hackathon rules:**
- [ ] Public GitHub repo with an MIT LICENSE
- [ ] Live app link (Vercel free tier, `DEMO_MODE=cached` fallback)
- [ ] README: setup steps, `.env.example`, "How CoinGecko API is used", "How Solana is used"
- [ ] 2–4 screenshots or GIFs
- [ ] "Data by CoinGecko" wherever data appears
- [ ] Video of 3 minutes or less, public link, showing the Solana flow
- [ ] No secrets in git history: `git grep -iE "api[_-]?key|secret|private"`, `.env` ignored
- [ ] Every claimed integration really exists in the code
- [ ] All work dated Dec 1 or later
- [ ] Superteam Earn form: name, pitch, CoinGecko role, Solana use, X handles

**Ours:**
- [ ] A "Judges: 90 seconds" table at the top of the README (try path, video, program id on the devnet explorer)
- [ ] Program id and example transactions linked
- [ ] Post tagging @coingecko_api and @superteam

## 9. Risks and the switch rule

| Risk | Fix |
|---|---|
| Toolchain not installed (Rust, Solana CLI, Anchor) | The user installs them in WSL Ubuntu on Dec 11 (commands in the README). Budget about 1–2 h. |
| Devnet SOL needs a CAPTCHA on the web faucet | The user funds the deploy, promiser and witness wallets at faucet.solana.com. Deploying needs about 2–3 SOL. |
| Trusted keeper | Store the tx signature on-chain; dispute window; say so in the README |
| Replay feels staged | Label it; add one live promise; paste-any-address path |
| New swaps take time to show up in trades | Test on Dec 12. The live promise is a *kept* one, so indexing lag doesn't matter |
| Key expires Dec 31 | Cached demo mode |
| Witness payout below rent minimum | Stake of at least 0.01 SOL; UI warning |
| Cross-track gate | Trading is Knife Guard, so this passes. Never show a "loss autopsy" framing |

**Switch rule:** if the program isn't deployed on devnet by the **end of Dec 12 (UTC)**, switch to **Gecko Advent** (solo). It reuses `web/`, the CoinGecko client and the cache. Switch to Twelve Days of Coins only if 4–6 friends hide coins by Dec 12.

## 10. Schedule (about 14 h of build)

| When (UTC) | Hours | Work |
|---|---|---|
| **Dec 11** | 1.5 | Install the toolchain (user), fund wallets (user, CAPTCHA), `anchor build`, `anchor keys sync` |
| | 2 | Program tests: one per instruction, on localnet |
| | 1 | Deploy to devnet. Pick the sample-wallet rule |
| **Dec 12** | 2 | Receipt cards: best early catch, costliest pattern (trades, pool age, OHLCV "since you bought") |
| | 2 | Promise form, wallet adapter, `create`; witness page with `accept` |
| | 0.5 | **Create the live promise** (author's wallet, Hold, deadline Dec 14). Check how fast new trades show up |
| **Dec 13** | 2 | Keeper: `getProgramAccounts`, rule check, `report_broken`, settle cranks |
| | 1 | Replay mode with the labelled demo window; jar-tip animation |
| **Dec 14** | 1 | Cached demo data, `DEMO_MODE=cached`, deploy to Vercel |
| | 1 | README, screenshots, "Show the API" on every card, attribution check |
| | — | Live promise resolves: `settle_kept` on camera |
| **Dec 15** | 2–3 | Video, secret scan, clean-clone test, Superteam submission, posts |

If a block overruns, cut in this order: the No chasing stretch, the paper-hands card, then the dispute UI. The dispute *instruction* stays.
