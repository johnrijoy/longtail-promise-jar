# Hosting the demo (Vercel, sample mode)

The live demo runs in **sample mode**:
- `DEMO_MODE=cached`, with **no CoinGecko key on the server**, so nothing can spend the key's quota or leak it.
- Judges get the made-up sample wallet (labelled), the simulated jar, and the **real** "Live jars on devnet" panel. The panel reads public devnet RPC and needs no key.

## Clean-clone test (done Dec 13, 15:10 UTC)
Only the files git would commit (`git ls-files --others --exclude-standard`, 77 files, no `.env`) were copied to an empty folder. Then:

| Step | Result |
|---|---|
| `cd web && npm ci` | 88 packages |
| `npm test` | **30 / 30 pass** |
| `DEMO_MODE=cached NEXT_PUBLIC_PROGRAM_ID=7GZu… npx next build` | Builds: `/` is static; `/api/jars`, `/api/keeper` and `/api/receipts` are dynamic |
| `next start`, then the routes | `/` 200. The sample wallet's receipts load. `/api/jars` reads the program from devnet. An unknown wallet gets a clear "no saved data… try the sample wallet" message |

## Environment variables (Vercel → Project → Settings → Environment Variables)
| Name | Value | Note |
|---|---|---|
| `DEMO_MODE` | `cached` | Required. Serves the committed sample data only |
| `NEXT_PUBLIC_PROGRAM_ID` | `7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1` | Turns on the live panel and the footer link |
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` | Optional; this is the default |
| `COINGECKO_API_KEY` | **leave unset** | Setting it (with `DEMO_MODE=live`) would let any visitor spend the Analyst quota. Only do that if the user decides to |

## One step, once the user approves
**Option 1: from the public GitHub repo.** This needs the push approval first.
1. vercel.com → Add New → Project → import the repo.
2. **Root Directory: `web`**. Framework: Next.js, detected.
3. Add the variables above, then Deploy.

**Option 2: from this folder, without GitHub.** This needs a Vercel login, which the user does themselves.
```bash
cd web
npx vercel@latest link                      # log in, create the project (user)
npx vercel@latest env add DEMO_MODE production               # value: cached
npx vercel@latest env add NEXT_PUBLIC_PROGRAM_ID production  # value: 7GZuaHF3RGkQvMCkXGD9SCqJFoWf1YEU4psf9toxT2Y1
npx vercel@latest --prod
```

## After the deploy
- Open the URL. Check that the sample wallet → promise → jar flow works, and that the live panel lists the program's transactions.
- Put the URL in the README header ("Live demo") and the Judges table.

Option 1 builds from git, so the root `.gitignore` keeps `.env` and `web/data/cache/` out. Option 2 uploads the `web/` folder, so `web/.vercelignore` keeps out `data/cache/`, which may hold real wallets' cached responses, as well as `.next/`, `node_modules/` and any `.env`.
