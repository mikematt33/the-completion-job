# The Completion Job

A planning board for the PAYDAY 2 achievements you have not unlocked yet. Enter your Steam ID or import your list, and it groups what is left by heist, builds sessions that fit the time you have, and keeps track as you tick things off. Progress stays in your browser; there is no account to create and nothing to install.

![The board: planner controls above a session plan with a warm-up run, a GO Bank stealth run that says why it was picked, and an Infamy break](docs/board.png)

## What it does

The site opens on a start screen that asks for your Steam ID or your achievements file. Once a list is in, there are three views.

The board opens with "Play this next": a plan for your next session, quick time choices, and other contracts to compare. Each run says why it was picked and comes with a briefing: difficulty, approach, day, time limits, and loadout conditions. Keep a run while reshuffling, choose a compatible replacement, add achievements from the vault, mark runs complete, copy the plan, or print it. Start a session for a timer and a focused checklist. Below the plan, the board shows progress, recent sessions, and remaining work by heist. On a phone-sized screen a compact overview sits at the top of the board with the next contract, overall progress, and the **Start session** (or **Resume session**) button.

The vault lists every remaining achievement with its original Steam description. You can search, filter by heist, type, status, or difficulty, sort by rarity, and group by heist. Each achievement has a notes field, a "set aside for later" option, links to the PAYDAY wiki and Steam guides, and, for a small set of achievements, a [solo guide](#solo-achievement-guide).

Preferences hold your name, Steam ID, Infamy rank, playstyle, comfortable and maximum difficulty, session length, batch size, DLC reminders, mods, and optional per-heist time estimates. The board also has built-in and custom presets, quick session lengths, run locks, and approach/focus/skip controls. Compact density and larger text are available in Preferences. Settings, custom tags, session history, and active sessions stay in this browser and in exported backups.

**Sign out** in the top bar clears this browser and returns to the start screen, so another player can use the same device.

Difficulty is shown with skulls, the same way the game does it.

## How the planner works

It reads the achievement descriptions. From each one it pulls the heist name, the difficulty and whether it says "or above", stealth or loud wording, the day number, time limits, loadout restrictions such as "using only" or "without using", and crew wording. Each target also gets a rough time estimate from its type and conditions.

Targets on the same heist are grouped, then split so a stealth target never shares a run with a loud one, different days stay separate, and targets whose difficulties cannot be met in one playthrough go into separate runs. An exact difficulty ("on Hard") is fixed; an "or above" difficulty is a minimum. So "Hard" and "Hard or above" share a run, "Normal" and "Hard" do not, and "Hard" and "OVERKILL or above" do not. Targets with no stated difficulty go wherever they fit. Those groups drive the ranking, time estimates, target counts, and briefings, and swaps only offer replacements that stay compatible with the rest of the run. A briefing says "Play on X to cover every target here" only when that difficulty really does cover all of them; otherwise it says no single difficulty does. Targets that share a run only add a few minutes each.

### Choosing the heist

Every possible run is scored under the strategy you pick, and the best one leads the session. The factors are: how many targets share the run, minutes per target, whether the run clears the heist or nearly does, how many skulls it sits above your comfortable difficulty, how commonly its targets are unlocked (only when the imported list carries global unlock percentages; Steam fetches do not), crew wording when you play solo, and whether it matches your stealth or loud preference. The run's card lists the reasons that applied.

- **Balanced** weighs all of those.
- **Easy wins** leans hard on difficulty fit, short runs and commonly unlocked targets, and leaves the hard challenge out of the session.
- **Biggest clusters** is the old behaviour: the most targets in one run wins, whatever the difficulty.

**Show another option** cycles through the top few plans (the board says which option is selected). The board also lists alternative contracts with their target counts, estimated time, approach, and reason for selection. Choosing one focuses the plan on that heist. The ranking is deterministic: the same list, progress and settings always give the same options.

You can steer it. Focus heist pins an eligible heist to the front; **Show another option** then reshuffles only the rest. Skip a heist removes it from plans until you take the chip off. A maximum difficulty, stealth only, or loud only can exclude targets; Prefer stealth and Prefer loud only tilt the ranking. The board tells you how many targets your limits and skips hide. DLC names you list are matched against descriptions as reminders only, never automatic exclusions.

### Fitting the session

Runs are added until your session length or batch size is used up. Quick lengths are available on the board; use Preferences for a custom length and optional full-run time estimates for individual heists. The planner judges every run by its actual estimate, including your per-heist overrides, not by its rank alone. If the highest-ranked run is longer than the session and another eligible run fits, the fitting run leads; the longer one is still listed under "Other contracts". If nothing fits, the closest longer run leads and the board says how many minutes over the session it is, and each longer alternative shows how much extra time it needs. For example, with a 15-minute Biggest Clusters session, a 10-minute Jewelry Store run leads even when a 90-minute Big Bank run ranks higher.

With variety on, a session opens with quick objectives, puts the best-scoring heist run next, adds at most one hard challenge, then fills with other heists. Runs you keep and targets you add from the vault are never trimmed to fit the time; when they push the plan over your session length, the board names the overage. Infamy breaks go at the end.

What it cannot tell you: whether two targets on the same heist can be earned in the same run (beyond the difficulty rule above and the few pairings the solo guide has confirmed), whether a solo mod covers a crew achievement (beyond the guide), or how long a run will take you. Estimates are rough unless you set your own. Treat the briefing as a checklist. The "How the planner works" button on the board says the same thing in the app.

## Solo achievement guide

Some achievement details have an optional guide: practical setup, whether a crew is required, solo-mod support, and targets confirmed to share a run. The run briefing adds a short hint when it helps: a solo or solo-mod player gets a note when a crew-worded target has a mod listed in the guide, and any player gets a note when two targets in the run are confirmed to share one run.

The guide is small and cautious on purpose. Every claim links to its source and carries the date the sources were checked. Anything the sources do not state shows as unknown rather than being guessed. Solo-mod support currently comes from the [Solo Achievements](https://github.com/Cigaras/Payday-2-Solo-Achievements) mod's own README and `mod.txt` (version 1.0.3). That is the author's documentation; it has not been tested against the current game here, and the guide says so.

Entries live in `guides.js`, separate from the description parser. Each is keyed by the Steam achievement API identifier (`apiName`), which Steam fetches and Steam API exports carry; saves and files made before identifiers were kept fall back to the achievement's name. To add one, add any new sources to `SOURCES`, then an object to `GUIDES` with `apiName`, `name`, `setup`, `crew`, `soloMod` and `pairs`, each claim pointing at a source id. Leave a field empty or `null` when it is not verified. The tests check that every claim cites a known source and that pairings are listed both ways.

Adding the identifier does not touch saved progress: achievement ids are unchanged, so existing checkmarks, notes, and backups keep working.

## Getting your achievements

### Straight from Steam

When the site has a Steam proxy configured (see [Fetching from Steam](#fetching-from-steam-the-proxy) below), type your Steam ID or vanity name on the start screen and press **Fetch from Steam**. The list loads in a second or two, and from then on the app refreshes it from Steam every time it opens. Your profile's game details must be public for Steam to answer. Only the Steam ID leaves your browser; your checkmarks, notes, and plans do not.

If Steam has unlocked something since the last visit, a short summary shows what changed. **Refresh from Steam** on the board (or the `r` key) does the same on demand. Each fetch also reads your Infamy rank and level from Steam's stats feed, so the Infamy preference fills itself in and the board shows your current rank next to the next milestone.

### From a file

Without a proxy, or for a private profile, the site takes a JSON file of your achievements. The straightforward way to get one is the Steam Web API, which any Steam account can use:

1. Create a key at https://steamcommunity.com/dev/apikey. The domain name field is not checked; put anything.
2. Find your SteamID64, the 17-digit number in your profile URL or under Edit Profile. Your game details must be public.
3. Open this address in your browser with your key and ID filled in, and save the page as a `.json` file:

   ```text
   https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?appid=218620&l=english&key=YOUR_KEY&steamid=YOUR_ID
   ```

4. Import that file on the start screen.

`l=english` matters. Without it Steam returns only internal identifiers, and the planner has nothing to read. Hidden achievements come back with an empty description even with the language set; those import fine and are filed under General challenges.

Keep the key to yourself. The site never asks for it and has nowhere to store it. You can delete it afterwards from the same Steam page.

The start screen walks through the same steps, and a name and Steam ID can be entered there too. Both are optional. Without a proxy the Steam ID is only used to link to your achievements page.

### Building the file by hand

Any JSON with an `achievements` array works. Each entry needs a name and a status. The description is what the planner reads, so include it where you have it:

```json
{
  "counts": { "total": 1342, "unlocked": 1094, "locked": 248 },
  "achievements": [
    { "name": "Achievement name", "description": "Full requirement text", "status": "locked" }
  ]
}
```

`counts` is optional. If present, the number of locked records in the file must match `counts.locked`, and `total` must equal `unlocked` plus `locked`. This catches partial exports: a saved copy of the Steam achievements web page only contains the rows that were on screen, and the importer rejects `.html` files for that reason.

A complete list with no locked achievements is accepted and shown as 100% complete. The app saves only the locked rows, so a finished list is stored, exported and restored as an empty `achievements` array plus `counts`. That empty form is accepted only when the totals reconcile (`total` is at least 1, `locked` is 0, and `unlocked` equals `total`); an empty array with no counts, or with counts that do not add up, is still rejected, as are partial and malformed files. A completed board stays on the 100% screen across a reload, an export, and a backup restore, whether it got there from an import or from a Steam refresh.

## Your data

Checkmarks, notes, personal tags, presets, plans, session history, and preferences are written to browser storage every time they change. An active session survives a reload. The sidebar shows when the last save happened.

### Playing and reviewing a session

Choose **Start session** to open a focused checklist and timer. Checkmarks update your progress as usual. **Finish session** records the elapsed time, achievements checked off during the session, and their heists. The count is measured against what was already complete when the session started. That baseline is saved with the session, so reloading mid-session does not change it: something you checked off before starting is not counted, and something you complete during the session still is, including in saves that use older checkmark formats. The board summarizes recent sessions; history is local and is not used to automatically change estimates.

In the session checklist the keyboard works end to end: Space toggles the focused checkbox and focus stays on that achievement. If a toggle takes the item out of the list, focus moves to the next checkbox in the dialog, or to **Finish session** when none are left.

### Keeping up with Steam

With a proxy configured, the app refreshes your list from Steam every time it opens, and **Refresh from Steam** on the board does it on demand. Without one, fetch a fresh export (same address as above) and import it from the vault or Preferences.

Either way the new list is laid over the one you have: achievements Steam now reports as unlocked drop off, and the checkmarks, notes, set-aside flags, and session plan you have recorded for everything still locked are kept. A summary shows what changed: what unlocked on Steam that you had not checked off here, what you checked off here that Steam still shows as locked (worth a second look), and any achievements new to the list.

To start from scratch instead, use "Remove everything from this browser" in Preferences before importing.

Signing out and clearing local data are final even while a Steam refresh is running. Either one cancels the request, and a reply that arrives anyway, because it was already on its way or because a newer lookup has started since, is ignored: it cannot bring back the previous Steam ID, list, profile, or stored data. The cancellation is silent, and you can start a new lookup straight away.

Browser storage can be cleared by the browser, so export a backup once you have progress worth keeping. Preferences shows when you last did. A backup is a single JSON file with your achievement list and everything you have recorded; it can be imported on the start screen or from the vault. Importing a backup replaces what is in the browser.

Preferences also has a button to remove everything from the browser and go back to the start screen.

Checking something off here does not change anything on Steam.

## Shortcuts and install

`1`, `2`, `3` switch views, `/` searches, `g` shows another session option, `r` refreshes from Steam (when a proxy is configured), `b` downloads a backup, `?` shows the full list.

You can install it as an app from the browser menu or from Preferences. It works offline once installed.

## Running it locally

Node.js 20 or later. No packages to install.

```text
npm start
```

Open http://127.0.0.1:4173. `npm test` runs the planner and import tests against a small synthetic fixture in `tests/fixtures/`, plus the proxy tests against a stand-in for Steam.

## Fetching from Steam: the proxy

Steam's Web API does not answer requests made directly from a web page, so the one-click path needs a small go-between. `worker/` holds a Cloudflare Worker (about 100 lines, free tier is plenty) that takes a Steam ID, asks Steam for that player's PAYDAY 2 achievements and stats using *your* API key, and hands the result back. Players never need a key of their own. The worker hard-codes the PAYDAY 2 app id, resolves vanity names, caches each Steam ID for a minute, and only answers the origins you list.

To set it up once:

1. Create a Steam Web API key at https://steamcommunity.com/dev/apikey if you do not have one.
2. Sign up at https://dash.cloudflare.com (free), then from the `worker/` folder:

   ```text
   npx wrangler login
   npx wrangler secret put STEAM_API_KEY
   npx wrangler deploy
   ```

   The deploy prints an address like `https://completion-job-steam.<you>.workers.dev`.

3. Before deploying, change `namespace_id` in `worker/wrangler.toml` to a numeric ID not used by another Worker in your Cloudflare account. Put the deployed address in `STEAM_PROXY_URL` at the top of `app.js` and push. The fetch and refresh buttons appear, and the start screen leads with the Steam ID instead of the file.

If you fork the project, add your own Pages address to `ALLOWED_ORIGINS` in `worker/wrangler.toml` before deploying; the worker refuses other origins. `localhost` and `127.0.0.1` on port 4173 are already listed for local previews. To test locally, `npx wrangler dev` runs the worker on port 8787; point `STEAM_PROXY_URL` at `http://127.0.0.1:8787/` while you do.

The worker applies a best-effort limit of 30 requests per IP per minute through Cloudflare's Rate Limiting API. The limit is per Cloudflare location, so it is not a global quota; add a Cloudflare WAF rate-limiting rule if you need stronger protection. The origin allowlist controls browser CORS, not access by non-browser clients.

What the proxy sees: the Steam ID and the usual request metadata. It stores nothing beyond the one-minute cache. Checkmarks, notes, plans, and preferences never leave the browser, with or without the proxy. Leave `STEAM_PROXY_URL` empty and the site is a pure static page again, with file import as the only way in.

## Hosting on GitHub Pages

A workflow in `.github/workflows/pages.yml` deploys the site on every push to `main`. The `test` job runs the tests, stages only the files the browser needs, stamps the service worker's cache name with the commit hash, and uploads the site. The `deploy` job waits for that job to finish before publishing. If only deployment fails, use **Re-run failed jobs** while the artifact is still available to retry without uploading it again.

To turn it on: Settings → Pages → Build and deployment → Source → **GitHub Actions**. The first push to `main` after that deploys the site; the workflow can also be run by hand from the Actions tab.

Asset paths are relative, so the site works under a project path like `/the-completion-job/`. If you fork it, change the `og:url` and `og:image` tags in `index.html` to your own Pages address.

The `CACHE` name in `sw.js` only matters for local previews; the workflow replaces it on deploy.

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | The page: start screen, views, forms, dialogs |
| `styles.css` | Styles, including the print layout for the session plan |
| `app.js` | UI, storage, import/export, shortcuts, service worker registration |
| `planner.js` | Dataset validation, classification, condition parsing, difficulty grouping, session planning |
| `guides.js` | Curated, sourced solo guide entries, kept apart from the parser |
| `session.js` | Session baseline, history entry and checklist focus rules |
| `steam.js` | Steam proxy requests and the guard that makes sign-out final |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and install metadata |
| `scripts/serve.mjs` | Local preview server |
| `worker/` | Optional Cloudflare Worker that fetches achievements from Steam on the site's behalf |
| `.github/workflows/pages.yml` | Tests and deploys to GitHub Pages on push to `main` |
| `tests/` | Tests (`planner`, `app-logic`, `worker`) and the synthetic fixture they run against |

A new browser module has to be added in three places: the `SHELL` list in `sw.js`, the syntax-check and copy steps in `.github/workflows/pages.yml`, and, for a new test file, the `test` script in `package.json`. A test checks that every imported module is in the first two.

## Limits

- The planner only has the description text to go on. DLC reminders are substring matches and may miss a requirement or flag a coincidental mention. Whether two achievements on one heist can be earned together is still your call, apart from difficulty compatibility and the pairings in the solo guide.
- Crew wording is flagged so you can check it. The planner does not know whether a solo mod covers an achievement unless the solo guide lists it, and the guide's mod claims come from the mod author's documentation, not from testing against the current game.
- Default time estimates are rough. Manual per-heist estimates can override them; session history does not train estimates automatically.
- Sync is one way. The site reads from Steam; checking something off here never changes anything on Steam.
- Fetching needs the profile's game details set to public. Private profiles can still use the file route with their own key.

Independent fan project. PAYDAY and related marks belong to their owners.
