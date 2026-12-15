# The live promise

## Status (Dec 15): dropped. No live promise was made
Plan B's last cut-off passed without the approvals it needed, so **no real jar exists on devnet** at submission. The program's only transaction is its deploy. The runbook below is kept for after the hackathon.

## Earlier status (Dec 13, 15:00 UTC): Plan A missed its cutoff
Plan A (a 2-day promise on the user's own wallet, made by Dec 13 12:00 UTC) didn't happen: the user's inputs didn't arrive in time. **Plan B** keeps a real, settled jar on devnet before the deadline, shown in the app's "Live jars on devnet" panel and on camera.

**Nothing below has been run.** It needs the user's approval for each of:
- **(a)** creating two devnet-only keypairs (witness, keeper) in `.data/keys/` with `npm run demo-keys`;
- **(b)** spending from the deploy wallet: about **0.063 SOL at peak and about 0.011 SOL net** (see Cost);
- **(c)** reading the deploy wallet's keypair from Windows through `\\wsl.localhost\Ubuntu\home\johnr\.config\solana\id.json`. This is read-only and runs no WSL builds, but it does start the WSL VM if it isn't running.

### Which wallet the promise watches (pick one)
| Option | Watched wallet | Honest label in the video | Needs |
|---|---|---|---|
| **B1 (preferred)** | The user's **own** mainnet wallet | "My real wallet; the keeper read my real trades." | The address, from the user |
| **B2** | The deploy wallet's own address `FVNm…X1G`. It's the user's key, devnet-only, and CoinGecko returns **0 mainnet trades** for it (checked Dec 13) | "A fresh wallet of mine with no mainnet trades. The keeper still reads CoinGecko and finds nothing, so the jar refunds." That makes the promise easy to keep, and we say so | Nothing more |

Never a third party's wallet.

### Timing
- Promise: **"No swapping my SOL"** (`hold-sol`).
- Stake: 0.05 devnet SOL.
- Dispute window: 3600 s, the "demo setting".
- Deadline: **3 h after creation**. Settling is possible 1 h after the deadline, so the whole thing takes about 4 h.

| | Create and accept by | Deadline | `settle_kept` on camera from |
|---|---|---|---|
| Recommended | Dec 14, 09:00 UTC | Dec 14, 12:00 | Dec 14, 13:00 (as in the original plan) |
| Latest safe | Dec 15, 10:00 UTC | Dec 15, 13:00 | Dec 15, 14:00, leaving 4 h before the 18:00 safe-submit time |

**Optional B3 (a jar judges can see while they judge):** after B1 or B2 settles, make a second jar with the deadline **Dec 22, 12:00 UTC** and the default 48 h window. It stays **Active** in the live panel throughout judging (Dec 16–22). It locks 0.05 SOL until it's settled after Dec 24 (`settle-kept`, sent by anyone).

### Cost (from the deploy wallet, which held 2.204 SOL on Dec 12)
| Item | SOL | Comes back? |
|---|---|---|
| Stake | 0.05 | Yes, at `settle_kept` |
| Jar account rent (290 bytes) | about 0.0029 | Yes, when the jar closes |
| Witness fee money (`fund`) | 0.01 | Stays with the witness key (devnet) |
| Transaction fees (about 4) | about 0.00002 | No |
| **Peak / net** | **about 0.063 / about 0.010** | |

B3 adds 0.053 SOL, locked until about Dec 24. The wallet stays well above the 1 SOL floor.

### Exact commands
Run them from Windows (Git Bash) in `projects/promise-jar/`, after approval:
```bash
W='\\wsl.localhost\Ubuntu\home\johnr\.config\solana\id.json'     # promiser = deploy wallet (approval c)
npm run demo-keys                                                        # approval (a): prints the witness and keeper pubkeys
WIT=<witness pubkey printed above>; KEEP=<keeper pubkey printed above>
WATCH=<B1: your mainnet wallet | B2: FVNm2FZQNgF8JA8wQfAgvMwpXQikBdnwVcV7Vw3f8X1G>
DL=$(date -u -d '+3 hours' +%Y-%m-%dT%H:%M:00Z)

npm run jar -- promise --rule '{"id":"hold-sol"}' --watched $WATCH --deadline $DL     # offline: canonical JSON and hash
npm run jar -- create  --promise .data/promises/<hash>.json --witness $WIT --keeper $KEEP \
                       --stake 0.05 --window 3600 --wallet "$W"                      # approval (b): locks 0.05
npm run jar -- fund    --to $WIT --sol 0.01 --wallet "$W"                             # witness fee money
npm run jar -- accept  --jar <jar address> --wallet .data/keys/witness.json
npm run jar -- status                                                                 # 1 open jar; also in the app's live panel

# after the deadline (any time): a dry-run keeper check, on camera
npm run jar -- check --jar <jar address>
# after deadline + 1 h: the keeper sees no breaking trade and settles (fee paid by the deploy wallet)
npm run jar -- check --jar <jar address> --send --wallet "$W"                         # sends settle_kept
```

Note on `check --send`: `settle_kept` is open to anyone, so the deploy wallet can send it. Only `report_broken` needs the keeper's key.

After it settles, put the explorer links (create, accept, settle) in the README's Judges table. The app's live panel shows the three transactions as "Promise made, stake locked", "Witness accepted" and "Promise kept: stake refunded".

---

# Plan A (original; cutoff missed)

The one real, unstaged moment in the demo (PLAN.md §6, honesty rule 4). The author makes a real promise about their **own** mainnet wallet and locks a devnet stake. On camera after the deadline:
1. The keeper reads the wallet's real trades from CoinGecko.
2. It finds no break.
3. `settle_kept` returns the stake.

Budget is $0, so there is no live *broken* promise. The broken path is shown as a labelled **Replay**.

## The promise
| Setting | Value | Why |
|---|---|---|
| Rule | **"No swapping my SOL"** (`{"id":"hold-sol"}`) | Easy to keep for 2 days. Use Small bets instead if you trade from that wallet daily |
| Watched wallet | your own mainnet wallet | Never anyone else's. The address only goes in `.data/` (git-ignored) unless you choose to publish it |
| Deadline | **Dec 14, 12:00 UTC** | Leaves Dec 14 afternoon to record |
| Dispute window | **3600 s (1 h), shown as a "demo setting"** | The product default is 48 h. That would push settling to Dec 16, after the deadline |
| Stake | 0.05 devnet SOL (test money) | At least 0.01 SOL, so the witness payout clears rent |
| Promiser | the deploy wallet (`~/.config/solana/id.json`) | Already funded |
| Witness | a friend's devnet wallet if you have one; otherwise a second keypair **you** create | The witness must sign `accept` and needs about 0.01 SOL for the fee |
| Keeper | a third keypair **you** create (`KEEPER_KEYPAIR_PATH`) | Kept separate from the promiser so the keeper isn't judging its own promise. On the kept path it signs nothing, because `settle_kept` is open to anyone |

**Latest safe time to create and accept it: Dec 13, 12:00 UTC.** That still leaves a 24 h period. Do it on Dec 12 right after deploying if you can.

## Steps
**Where to run them:**
- Keypairs and transfers: in WSL, with `solana`.
- The jar CLI: on **Windows**, in `projects/promise-jar/`, after `npm install`. WSL has no Node.

Point `--wallet` at the WSL files through `\\wsl.localhost\Ubuntu\home\johnr\…`, for example `--wallet "\\wsl.localhost\Ubuntu\home\johnr\.config\solana\id.json"`. On Windows, replace each `$(solana address -k …)` with the address you get from running `solana address -k …` in WSL.

Creating the two keypairs is your call; nothing here creates keys for you. In WSL:
```bash
solana-keygen new --no-bip39-passphrase -o ~/pj-witness.json     # skip if a friend is the witness
solana-keygen new --no-bip39-passphrase -o ~/pj-keeper.json
solana transfer --allow-unfunded-recipient $(solana address -k ~/pj-witness.json) 0.02 --url devnet
```

**1. Fix the promise and its hash** (works offline; saved in `.data/promises/`):
```bash
npm run jar -- promise --rule '{"id":"hold-sol"}' --watched <YOUR mainnet wallet> --deadline 2026-12-14T12:00:00Z
```

**2. Lock the stake** (promiser signs):
```bash
npm run jar -- create --promise .data/promises/<hash>.json --witness $(solana address -k ~/pj-witness.json) \
  --keeper $(solana address -k ~/pj-keeper.json) --stake 0.05 --window 3600 --wallet ~/.config/solana/id.json
```

**3. The witness accepts:**
```bash
npm run jar -- accept --jar <jar address> --wallet ~/pj-witness.json
```

**4. Until Dec 14, 12:00 UTC:** don't swap SOL from the watched wallet. Check any time:
```bash
npm run jar -- check --jar <jar address>      # dry run: reads CoinGecko, prints the decision
```

**5. On camera, after Dec 14, 13:00 UTC:**
```bash
npm run jar -- status --jar <jar address>
npm run jar -- check  --jar <jar address>                                   # "settle_kept: ... no broken trade"
npm run jar -- check  --jar <jar address> --send --wallet ~/pj-keeper.json  # sends settle_kept; prints the explorer link
```
`--send` needs that wallet to hold about 0.001 SOL for the fee. Any funded wallet can send `settle_kept`.

**Checks built in:**
- The CLI refuses non-devnet RPCs.
- It checks the saved promise against the on-chain `rule_hash` before the keeper acts.
- It uses chain time, not the laptop clock.

## If it can't be on-chain in time
**Plan B: a short live promise, if the program deploys by Dec 14 morning.** The steps are the same, with these settings:
- a deadline about 3 h after creation
- `--window 60` (a "demo setting")
- create, wait, check and settle on Dec 14

It is still a real promise on real data and a real devnet jar, just a short one. Say so in the video.

**Plan C: no program on devnet at all.** The honest fallback has two parts:
1. **Fix the promise publicly on Dec 12–13.** Step 1 above needs no chain. It prints the canonical JSON and its sha256. Publish that hash somewhere timestamped, for example an X post or a git commit; you choose which.
2. **After the deadline, run the keeper live on camera** against your real wallet:
   ```bash
   cd web && npm run keeper -- <your wallet> '{"id":"hold-sol"}' <start ISO> 2026-12-14T12:00:00Z
   ```
   It prints **KEPT** or **BROKEN** from live CoinGecko data. The app's jar view shows the same promise with its label, "Simulated jar: same rules as the devnet program".

In the video and README, say plainly: *"The escrow program is written and tested; it wasn't deployed in time, so the jar here is simulated. The promise and the trade data are real."* Never show a simulated jar as on-chain.
