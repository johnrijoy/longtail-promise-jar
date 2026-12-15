# Demo video script (2:50 target, hard limit 3:00)

**Recording:**
- Screen at 1280×800, browser zoom 110%. Record with OBS or Loom; upload to YouTube (unlisted) or Loom.
- **Record after** the live jar has settled (docs/LIVE_PROMISE.md, Plan B), so the explorer shows a real create → accept → settle.

**Honesty rules for the voice-over:**
- Say "made-up sample wallet" and "simulated jar" whenever they're on screen.
- Say "devnet test money".
- Never call the replay live.

| Time | On screen | Voice-over (about 150 words a minute) |
|---|---|---|
| 0:00–0:15 | Home page, title and the lede | "Promise Jar is a promise to a friend, enforced by your real trades. You lock a little SOL in a jar, and CoinGecko checks your wallet. Break the promise, and your friend gets the jar." |
| 0:15–0:45 | Click **Try a sample wallet (made-up data)**. The receipt cards appear. Point at "Costliest pattern: 4 of 5 losing buys were coins under a day old" | "Start with your receipts. This is a made-up sample wallet, labelled as such. Promise Jar pulls its trades from CoinGecko's on-chain wallet-trades endpoint, then checks each pool's creation time. The pattern jumps out: four of five losing buys were coins less than a day old." |
| 0:45–0:55 | Open **Show the API** on a card | "Every number shows the CoinGecko endpoint it came from." |
| 0:55–1:20 | Click **Promise it**. Rule "No coins younger than 24 hours", stake 0.05, the made-up witness. Click **Lock the stake** | "One click turns the pattern into a promise. Pick a stake, name a friend as witness. In the browser this is a simulated jar that runs the devnet program's exact rules, so you can try it without a wallet." |
| 1:20–1:45 | **Accept as witness** → **Demo clock** → **Jump to the deadline** → **Check my trades now** → "Broken…" with the trade → **Report it on the jar**. The jar tilts | "The friend accepts. Fast-forward the clock. The keeper reads the trades from CoinGecko and finds the exact buy that broke the promise. It reports it, and the jar tips." |
| 1:45–2:00 | **Jump to the end of the dispute window** → **Pay my friend**. The jar pours out, and "0.05 devnet SOL went to your friend" | "You get a dispute window. If you don't contest it, anyone can settle, and the stake goes to your friend." |
| 2:00–2:35 | Scroll to **Live jars on devnet**, then click through to Solana Explorer: the program, then the real jar's **create**, **accept** and **settle_kept** transactions. Optional cut: a terminal running `npm run jar -- check` (dry run), printing "0 recent trades… decision: settle_kept" | "That was the simulation. This is the real thing: an Anchor program on Solana devnet. Here's a real promise I made on [Plan B: my own wallet / a fresh wallet of mine with no trades], with a real witness key. After the deadline the keeper read the wallet's trades from CoinGecko, found no breaking trade, and the program refunded the stake. Create, accept, settle: all on-chain." |
| 2:35–2:50 | README: How CoinGecko is used, How Solana is used, the trust model | "The keeper attests mainnet trades, and each breaking trade's signature is stored on-chain, so anyone can check it. The program is open source, tested, and live on devnet. Data by CoinGecko." |
| 2:50 | End card: repo URL, live demo URL, program ID | (silence) |

**Cuts if the video runs long:** drop "Show the API" (0:45–0:55) and the README shot (2:35–2:50). **Never cut** the Explorer section: it's the part judges asked for.

**Before recording:**
- [ ] The live jar has settled; its three Explorer links are open in tabs.
- [ ] The app runs in sample mode (`DEMO_MODE=cached`), or the hosted URL is up.
- [ ] Notifications are muted; no private wallet, key, `.env` or API key is visible on screen.
- [ ] The final cut is 3:00 or less and public by link; the link is in the README.
